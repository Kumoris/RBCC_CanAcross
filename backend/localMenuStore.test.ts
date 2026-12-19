import { createRequire } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import type { Server } from 'node:http'
import { beforeEach, afterEach, describe, it, expect } from 'vitest'

const require = createRequire(import.meta.url)
const { createLocalMenu } = require('./localMenuStore.cjs')
const { createProfileServer } = require('./server.cjs')
const dish = { nameZh:'鲜虾肠粉', priceFen:2800, category:'rice', facts:{}, imageRef:'/images/rolls.webp' }
let dir:string
beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),'canacross-publish-'))})
afterEach(async()=>{await rm(dir,{force:true,recursive:true})})

describe('Local publication transactions',()=>{
  it('survives restarts and retries without duplicates or revision churn',async()=>{
    const first=createLocalMenu(dir)
    expect(await first.read()).toMatchObject({revision:0,items:[]})
    expect(await first.change('a',0,dish)).toMatchObject({revision:1,created:true})
    const again=createLocalMenu(dir)
    expect(await again.change('a',0,dish)).toMatchObject({revision:1,created:false})
    expect((await again.read()).items).toHaveLength(1)
    await again.change('a',1,{...dish,priceFen:0})
    await expect(again.change('a',1,dish)).rejects.toMatchObject({statusCode:409})
    expect((await createLocalMenu(dir).read()).items[0].priceFen).toBe(0)
    await again.change('a',2,null)
    expect((await again.change('a',2,null)).revision).toBe(3)
    expect((await createLocalMenu(dir).read()).items).toEqual([])
  })
  it('serializes two writers with the same starting revision',async()=>{
    const menu=createLocalMenu(dir)
    const jobs=await Promise.allSettled([menu.change('a',0,dish),menu.change('b',0,dish)])
    expect(jobs[1]).toMatchObject({status:'rejected',reason:{statusCode:409}})
    expect((await menu.read()).items.map((r:{localDishId:string})=>r.localDishId)).toEqual(['a'])
    await menu.change('b',1,dish)
    expect((await menu.read()).items).toHaveLength(2)
  })
  it('keeps the last committed snapshot on failed write, refuses corrupt storage',async()=>{
    const menu=createLocalMenu(dir)
    await menu.change('a',0,dish)
    const path=join(dir,'published.json')
    await rename(path,path+'.backup')
    await mkdir(path)
    await expect(menu.change('a',1,null)).rejects.toMatchObject({statusCode:503})
    expect((await menu.read()).revision).toBe(1)
    await rm(path,{recursive:true})
    await rename(path+'.backup',path)
    await menu.change('b',1,dish)
    expect((await createLocalMenu(dir).read()).revision).toBe(2)
    await writeFile(path,'{')
    await expect(createLocalMenu(dir).change('c',0,dish)).rejects.toMatchObject({statusCode:503})
    expect(await readFile(path,'utf8')).toBe('{')
  })
  it('checks identifiers, private fields, price, image bounds, format and statuses',async()=>{
    const menu=createLocalMenu(dir)
    await expect(menu.change('../a',0,dish)).rejects.toMatchObject({statusCode:422})
    for(const patch of [{input:{}},{priceFen:-1},{priceFen:0.2},{priceFen:'1'},{category:'x'},
      {facts:{broth:{status:'conflict',value:'?'}}},{facts:{ingredients:{status:'confirmed',value:''}}}]) {
      await expect(menu.change('a',0,{...dish,...patch})).rejects.toMatchObject({statusCode:422})
    }
    for(const src of ['https://invalid.test/a.webp','/images/../.env','data:image/jpeg;base64,YQ==']) {
      await expect(menu.change('a',0,{...dish,imageRef:src})).rejects.toMatchObject({statusCode:415})
    }
    const imageRef='data:image/webp;base64,'+Buffer.alloc(262145).toString('base64')
    await expect(menu.change('a',0,{...dish,imageRef})).rejects.toMatchObject({statusCode:413})
    expect((await menu.read()).revision).toBe(0)
  })
  it('only serves an authorized image until the last dish using it is unpublished',async()=>{
    const menu=createLocalMenu(dir)
    const bytes=await readFile('public/images/rolls.webp')
    const upload={...dish,imageRef:'data:image/webp;base64,'+bytes.toString('base64')}
    await menu.change('a',0,upload)
    const file=(await menu.read()).items[0].imageRef.split('/').pop()
    expect(await menu.image('../'+file)).toBeNull()
    await menu.change('b',1,upload)
    await menu.change('a',2,null)
    expect(await menu.image(file)).toEqual(bytes)
    await menu.change('b',3,null)
    expect(await menu.image(file)).toBeNull()
  })
})

async function withApi(enabled:boolean, run:(origin:string)=>Promise<void>){
  const server:Server=createProfileServer(join(dir,'test.json'),undefined,undefined,enabled?{directory:dir}:undefined)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const address=server.address()
    if(!address || typeof address==='string') throw Error()
    await run('http://127.0.0.1:'+address.port)
  } finally { await new Promise<void>(done=>server.close(()=>done())) }
}
describe('Local publication API',()=>{
  it('is off by default',()=>withApi(false,async origin=>{
    expect((await fetch(origin+'/api/v1/local-menu')).status).toBe(404)
    expect((await fetch(origin+'/api/v1/catalog/venues/GZ_M_RONGJI')).status).toBe(404)
  }))
  it('checks origin, method, type and size, with consistent GET and POST lookups',()=>withApi(true,async origin=>{
    const url=origin+'/api/v1/local-menu/dishes/test'
    const headers={origin,'Content-Type':'application/json'}
    const put={method:'PUT',headers,body:JSON.stringify({dish,expectedRevision:0})}
    expect((await fetch(url,{...put,headers:{}})).status).toBe(403)
    expect((await fetch(url,{...put,headers:{...headers,origin:'http://localhost:8888'}})).status).toBe(403)
    expect((await fetch(url,{...put,headers:{origin}})).status).toBe(415)
    expect((await fetch(url,{...put,body:'{' })).status).toBe(400)
    expect((await fetch(url,{...put,body:'x'.repeat(530000)})).status).toBe(413)
    expect((await fetch(url,put)).status).toBe(201)
    expect((await fetch(url,put)).status).toBe(200)
    expect((await fetch(url,{...put,body:JSON.stringify({expectedRevision:0,dish:{...dish,priceFen:3200}})})).status).toBe(409)
    const detail=origin+'/api/v1/catalog/dishes/M_RONGJI_test'
    expect((await (await fetch(detail)).json()).dish.dishPriceRmb).toBe(28)
    expect((await fetch(url,{method:'DELETE',headers})).status).toBe(400)
    expect((await fetch(url,{method:'DELETE',headers:{...headers,'If-Match':'"1"'}})).status).toBe(200)
    for(const method of ['GET','POST']) expect((await fetch(detail,{method})).status).toBe(404)
  }))
})
