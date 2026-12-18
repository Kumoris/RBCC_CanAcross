import assert from 'node:assert/strict'
import { base, launch, noOverflow, shot, stable } from './screen.mjs'

// Fresh browser only. --live allows up to three text turns about a fictional store.
const live=process.argv.includes('--live')
const browser=await launch()
const page=await browser.newPage({viewport:{width:1440,height:1000}})
const errors=[]
const calls=[]
const kind=live?'live':'test'
const endpoint=new URL('/api/store-agent',base).href
const introduction='我们店叫溪畔茶居，主打广式点心，地址是广州市荔湾区示例街18号，电话020-0000-0000，每天07:00到21:00营业。'
const correction='人均改成六十八元，后厨共用蒸柜和操作台，先核对草稿。'
const first={nameZh:'溪畔茶居',cuisine:'广式点心',address:'广州市荔湾区示例街18号',phone:'020-0000-0000',hours:'每天07:00–21:00'}
const spend={field:'spend',questionZh:'溪畔茶居的人均消费是多少元？',questionEn:'How much does a guest usually spend?'}
const kitchen={field:'kitchen',questionZh:'后厨有哪些共用的设备？',questionEn:'Which kitchen equipment is shared?'}
const replies=[
  {fields:first,question:spend},
  {fields:{spend:'60'},question:kitchen},
  {fields:{spend:'68',kitchen:'共用蒸柜和操作台'},corrections:['spend'],intent:'review',question:null},
]
const loc=selector=>page.locator(selector)
const click=selector=>loc(selector).click()
const entry=loc('.sa-entry textarea')
const field=key=>loc('#sg-'+key).inputValue()
const ready=async()=>{await loc('main[data-storage=ready]').waitFor();await stable(page)}
const reload=async()=>{await ready();await page.reload();await ready()}
const submit=async text=>{
  await entry.fill(text)
  const response=page.waitForResponse(endpoint,{timeout:51000})
  await entry.press('Enter')
  const res=await response
  const data=await res.json()
  console.log(kind,'turn',calls.length,'status',res.status(),'target',calls.at(-1).context.target,
    'fields',Object.keys(data.fields??{}),'next',data.question?.field,'intent',data.intent)
  assert.equal(res.status(),200,data.error)
  await loc('.sa-stop').waitFor({state:'detached',timeout:52000})
  await ready()
}
const layout=async name=>{
  for(const width of [320,390,820,1024,1440]){
    await page.setViewportSize({width,height:width<800?844:1000})
    await noOverflow(page,name+' '+width)
    if(width===390||width===1440) await shot(page,name+(width===390?'-mobile':'')+'-'+kind,true)
  }
}
try {
  page.setDefaultTimeout(7800)
  page.on('pageerror',error=>errors.push(error.message))
  let behavior='normal'
  await page.route('**/api/**',async route=>{
    const request=route.request()
    if(request.url()!==endpoint || (live && calls.length>=3)){
      errors.push('unplanned API request')
      return route.abort()
    }
    const body=request.postDataJSON()
    calls.push(body)
    if(live)return route.continue()
    if(behavior==='fail')return route.fulfill({status:502,json:{error:'upstream'}})
    if(behavior==='delay'){
      await new Promise(r=>setTimeout(r,700))
      return route.fulfill({json:{fields:{nameZh:'过时结果'},intent:'continue',question:spend}}).catch(()=>{})
    }
    const patch=replies[calls.length-1]??{fields:{spend:'90'},corrections:['spend'],question:kitchen}
    return route.fulfill({json:{intent:'continue',corrections:[],...patch}})
  })
  await page.goto(new URL('#/setup',base).href)
  await ready()
  if (!live) {
    await click('.brand')
    await click('.composer-toolbar button:has(.lucide-camera)')
    await click('dialog[open] .q-store')
    await entry.waitFor()
    await click('.cap-example button')
    await loc('.sg-fields').waitFor()
    assert.equal(await field('nameZh'),'榕记点心')
    await loc('#sg-nameZh').fill('商家手写')
    page.once('dialog',d=>d.accept())
    await click('.sa-toggle button:first-child')
    await entry.waitFor()
    assert.equal(await field('nameZh'),'商家手写')
    assert.equal(await field('nameEn'),'')
    assert.equal(await field('cuisine'),'')
    await loc('#sg-nameZh').fill('')
    assert.equal(calls.length,0)
    console.log('PASS home camera entry, offline sample isolation, opt-in switch with manual edits intact')
  }
  assert.equal(await field('nameZh'),'')
  assert.equal(await field('spend'),'')
  assert.equal(calls.length,0)
  if(!live)await layout('agent-start')
  await submit(introduction)
  assert.equal(calls[0].context.target,'nameZh')
  assert.equal(await field('nameZh'),first.nameZh)
  assert.equal((await field('phone')).replace(/\D/g,''),'02000000000')
  assert.match(await field('address'),/示例街/)
  assert.match(await field('cuisine'),/点心/)
  assert.notEqual(await field('hours'),'')
  assert.equal(await field('spend'),'')
  assert.equal(await loc('[data-current]').getAttribute('data-field'),'spend')
  assert.equal(await loc('[data-updated]').count(),5)
  await layout('agent-progress')
  await click('.lang')
  assert.match(await loc('.sa-question h2').innerText(),/[a-z]/i)
  await noOverflow(page,'Agent English')
  await click('.lang')
  await entry.fill('六十')
  await reload()
  assert.equal(await entry.inputValue(),'六十')
  assert.equal(calls.length,1)
  await submit('六十')
  assert.equal(calls[1].context.target,'spend')
  assert.doesNotMatch(JSON.stringify(calls[1]),/020-0000|示例街|07:00|image|history/)
  assert.equal(Number(await field('spend')),60)
  assert.equal(await loc('[data-current]').getAttribute('data-field'),'kitchen')
  await shot(page,'agent-answer-'+kind,true)
  await submit(correction)
  await loc('.sg-review').waitFor()
  const review=await loc('.sg-review').innerText()
  assert.match(review,/68/)
  assert.match(review,/蒸柜/)
  assert.match(review,/溪畔茶居/)
  assert.doesNotMatch(review,/榕记点心/)
  await shot(page,'agent-review-'+kind,true)
  await reload()
  assert.equal(calls.length,3)
  await click('.sg-title>.secondary')
  // Save & exit returns to the original screen. The camera entry started on Home.
  if(!live) {
    await loc('.hero').waitFor()
    await click('nav a[href="#/store"]')
  }
  await loc('.store-grid').waitFor()
  assert.doesNotMatch(await loc('.store-identity').innerText(),/溪畔茶居/)
  await click('.store-section .primary')
  await loc('.sg-review').waitFor()
  await click('.sg-actions .primary')
  await loc('.store-grid').waitFor()
  await reload()
  assert.match(await loc('.store-identity').innerText(),/溪畔茶居/)
  assert.match(await loc('.store-grid').innerText(),/68/)
  assert.equal(calls.length,3)
  console.log('PASS multi-field update, contextual short answer, correction, bilingual, resume and explicit save')
  if (!live){
    await click('.store-section .primary')
    await submit('人均改为90元')
    assert.equal(await field('spend'),'68')
    await loc('.sg-conflict').waitFor()
    assert.ok(await entry.isDisabled())
    await click('.sg-conflict .secondary')
    await loc('#sg-phone').fill('')
    await click('.sa-skip')
    assert.equal(calls.length,4)
    await loc('.sg-review').waitFor()
    await click('.sa-resume')
    await loc('#sg-spend').fill('85')
    await submit('再改成人均90元')
    assert.equal(await field('spend'),'85')
    await click('.sg-conflict .primary')
    assert.equal(await field('spend'),'90')
    behavior='fail'
    await entry.fill('未发出的回答')
    await click('.sa-send')
    await loc('.sa-error').waitFor()
    assert.equal(await entry.inputValue(),'未发出的回答')
    assert.equal(await field('nameZh'),first.nameZh)
    behavior='delay'
    await click('.sa-send')
    await loc('.sa-stop').waitFor()
    await loc('#sg-nameZh').fill('手动更新的小馆')
    await page.waitForTimeout(850)
    assert.equal(await field('nameZh'),'手动更新的小馆')
    assert.equal(await entry.inputValue(),'未发出的回答')
    await click('.sa-toggle button:last-child')
    await loc('.sg-fields').waitFor()
    await click('.sa-toggle button:first-child')
    assert.equal(await field('nameZh'),'手动更新的小馆')
    await reload()
    assert.equal(await entry.inputValue(),'未发出的回答')
    console.log('PASS conflict resolution, deferral, error recovery, stale response cancellation, manual mode')
  }
  assert.doesNotMatch(await loc('body').innerText(),/deep\s*seek/i)
  assert.deepEqual(errors,[])
}finally {await browser.close()}
