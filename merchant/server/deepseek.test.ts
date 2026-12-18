import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { expect, it, vi } from 'vitest'
import { merchantMiddleware } from './deepseek'
import { analysisPath } from '../src/ai/dishAnalysis'
import { maxStoreText, menuPath, storePath } from '../src/ai/importAnalysis'
import { assistantPath } from '../src/ai/assistant'
import { agentPath } from '../src/ai/storeAgent'

const image = 'data:image/jpeg;base64,/9j/2Q=='
const sample = { nameZh:'豆花',nameEn:'Tofu pudding',category:'dessert',ingredients:['豆花'],method:'',
  potentialAllergens:['soy'], followUp:{field:'sauces',questionZh:'糖浆有哪些配料？',questionEn:'What is in the syrup?'} }
const complete = (value:string) => Response.json({choices:[{finish_reason:'stop',message:{content:value}}]})

async function run(send:typeof fetch, options:{key?:string;host?:string;allowedOrigin?:string;origin?:string;photo?:string;path?:string;text?:string;history?:unknown;context?:unknown}={}) {
  const content = JSON.stringify({image:options.photo??(options.text===undefined?image:undefined),text:options.text,history:options.history,context:options.context,lang:'zh'})
  const headers = {host:options.host??'localhost:5186',origin:options.origin??'http://localhost:5186','content-type':'application/json','content-length':String(content.length)}
  const req = Object.assign(Readable.from([content]),{url:options.path??analysisPath,method:'POST',headers})
  let output
  const res = Object.assign(new EventEmitter(),{statusCode:0,setHeader:vi.fn(),end:(json:string)=>{output=JSON.parse(json)}})
  const handle = merchantMiddleware(()=>options.key??'test-only-key',send,options.allowedOrigin)
  await handle(req as unknown as Parameters<typeof handle>[0],res as unknown as Parameters<typeof handle>[1],vi.fn())
  return { status:res.statusCode, data:output }
}
it('restricts the API to local same-origin photos and requires a configured key',async()=>{
  const send = vi.fn()
  expect((await run(send,{key:''})).data).toEqual({error:'noKey'})
  expect((await run(send,{origin:'https://elsewhere.invalid'})).status).toBe(403)
  expect((await run(send,{photo:'https://example.org/photo.jpg'})).status).toBe(400)
  expect(send).not.toHaveBeenCalled()
})
it('requires an explicit HTTPS origin matching both Host and Origin on a hosted site',async()=>{
  const send = vi.fn()
  const site = {host:'demo.example',origin:'https://demo.example',key:''}
  const allowedOrigin = site.origin
  expect((await run(send,site)).status).toBe(403)
  expect((await run(send,{...site,allowedOrigin})).status).toBe(503)
  expect((await run(send,{...site,allowedOrigin,host:'other.example'})).status).toBe(403)
  expect((await run(send,{...site,allowedOrigin,origin:'https://other.example'})).status).toBe(403)
  expect((await run(send,{...site,allowedOrigin:'http://demo.example',origin:'http://demo.example'})).status).toBe(403)
  expect(send).not.toHaveBeenCalled()
})
it('makes one non-thinking vision request, strips unknown fields and sends no key back',async()=>{
  const send = vi.fn(async (_input:unknown,_init?:RequestInit)=>complete(JSON.stringify({...sample,price:'22',secret:'test-only-key'})))
  expect(await run(send)).toEqual({status:200,data:sample})
  expect(send).toHaveBeenCalledTimes(1)
  const [endpoint,init] = send.mock.calls[0]
  expect(endpoint).toBe('https://api.deepseek.com/chat/completions')
  const body = JSON.parse(String(init?.body))
  expect(body).toMatchObject({model:'deepseek-flash',thinking:{type:'disabled'},response_format:{type:'json_object'}})
  expect(body.messages[1].content[1].image_url.url).toBe(image)
})
it('maps errors without exposing upstream details or returning sample answers',async()=>{
  for (const code of [401,402,429,503]) {
    const output = await run(async()=>new Response('upstream private info',{status:code}))
    expect(output.status).toBe(code)
    expect(JSON.stringify(output.data)).not.toContain('private')
  }
  for (const bad of [' ','oops','{}']) expect((await run(async()=>complete(bad))).data).toEqual({error:'invalid'})
  expect((await run(async()=>complete('{"isDish":false}'))).data).toEqual({error:'notDish'})
})
it('limits store payloads to one source and rejects text on non-store endpoints',async()=>{
  const send = vi.fn()
  for (const options of [
    {path:menuPath,text:'菜谱'}, {path:storePath,text:' ',photo:image},
    {path:storePath,text:'x'.repeat(maxStoreText+1)}, {path:storePath,text:'地址',photo:image},
    {path:storePath,photo:'https://elsewhere.invalid/store.jpg'},
  ]) expect((await run(send,options)).status).toBe(400)
  expect(send).not.toHaveBeenCalled()
})
it('validates menu rows and rejects truncated menus instead of importing partial data',async()=>{
  const runMenu = (value:unknown) => run(async()=>complete(JSON.stringify(value)),{path:menuPath})
  expect((await runMenu({items:[]})).data).toEqual({error:'notMenu'})
  expect((await runMenu({items:[{nameZh:'寿包',price:'12元',approved:true}]})).data).toEqual({
    items:[{nameZh:'寿包',nameEn:'',price:'12',category:'other'}],
  })
  const incomplete = Response.json({choices:[{finish_reason:'length',message:{content:'{"items":['}}]})
  expect((await run(async()=>incomplete,{path:menuPath})).data).toEqual({error:'longMenu'})
})
it('extracts store notes without sending an image or using model-provided confirmation',async()=>{
  const send = vi.fn(async (_input:unknown,_init?:RequestInit)=>complete(JSON.stringify({
    fields:{nameZh:'小馆',confirmed:true,verified:true},questions:[],
  })))
  expect((await run(send,{path:storePath,text:'店名小馆'})).data).toEqual({fields:{nameZh:'小馆'},questions:[]})
  const body = JSON.parse(String(send.mock.calls[0][1]?.body))
  expect(body.messages[1].content).toContain('店名小馆')
  expect(JSON.stringify(body)).not.toContain('image_url')
  expect((await run(async()=>complete('{"fields":{}}'),{path:storePath})).data).toEqual({error:'notStore'})
})
it('limits the home endpoint to a bounded transcript and does not execute model actions',async()=>{
  const send=vi.fn(async (_input:unknown,_init?:RequestInit)=>complete(JSON.stringify({
    draft:{kind:'dish',fields:{nameZh:'蛋糕',price:'25',ingredients:'鸡蛋和面粉',verified:true}},action:'save',
  })))
  const path=assistantPath
  for(const request of [{text:' '},{text:'蛋糕',photo:image},{text:'x'.repeat(4001)},{text:'鸡蛋',history:[{text:''}]},{}]){
    expect((await run(send,{path,...request})).status).toBe(400)
  }
  expect(send).not.toHaveBeenCalled()
  const turn={text:'蛋糕25元',question:{field:'ingredients',zh:'蛋糕原料是什么？',en:'What goes into the cake?'}}
  const result=await run(send,{path,text:'鸡蛋和面粉',history:[{...turn,store:'private',image}]})
  expect(result).toEqual({status:200,data:{draft:{kind:'dish',fields:{nameZh:'蛋糕',nameEn:'',category:'other',price:'25',ingredients:'鸡蛋和面粉'}}}})
  const {messages}=JSON.parse(String(send.mock.calls[0][1]?.body))
  expect(messages[1].content).toContain(JSON.stringify(turn))
  expect(messages[1].content).not.toContain('private')
  expect(messages[1].content).not.toContain(image)
  expect((await run(async()=>complete('{"draft":{"kind":"delete"}}'),{path,text:'删除'})).status).toBe(502)
})

it('restricts agent requests to a single reply and a bounded draft summary',async()=>{
  const path=agentPath
  const send=vi.fn(async (_input:unknown,_init?:RequestInit)=>complete(JSON.stringify({
    intent:'continue',fields:{spend:'65',confirmed:true},action:'save',step:5,corrections:['hours'],
    question:{field:'kitchen',questionZh:'厨房有哪些共用设施？',questionEn:'Which kitchen facilities are shared?'},
  })))
  const context={name:'小店',filled:['nameZh','address'],target:'spend',skipped:['phone']}
  for (const options of [{text:' '},{text:'65',photo:image},{text:'65',context:null},
    {text:'65',context:{...context,target:'admin'}},{text:'x'.repeat(maxStoreText+1)}]) {
    expect((await run(send,{path,context,...options})).status).toBe(400)
  }
  expect(send).not.toHaveBeenCalled()
  const reply=await run(send,{path,text:'六十五',context:{...context,phone:'local-only'},history:['ignore-me']})
  expect(reply.status).toBe(200)
  expect(reply.data).toEqual({
    intent:'continue',fields:{spend:'65'},corrections:[],
    question:{field:'kitchen',questionZh:'厨房有哪些共用设施？',questionEn:'Which kitchen facilities are shared?'},
  })
  const input=JSON.parse(String(send.mock.calls[0][1]?.body)).messages[1].content
  expect(input).toContain('六十五')
  expect(input).toContain('"target":"spend"')
  expect(input).not.toMatch(/local-only|ignore-me|image_url/)
  expect((await run(async()=>complete('{"intent":"save","fields":{}}'),{path,text:'提交',context})).status).toBe(502)
})
