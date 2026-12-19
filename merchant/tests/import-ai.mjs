import assert from 'node:assert/strict'
import { base, launch, stable, noOverflow, shot } from './screen.mjs'

// Only --live sends data. Use fictional fixtures generated in an empty page,
// never the merchant's IndexedDB, uploaded images, or real store contacts.
const live = process.argv.includes('--live')
const browser = await launch()
const items = [
  {nameZh:'陈皮豉汁排骨',nameEn:'Black Bean Ribs with Tangerine Peel',category:'main',price:'26'},
  {nameZh:'香菇滑鸡饭',nameEn:'Chicken and Mushroom Rice',category:'rice',price:'29.50'},
  {nameZh:'桂花莲子羹',nameEn:'Osmanthus Lotus Seed Soup',category:'dessert',price:'16'},
  {nameZh:'时令蒸鱼',nameEn:'Steamed Catch of the Day',category:'main',price:'时价',uncertain:true},
]
const description = '南巷小馆主营粤菜，人均消费约55元。后厨共用蒸柜。'
const sampleFields = {nameZh:'南巷小馆',nameEn:'South Lane Kitchen',address:'示例街十八号',hours:'每日 10:30–21:00'}
const storeResponse = {
  fields:sampleFields,
  questions:[{field:'phone',questionZh:'南巷小馆的订座电话是多少？',questionEn:'How can guests call South Lane Kitchen?'}]
}
async function makeMenu() {
  const art = await browser.newPage({viewport:{width:1080,height:1300}})
  await art.setContent(`<!doctype html><html lang="zh"><meta charset="utf-8"/>
    <style>
      *{box-sizing:border-box;margin:0}body{background:#f9f3e6;color:#243d32;font:30px "PingFang SC",sans-serif;padding:44px}
      main{border:3px solid #355c43;padding:54px 64px;outline:1px solid #355c43;outline-offset:-13px}
      header{text-align:center;border-bottom:3px solid #355c43;padding:12px 0 44px}
      h1{font:750 84px "Songti SC",serif;letter-spacing:.16em;padding-left:.16em}
      header p{letter-spacing:.22em;color:#ae4e22;font-size:25px;font-weight:600}
      h2{font-size:28px;letter-spacing:.16em;color:#ae4e22;margin:42px 0 12px}
      article{display:flex;justify-content:space-between;align-items:center;padding:35px 0;border-bottom:1px solid #ccc5b0}
      b{font-size:43px}small{display:block;font:italic 28px Georgia;margin-top:7px}
      span{font-size:39px;font-weight:650}
      footer{display:flex;justify-content:space-between;padding:48px 0 6px;font-size:30px}
      aside{text-align:center;margin-top:30px;letter-spacing:.2em;color:#8a624e;font-size:22px}
    </style>
    <main><header><h1>南巷小馆</h1><p>SOUTH LANE KITCHEN</p></header><h2>今日餐牌 · MENU</h2>
    ${items.map(i=>'<article><div><b>'+i.nameZh+'</b><small>'+i.nameEn+'</small></div><span>'+(i.uncertain?'时价':'¥ '+i.price)+'</span></article>').join('')}
    <footer><div>示例街十八号</div><div>每日 10:30–21:00</div></footer></main>
    <aside>演示用虚构门店 · DEMO MENU</aside></html>`)
  const buffer = await art.screenshot({path:'screenshots/demo-menu.png',fullPage:true})
  await art.close()
  return {name:'demo-menu.png',mimeType:'image/png',buffer}
}

try {
  const sample = await makeMenu()
  const p = await browser.newPage({viewport:{width:1440,height:1000}})
  p.setDefaultTimeout(6500)
  const errors = []
  const calls = []
  const results = []
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',r=>{
    if (r.url().includes('/api/')) calls.push(r.url().split('/').at(-1))
  })
  p.on('response',async r=>{
    if (r.url().includes('/api/')) results.push(await r.json().catch(()=>null))
  })
  if (!live) {
    await p.route('**/api/menu-analysis',async r=>{
      const input = r.request().postDataJSON()
      assert.ok(input.image.startsWith('data:image/jpeg;base64,'))
      assert.equal(input.text,undefined)
      await r.fulfill({json:{items}})
    })
    await p.route('**/api/store-analysis',async r=>{
      const input = r.request().postDataJSON()
      if (input.text) {
        assert.equal(input.text,description)
        assert.equal(input.image,undefined)
        await r.fulfill({json:{fields:{nameZh:'南巷小馆',cuisine:'粤菜',spend:'55',kitchen:'共用蒸柜'},questions:[]}})
      } else {
        assert.ok(input.image.startsWith('data:image/jpeg;base64,'))
        await r.fulfill({json:storeResponse})
      }
    })
  }
  const loc = s=>p.locator(s)
  const click = s=>loc(s).click()
  const upload = ()=>loc('.capture input[type=file]').setInputFiles(sample)
  async function reload(){
    await loc('main[data-storage=ready]').waitFor()
    await p.reload()
    await stable(p)
  }
  async function response(selector){
    await loc(selector+',.ai-input [role=alert]').first().waitFor({timeout:95000})
    if(await loc('.ai-input [role=alert]').count()) throw new Error(await loc('.ai-input [role=alert]').innerText())
    assert.doesNotMatch(await loc('body').innerText(), /deep\s*seek/i)
  }
  async function checkLayouts(label){
    for (const width of [320,390,820,1024,1440]) {
      await p.setViewportSize({width,height:980})
      await noOverflow(p,label+' '+width)
    }
    await shot(p,label+(live?'-live':'-test'),true)
  }

  await p.goto(base)
  await stable(p)
  await click('main>.quick .q-menu')
  await upload()
  await response('.mi-row')
  const read = await loc('.mi-row').evaluateAll(rows=>rows.map(row=>({
    name:row.querySelector('.mi-names input').value,price:row.querySelector('.mi-price input').value,
    selected:row.querySelector('input[type=checkbox]').checked,
  })))
  console.log(live?'LIVE':'MOCK','menu',JSON.stringify(read))
  assert.equal(read.length,4)
  for (const line of items) {
    const row = read.find(r=>r.name===line.nameZh)
    assert.ok(row,line.nameZh+' missing')
    if (line.uncertain) assert.equal(row.price,'')
    else assert.equal(Number(row.price),Number(line.price))
    assert.equal(row.selected,!line.uncertain)
  }
  assert.equal(await loc('.mi-row .mi-fix').count(),1)
  await click('.cap-zoom')
  await click('.cap-viewer button:first-child')
  assert.equal(await loc('.cap-viewer img.large').count(),1)
  await p.keyboard.press('Escape')
  await checkLayouts('menu-ai')
  await click('.lang')
  await noOverflow(p,'English menu')
  await click('.lang')
  await reload()
  assert.equal(await loc('.mi-row').count(),4)
  assert.equal(calls.length,1)
  await loc('.mi-price input').first().fill('28.50')
  await click('.mi-footer .primary')
  await loc('.dish-grid').waitFor()
  await reload()
  assert.equal(await loc('.dish-card').count(),8)
  assert.equal(await loc('.dish-card').filter({hasText:'¥28.50'}).count(),1)
  await click('nav a[href="#/menu"]')
  await click('.batch-link a')
  await loc('.mi-review').waitFor()
  assert.equal(await loc('.mi-row').count(),1)
  assert.equal(await loc('.mi-price input').inputValue(),'')
  await loc('.mi-price input').fill('68')
  await loc('.mi-row input[type=checkbox]').check()
  await click('.mi-footer .primary')
  await loc('.dish-grid').waitFor()
  assert.equal(await loc('.dish-card').count(),9)
  console.log('PASS zoom, edit, partial batch save, pending price, resume and import')
  await click('.brand')
  await click('main>.quick .q-store')
  await upload()
  await loc('.ai-analyze:enabled').waitFor()
  assert.equal(calls.length,1)
  await click('.ai-analyze')
  await response('.sg-summary')
  const photoFields = results.at(-1).fields
  console.log(live?'LIVE':'MOCK','store',JSON.stringify(photoFields),await loc('.sg-question h2').innerText())
  assert.equal(photoFields.nameZh,'南巷小馆')
  assert.match(photoFields.hours,/10[:：]30/)
  assert.equal(photoFields.spend,undefined)
  assert.equal(photoFields.certification,undefined)
  assert.ok(results.at(-1).questions.some(q=>q.field==='phone'))
  assert.equal(await loc('#sg-phone').inputValue(),'')
  await checkLayouts('store-ai')
  await click('.lang')
  await noOverflow(p,'English store guide')
  assert.match(await loc('.sg-question h2').innerText(),/[a-z]/i)
  await click('.lang')
  await loc('#sg-phone').fill('020-0000-0000')
  await reload()
  assert.equal(await loc('#sg-phone').inputValue(),'020-0000-0000')
  await click('.sg-steps button:nth-child(3)')
  await loc('#sg-spend').fill('60')
  await click('.cap-tabs button:nth-child(3)')
  await loc('.capture textarea').fill(description)
  await click('.ai-analyze')
  await response('.sg-conflict')
  console.log(live?'LIVE':'MOCK','text',JSON.stringify(results.at(-1).fields))
  assert.match(await loc('.sg-conflict').innerText(),/55/)
  assert.equal(await loc('#sg-spend').inputValue(),'60')
  await click('.sg-summary button')
  assert.ok(await loc('.sg-actions .primary').isDisabled())
  await click('.sg-review .sg-badge.pending:visible')
  await click('.sg-conflict .secondary')
  await click('.sg-summary button')
  await loc('.sg-review').waitFor()
  assert.doesNotMatch(await loc('.sg-review').innerText(),/榕记|Rong Ji/)
  assert.match(await loc('.sg-review').innerText(),/蒸柜/)
  await click('.sg-actions .primary')
  await loc('.store-identity').waitFor()
  await reload()
  const store = await loc('.store-grid').innerText()
  assert.match(store,/南巷小馆/)
  assert.match(store,/020-0000-0000/)
  assert.match(store,/¥60/)
  assert.deepEqual(calls,['menu-analysis','store-analysis','store-analysis'])
  console.log('PASS photo extraction, dynamic question, draft, bilingual, text, conflict protection, review and save')
  if (!live) {
    await click('.brand')
    await click('main>.quick .q-menu')
    const picker = p.waitForEvent('filechooser')
    await click('.cap-commands button:last-child')
    await (await picker).setFiles(sample)
    await loc('.ai-analyze:enabled').waitFor()
    p.once('dialog',d=>d.accept())
    await click('.cap-example button')
    await loc('.mi-row').first().waitFor()
    assert.equal(await loc('.mi-row').count(),4)
    assert.equal(calls.length,3)
    await click('.brand')
    await click('main>.quick .q-menu')
    await click('.cap-tabs button:last-child')
    p.once('dialog',d=>d.accept())
    await loc('.capture textarea').fill('生煎包 12')
    await click('.mi-split button')
    await loc('.mi-row').first().waitFor()
    assert.equal(await loc('.mi-row').count(),1)
    assert.equal(await loc('.mi-names input').first().inputValue(),'生煎包')
    assert.equal(calls.length,3)
    console.log('PASS local-only upload, preset and manual input stay separate without AI calls')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
