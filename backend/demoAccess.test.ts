import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
const require = createRequire(import.meta.url)
const {demoAccess} = require('./demoAccess.cjs')
const {createProfileServer} = require('./server.cjs')
const code = randomUUID()
const env = { CANACROSS_PUBLIC_MENU_ENABLED:'true', CANACROSS_STORAGE:'supabase',
  MERCHANT_DEMO_CODE:code, MERCHANT_ORIGIN:'https://demo.example.org' }

describe('Hosted single-store demo',()=>{
  it('requires explicit enablement, storage, secure origin and code',()=>{
    expect(demoAccess({})).toBeNull()
    for (const invalid of [{CANACROSS_STORAGE:''},{MERCHANT_ORIGIN:'http://example.org'},
      {MERCHANT_ORIGIN:'https://demo.example.org/path'},{MERCHANT_DEMO_CODE:'short'}]) {
      expect(()=>demoAccess({...env,...invalid})).toThrow()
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
  it('requires a live session and matching Origin, strips management fields and revokes logout',async()=>{
    const directory=await mkdtemp(join(tmpdir(),'hosted-menu-'))
    const demo=demoAccess(env)
    const server=createProfileServer(undefined,undefined,undefined,{hosted:true,directory,demo})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    try {
      const origin='https://127.0.0.1:'+server.address().port
      const base='http://127.0.0.1:'+server.address().port+'/api/v1/local-menu'
      const call=(path:string,method='GET',body?:unknown,cookie='',source=origin)=>fetch(base+path,{
        method,headers:{'content-type':'application/json',origin:source,cookie},body:JSON.stringify(body)
      })
      // Use the same ephemeral host and port that Node receives on its HTTP side of TLS termination.
      Object.assign(demo,demoAccess({...env,MERCHANT_ORIGIN:origin}))
      const put={expectedRevision:0,dish:{nameZh:'肠粉',priceFen:2000,category:'rice',facts:{}}}
      expect((await call('/dishes/a','PUT',put)).status).toBe(401)
      expect((await call('/dishes/a','DELETE')).status).toBe(401)
      expect((await call('/session','POST',{code},'','https://elsewhere.test')).status).toBe(403)
      expect((await call('/session','POST',{code:'invalid'})).status).toBe(401)
      const login=await call('/session','POST',{code})
      expect(login.status).toBe(200)
      const header=login.headers.get('set-cookie')!
      expect(header).toContain('HttpOnly; Secure; SameSite=Strict')
      const cookie=header.split(';')[0]
      expect((await call('/dishes/a','PUT',put,cookie,'https://elsewhere.test')).status).toBe(403)
      expect((await call('/dishes/a','PUT',put,cookie)).status).toBe(201)
      const guest=await (await call('')).json()
      expect(guest.items[0].priceFen).toBe(2000)
      expect(guest.items[0]).not.toHaveProperty('localDishId')
      expect((await (await call('','GET',undefined,cookie)).json()).items[0].localDishId).toBe('a')
      expect((await call('/session','DELETE',undefined,cookie)).status).toBe(200)
      expect((await call('/dishes/a','DELETE',undefined,cookie)).status).toBe(401)
      for (let i=0;i<12;i++) await call('/session','POST',{code:'invalid'})
      expect((await call('/session','POST',{code:'invalid'})).status).toBe(429)
    } finally { server.close(); await rm(directory,{recursive:true,force:true}) }
  })
})
