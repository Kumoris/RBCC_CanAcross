import assert from 'node:assert/strict'
import { base, launch, stable, noOverflow, shot } from './screen.mjs'

// Each context is empty. The live test sends only four fictional text messages.
// All other cases are intercepted locally, including failure paths.
const live = process.argv.includes('--live')
const browser = await launch()
const dish = '帮我添加一道虾饺，28 元一份。'
const answer = '馅料是鲜虾、猪肉和竹笋，价格改为 29.50 元。'
const menu = '一起上新三样，陈皮红豆沙每碗 12 元，香菇滑鸡饭 26 元，时令蒸鱼按时价。'
const store = '我们叫南巷小馆，在示例街十八号，每天 10:00 到 21:00 营业。'
const question={field:'ingredients',zh:'虾饺的馅里有哪些食材？',en:'What goes into the filling for your shrimp dumplings?'}
const proposal={kind:'dish',fields:{nameZh:'虾饺',price:'28',category:'dimSum'}}
const items=[{nameZh:'陈皮红豆沙',price:'12',category:'dessert'},{nameZh:'香菇滑鸡饭',price:'26',category:'rice'},{nameZh:'时令蒸鱼',price:'时价',category:'main'}]
const fields={nameZh:'南巷小馆',address:'示例街十八号',hours:'每日 10:00–21:00'}
const mock=new Map([
  [dish,{draft:proposal,question}],
  [answer,{draft:{...proposal,fields:{...proposal.fields,price:'29.50',ingredients:'鲜虾、猪肉、竹笋'}}}],
  [menu,{draft:{kind:'menu',items},question:{field:'price',zh:'时令蒸鱼今天的售价是多少？',en:'What is the price of the steamed fish today?'}}],
  [store,{draft:{kind:'store',fields},question:{field:'phone',zh:'如何致电南巷小馆？',en:'How can guests call South Lane Kitchen?'}}],
  ['今天68',{draft:{kind:'menu',items:[...items.slice(0,2),{...items[2],price:'68'}]}}],
  ['帮我看看',{draft:{kind:'clarify'}}],
  ['清蒸鲈鱼69',{draft:{kind:'dish',fields:{nameZh:'清蒸鲈鱼',price:'69'}}}],
  ['慢一点',{draft:proposal,question}],
  ['修改资料',{draft:{kind:'store',fields:{...fields,hours:'周二休息'}}}],
])
const p=await browser.newPage({viewport:{width:1440,height:950}})
p.setDefaultTimeout(7500)
const calls=[], errors=[], replies=[]
let failNext=false
let release
const hold=new Promise(resolve=>{release=resolve})
p.on('pageerror',e=>errors.push(e.message))
p.on('response',async r=>{
  if(r.url().endsWith('/api/assistant') && r.status()===200) replies.push(await r.json().catch(()=>null))
})
await p.route('**/api/**',async route=>{
  const req=route.request()
  const data=req.postDataJSON()
  calls.push(data)
  if(!req.url().endsWith('/api/assistant')||Object.keys(data).some(k=>!['text','history','lang'].includes(k))) {
    errors.push('Unexpected API or fields')
    return route.abort()
  }
  if(live){
    if(calls.length>4||data.text!==[dish,answer,menu,store][calls.length-1])return route.abort()
    return route.continue()
  }
  if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'busy'}})}
  if(data.text==='慢一点')await hold
  const json=mock.get(data.text)
  if(!json)errors.push('Missing mock')
  return route.fulfill({json:json??{}})
})
const loc=s=>p.locator(s)
const click=s=>loc(s).click()
async function reload() {
  await loc('main[data-storage=ready]').waitFor()
  await p.reload()
  await stable(p)
}
async function submit(value) {
  await loc('.composer textarea').fill(value)
  await click('.composer [type=submit]')
}
async function respond(value) {
  await loc('.hc-entry textarea').fill(value)
  await loc('.hc-entry textarea').press('Enter')
}
async function waitReady(turns=1) {
  await loc('.hc-turn:nth-child('+turns+') .hc-question, .hc-log [role=alert]').first().waitFor({timeout:live?65000:7000})
  if(await loc('.hc-log [role=alert]').count()) throw Error(await loc('.hc-log [role=alert]').innerText())
  await loc('main[data-storage=ready]').waitFor()
  assert.equal(await loc('dialog[open]').count(),0)
  assert.doesNotMatch(await loc('body').innerText(),/deep\s*seek/i)
  console.log(live?'LIVE':'MOCK',JSON.stringify(replies.at(-1)))
}
async function widths(label) {
  for(const width of [320,390,820,1024,1440]){
    await p.setViewportSize({width,height:width<=390?844:950})
    await noOverflow(p,'assistant '+label+' '+width)
    if(width===390||width===1440)await shot(p,'assistant-'+label+(width===390?'-mobile':'')+(live?'-live':'-test'),true)
    if(width===390) assert.ok(await loc('.hc-actions .primary').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.head-inner nav').getBoundingClientRect().top),'Visible confirmation action')
    assert.ok(await loc('.hc-log').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<2),'Latest reply in view')
  }
}
try{
  await p.goto(base)
  await stable(p)
  await submit(dish)
  await waitReady()
  assert.equal(await loc('.hc-dish h3').innerText(),'虾饺')
  assert.match(await loc('.hc-dish b').innerText(),/28/)
  assert.equal(replies.at(-1).question.field,'ingredients')
  await widths('dish')
  await click('.lang')
  assert.match(await loc('.hc-question').innerText(),/[a-z]+/i)
  await noOverflow(p,'assistant EN')
  await click('.lang')
  await click('.hc-nav .back:first-child')
  await loc('.hero').waitFor()
  assert.equal(await loc('.count').innerText(),'4')
  await click('.queue a[href*="chat="]')
  await reload()
  assert.equal(await loc('.hc-turn').count(),1)
  assert.equal(calls.length,1)
  await respond(answer)
  await waitReady(2)
  assert.equal(calls[1].history.length,1)
  assert.equal(calls[1].history[0].question.field,'ingredients')
  assert.equal(calls[1].history[0].text,dish)
  assert.equal(Number((await loc('.hc-dish b').innerText()).slice(1)),29.5)
  assert.match(await loc('.hc-details').innerText(),/虾.*猪.*笋/s)
  await widths('reply')
  await click('.hc-actions .primary')
  await loc('.dish-card').first().waitFor()
  await reload()
  assert.equal(await loc('.dish-card').count(),6)
  await click('.dish-card:first-child>a')
  assert.equal(await loc('#de-zh').inputValue(),'虾饺')
  assert.match(await loc('#fact-ingredients').inputValue(),/虾.*猪.*笋/s)
  assert.equal(await loc('.de-tag.confirmed').count(),0)
  await click('.brand')
  assert.equal(await loc('.count').innerText(),'3')
  console.log('PASS direct text, question, bilingual chat, resume, correction, explicit save and unverified details')

  await submit(menu)
  await waitReady()
  assert.equal(await loc('.hc-list li').count(),3)
  assert.equal(await loc('.hc-list .hc-warning').count(),1)
  assert.equal(calls.at(-1).history,undefined)
  await noOverflow(p,'menu preview')
  if(!live) {
    await respond('今天68')
    await waitReady(2)
    assert.equal(await loc('.hc-list li').count(),3)
  }
  await click('.hc-actions .primary')
  await loc('.mi-row').first().waitFor()
  assert.equal(await loc('.mi-row input:checked').count(),live?2:3)
  if(live) {
    await loc('.mi-row').last().locator('.mi-price input').fill('68')
    await loc('.mi-row').last().locator('input[type=checkbox]').check()
  }
  await click('.mi-footer .primary')
  await loc('.dish-card').first().waitFor()
  assert.equal(await loc('.dish-card').count(),9)
  console.log('PASS natural-language menu, pending amount and review before batch import')

  await click('.brand')
  await submit(store)
  await waitReady()
  assert.match(await loc('.hc-details').innerText(),/南巷小馆/)
  assert.equal(calls.at(-1).history,undefined)
  await noOverflow(p,'store preview')
  await click('.hc-actions .primary')
  await loc('.sg-review').waitFor()
  assert.doesNotMatch(await loc('.sg-review').innerText(),/榕记|Rong Ji|¥40/)
  await click('.sg-actions .primary')
  await loc('.store-identity').waitFor()
  await reload()
  assert.match(await loc('.store-identity').innerText(),/南巷小馆/)
  assert.match(await loc('.store-grid').innerText(),/示例街十八号/)
  console.log('PASS store recognition, review, manual confirmation, no sample contamination')
  if(!live) {
    await click('.brand')
    await submit('修改资料')
    await waitReady()
    await click('.hc-actions .primary')
    await loc('.sg-review').waitFor()
    assert.ok(await loc('.sg-actions .primary').isDisabled())
    await click('.brand')
    failNext=true
    await submit('帮我看看')
    await loc('.composer [role=alert]').waitFor()
    assert.equal(await loc('.composer textarea').inputValue(),'帮我看看')
    await click('.composer [type=submit]')
    await waitReady()
    assert.equal(await loc('.hc-actions').count(),0)
    await respond('清蒸鲈鱼69')
    await waitReady(2)
    assert.ok(await loc('.hc-actions .primary').isDisabled())
    await click('.hc-actions .secondary')
    assert.equal(await loc('#de-zh').inputValue(),'清蒸鲈鱼')
    assert.equal(await loc('#de-price').inputValue(),'69')
    await click('.brand')
    await submit('慢一点')
    const working=loc('.composer [type=submit]')
    assert.ok(await working.isDisabled())
    assert.equal(await working.getAttribute('aria-label'),'正在整理…')
    assert.equal(await working.getAttribute('aria-busy'),'true')
    assert.ok(await working.locator('.ai-spin').isVisible())
    await loc('.composer textarea').press('Enter')
    assert.equal(calls.filter(call=>call.text==='慢一点').length,1)
    await click('.composer-cancel')
    assert.equal(await loc('.composer textarea').inputValue(),'慢一点')
    release()
    await loc('.hero').waitFor()
    await reload()
    assert.equal(await loc('.queue a[href*="chat="]').count(),0)
    console.log('PASS conflict, error and retry, ambiguous task, duplicates, edit and cancel')
  }else assert.equal(calls.length,4)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
