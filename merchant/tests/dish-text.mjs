import assert from 'node:assert/strict'
import {base,launch,stable,noOverflow,shot} from './screen.mjs'

const live=process.argv.includes('--live')
const kind=live?'live':'test'
const browser=await launch()
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1})
const note='玉米虾饺，每份28.50元，主要食材是鲜虾、玉米和竹笋，烹饪方式为蒸。'
const endpoint=new URL('/api/assistant',base).href
const errors=[]
let count=0
const loc=s=>page.locator(s)
const click=s=>loc(s).click()
const field=s=>loc(s).inputValue()
const input=loc('.capture textarea')
const button=loc('.capture .ai-analyze')
const target={draft:{kind:'dish',fields:{nameZh:'玉米虾饺',price:'28.50',category:'dimSum',ingredients:'鲜虾、玉米、竹笋',method:'蒸'}}}
try{
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/**',async route=>{
    const req=route.request()
    if(req.url()!==endpoint || (live && count>0)) {errors.push('Unexpected AI call');return route.abort()}
    const body=req.postDataJSON()
    if(Object.keys(body).sort().join(',')!=='lang,text' || (live && body.text!==note)) {
      errors.push('Unexpected payload');return route.abort()
    }
    count++
    if(live)return route.continue()
    if(body.text==='菜单')return route.fulfill({json:{draft:{kind:'menu',items:[{nameZh:'米饭'}]}}})
    if(body.text==='延迟'){
      await new Promise(r=>setTimeout(r,500))
      return route.fulfill({json:target}).catch(()=>{})
    }
    if(body.text==='缺价')return route.fulfill({json:{draft:{kind:'dish',fields:{nameZh:'玉米虾饺'}}}})
    return route.fulfill({json:target})
  })
  await page.goto(base)
  await stable(page)
  if(!live){
    const bar=loc('.composer textarea')
    for(const width of [1440,390,320]){
      await page.setViewportSize({width,height:width===1440?1000:844})
      await bar.focus()
      await stable(page)
      const style=await bar.evaluate(el=>{
        const s=getComputedStyle(el)
        return {radius:s.borderRadius,pad:parseFloat(s.paddingLeft),height:el.clientHeight,line:parseFloat(s.lineHeight)}
      })
      assert.equal(style.radius,'0px')
      assert.ok(style.pad>=2 && style.height>style.line)
      await noOverflow(page,'Home with focus '+width)
      if(width!==320)await loc('.hero').screenshot({path:'screenshots/home-caret-'+width+'.png',caret:'initial'})
      await bar.fill('虾饺')
      await bar.fill('')
    }
    await page.setViewportSize({width:1440,height:1000})
  }
  await click('main>.quick .q-dish')
  await click('.cap-tabs button:last-child')
  await button.waitFor()
  assert.equal(await button.innerText(),'AI 智能分析')
  assert.ok(await button.isDisabled())
  await input.fill('  ')
  assert.ok(await button.isDisabled())
  await input.fill(note)
  assert.equal(await loc('#de-en').getAttribute('placeholder'),'如有，请填写英文菜名')
  assert.equal(await loc('#de-price').getAttribute('placeholder'),'请填写售价')
  if(!live) {
    await click('.lang')
    assert.equal(await button.innerText(),'Analyze with AI')
    await click('.lang')
    await input.fill('菜单')
    await button.click()
    await loc('.ai-input [role=alert]').waitFor()
    assert.equal(await field('#de-zh'),'')
    await input.fill('延迟')
    await button.click()
    await loc('.ai-analyze[aria-busy=true]').waitFor()
    await input.fill('缺价')
    await page.waitForTimeout(620)
    assert.equal(await field('#de-zh'),'')
    await button.click()
    await loc('.ai-done').waitFor()
    await click('.de-guide .de-link')
    assert.ok(await loc('#de-price').evaluate(el=>el===document.activeElement))
    await input.fill(note)
    await loc('#de-en').fill('House shrimp dumplings')
    await loc('#de-price').fill('30')
    for(const width of [320,390,820,1440]) {
      await page.setViewportSize({width,height:width===1440?1000:844})
      await noOverflow(page,'Text button '+width)
      if(width===390)await shot(page,'dish-text-mobile',true)
    }
  }
  await shot(page,'dish-text-'+kind,true)
  const res=page.waitForResponse(endpoint,{timeout:63000})
  await button.click()
  const reply=await res
  assert.equal(reply.status(),200,(await reply.json()).error)
  await loc('.ai-done').waitFor()
  assert.equal(await field('#de-zh'),'玉米虾饺')
  assert.equal(Number(await field('#de-price')),live?28.5:30)
  if(!live)assert.equal(await field('#de-en'),'House shrimp dumplings')
  assert.match(await field('#fact-ingredients'),/虾/)
  assert.match(await field('#fact-method'),/蒸/)
  assert.equal(await loc('.de-fact:has(#fact-ingredients) .suggested').count(),1)
  assert.equal(await loc('.de-fact .confirmed').count(),0)
  assert.equal(await input.inputValue(),note)
  await noOverflow(page,'Dish text results')
  await shot(page,'dish-text-result-'+kind,true)
  await loc('main[data-storage=ready]').waitFor()
  await page.reload()
  await loc('.ai-done').waitFor()
  assert.match(await field('#fact-ingredients'),/虾/)
  await click('.de-save .primary')
  await loc('.dish-card').filter({hasText:'玉米虾饺'}).waitFor()
  assert.deepEqual(errors,[])
  assert.equal(count,live?1:4)
  console.log('PASS',kind,'single text input, price and ingredient draft, manual protection, reload, explicit save. Calls',count)
}finally{await browser.close()}
