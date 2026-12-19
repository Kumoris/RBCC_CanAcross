import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
const require = createRequire(import.meta.url)
const {merchantAccess} = require('./merchantAccess.cjs')
const {createProfileServer} = require('./server.cjs')
const env = { CANACROSS_PUBLIC_MENU_ENABLED:'true', CANACROSS_STORAGE:'supabase',
  SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',
  MERCHANT_AUTH_USER_ID:randomUUID(), MERCHANT_ORIGIN:'https://demo.example.org' }
const credentials = {email:'merchant@example.org',password:' pass with spaces '}
const valid = {user:{id:env.MERCHANT_AUTH_USER_ID,email_confirmed_at:new Date().toISOString()},
  access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600}

async function start(send:typeof fetch) {
  const directory=await mkdtemp(join(tmpdir(),'hosted-menu-'))
  const merchantAuth=merchantAccess(env,send)
  const server=createProfileServer(undefined,undefined,undefined,{hosted:true,directory,merchantAuth})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='https://127.0.0.1:'+server.address().port
  const base='http://127.0.0.1:'+server.address().port+'/api/v1/local-menu'
  // Match the host Node sees after TLS termination.
  Object.assign(merchantAuth,merchantAccess({...env,MERCHANT_ORIGIN:origin},send))
  const call=(path:string,method='GET',body?:unknown,cookie='',source=origin)=>fetch(base+path,{
    method,headers:{'content-type':'application/json',origin:source,cookie},body:JSON.stringify(body)
  })
  return {call,close:async()=>{server.close();await rm(directory,{recursive:true,force:true})}}
}

afterEach(()=>{vi.restoreAllMocks()})
describe('Hosted Rong Ji merchant access',()=>{
  it('requires secure origins, a publishable key and one specific user ID',()=>{
    expect(merchantAccess({})).toBeNull()
    for (const invalid of [{CANACROSS_STORAGE:''},{MERCHANT_ORIGIN:'http://example.org'},
      {MERCHANT_ORIGIN:'https://demo.example.org/path'},{SUPABASE_URL:'https://test.supabase.co.other.example'},
      {SUPABASE_URL:'http://test.supabase.co'},{SUPABASE_PUBLISHABLE_KEY:'sb_secret_example'},
      {MERCHANT_AUTH_USER_ID:''},{MERCHANT_AUTH_USER_ID:'merchant@example.org'}]) {
      expect(()=>merchantAccess({...env,...invalid})).toThrow()
    }
  })
  it('keeps hosted profiles and disabled menu routes closed even on loopback',async()=>{
    const server=createProfileServer(undefined,undefined,undefined,{hosted:true,directory:tmpdir()})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    try {
      const url='http://127.0.0.1:'+server.address().port
      for (const path of ['profile','local-menu','local-menu/version','catalog/venues/GZ_M_RONGJI','catalog/dishes/M_RONGJI_a']) {
        expect((await fetch(url+'/api/v1/'+path)).status).toBe(404)
      }
    } finally {server.close()}
  })
  it('keeps tokens off the client and gates menu management by session and origin',async()=>{
    const send=vi.fn(async ()=>Response.json(valid))
    const {call,close}=await start(send)
    try {
      const put={expectedRevision:0,dish:{nameZh:'肠粉',priceFen:2000,category:'rice',facts:{}}}
      expect((await call('/dishes/a','PUT',put)).status).toBe(401)
      expect((await call('/dishes/a','DELETE')).status).toBe(401)
      expect((await call('/session','POST',credentials,'','https://elsewhere.test')).status).toBe(403)
      expect((await call('/session','POST',{code:'legacy'})).status).toBe(401)
      expect(send).not.toHaveBeenCalled()
      const login=await call('/session','POST',{...credentials,email:' merchant@example.org ',id:'ignored'})
      expect(await login.json()).toEqual({signedIn:true})
      expect(send).toHaveBeenCalledWith(env.SUPABASE_URL+'/auth/v1/token?grant_type=password',expect.objectContaining({
        method:'POST',redirect:'error',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
        body:JSON.stringify(credentials),
      }))
      const header=login.headers.get('set-cookie')!
      expect(header).toContain('HttpOnly; Secure; SameSite=Strict')
      expect(header).not.toContain(valid.access_token)
      expect(header).not.toContain(valid.refresh_token)
      const cookie=header.split(';')[0]
      expect((await call('/dishes/a','PUT',put,cookie,'https://elsewhere.test')).status).toBe(403)
      expect((await call('/dishes/a','PUT',put,cookie)).status).toBe(201)
      const guest=await (await call('')).json()
      expect(guest.items[0].priceFen).toBe(2000)
      expect(guest.items[0]).not.toHaveProperty('localDishId')
      expect((await (await call('','GET',undefined,cookie)).json()).items[0].localDishId).toBe('a')
      expect((await call('/session','DELETE',undefined,cookie)).status).toBe(200)
      expect(send).toHaveBeenLastCalledWith(env.SUPABASE_URL+'/auth/v1/logout?scope=local',expect.objectContaining({
        headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+valid.access_token},
      }))
      expect((await call('/dishes/a','DELETE',undefined,cookie)).status).toBe(401)
    } finally {await close()}
  })
  it('does not grant another Supabase user or unconfirmed account access, even with forged metadata',async()=>{
    const other={id:randomUUID(),email:credentials.email,user_metadata:{id:env.MERCHANT_AUTH_USER_ID}}
    const send=vi.fn().mockResolvedValueOnce(Response.json({...valid,user:other}))
      .mockResolvedValueOnce(new Response(null,{status:204}))
      .mockResolvedValueOnce(Response.json({...valid,user:{...valid.user,email_confirmed_at:null}}))
      .mockResolvedValueOnce(new Response(null,{status:204}))
    const {call,close}=await start(send)
    try {
      for (let i=0;i<2;i++) {
        const res=await call('/session','POST',{...credentials,id:env.MERCHANT_AUTH_USER_ID})
        expect(res.status).toBe(401)
        expect(res.headers.has('set-cookie')).toBe(false)
        expect(await res.json()).toEqual({error:'Invalid credentials'})
      }
    } finally {await close()}
  })
  it('handles invalid passwords, throttling and outages without leaking upstream errors',async()=>{
    const send=vi.fn().mockRejectedValueOnce(Error('sensitive'))
      .mockResolvedValueOnce(new Response('sensitive',{status:429}))
      .mockResolvedValueOnce(new Response('sensitive',{status:500}))
      .mockImplementation(async()=>Response.json({error:'sensitive'},{status:400}))
    const {call,close}=await start(send)
    try {
      for (const expected of [503,429,503,...Array(9).fill(401),429]) {
        const res=await call('/session','POST',credentials)
        expect(res.status).toBe(expected)
        expect(await res.text()).not.toContain('sensitive')
        expect(res.headers.has('set-cookie')).toBe(false)
      }
      expect(send).toHaveBeenCalledTimes(12)
    } finally {await close()}
  })
  it('expires after eight hours and does not restore a session if remote logout fails',async()=>{
    const send=vi.fn().mockResolvedValueOnce(Response.json(valid)).mockRejectedValueOnce(Error('offline'))
    const {call,close}=await start(send)
    try {
      const now=Date.now()
      vi.spyOn(Date,'now').mockReturnValue(now)
      const cookie=(await call('/session','POST',credentials)).headers.get('set-cookie')!.split(';')[0]
      vi.mocked(Date.now).mockReturnValue(now+8*3600000)
      expect((await (await call('','GET',undefined,cookie)).json()).access).toBe('guest')
      expect((await call('/dishes/a','DELETE',undefined,cookie)).status).toBe(401)
      expect(send).toHaveBeenCalledTimes(2)
    } finally {await close()}
  })
  it('rotates a refresh token only once for concurrent requests and rejects revoked sessions',async()=>{
    const send=vi.fn().mockResolvedValueOnce(Response.json(valid))
      .mockImplementationOnce(async()=>{
        await new Promise(resolve=>setTimeout(resolve,30))
        return Response.json({...valid,refresh_token:'rotated'})
      }).mockResolvedValueOnce(new Response(null,{status:400}))
    const {call,close}=await start(send)
    try {
      const now=Date.now()
      vi.spyOn(Date,'now').mockReturnValue(now)
      const cookie=(await call('/session','POST',credentials)).headers.get('set-cookie')!.split(';')[0]
      const role=async()=>(await (await call('','GET',undefined,cookie)).json()).access
      vi.mocked(Date.now).mockReturnValue(now+3600000)
      expect(await Promise.all([role(),role()])).toEqual(['merchant','merchant'])
      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[1][0]).toBe(env.SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token')
      expect(JSON.parse(send.mock.calls[1][1].body)).toEqual({refresh_token:valid.refresh_token})
      vi.mocked(Date.now).mockReturnValue(now+7200000)
      expect(await role()).toBe('guest')
      expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({refresh_token:'rotated'})
      expect(await role()).toBe('guest')
      expect(send).toHaveBeenCalledTimes(3)
    } finally {await close()}
  })
})
