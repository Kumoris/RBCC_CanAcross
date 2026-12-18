import assert from 'node:assert/strict'
import {launch,shot,stable} from './screen.mjs'

// One fictional sign and, only with --follow-up, one fictional reply.
// Use a fresh browser context. Never run with test:all.
const followUp=process.argv.includes('--follow-up')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  page.setDefaultTimeout(8000)
  let calls=0
  const endpoint='http://localhost:5186/api/store-analysis'
  const agentEndpoint='http://localhost:5186/api/store-agent'
  const answer='分店在广州市荔湾区示例街8号，电话020-0000-0000，人均四十八元。'
  let context
  await page.route('**/api/**',route=>{
    const req=route.request()
    if (calls===0 && req.url()===endpoint) calls++
    else if (followUp && calls===1 && req.url()===agentEndpoint) {
      const body=req.postDataJSON()
      if(body.text!==answer || body.image || body.history || JSON.stringify(body).includes('base64,'))return route.abort()
      context=body.context
      calls++
    } else return route.abort()
    return route.continue()
  })
  await page.goto('http://localhost:5186/#/setup')
  await stable(page)
  assert.equal(await page.locator('#sg-nameZh').inputValue(),'')
  await page.locator('.capture input[type=file]').setInputFiles('public/images/rong-ji-storefront.jpg')
  const response=page.waitForResponse(endpoint,{timeout:50000})
  await page.locator('.ai-analyze:enabled').click()
  const res=await response
  const result=await res.json()
  assert.equal(res.status(),200,result.error)
  await page.locator('.sg-summary').waitFor()
  await shot(page,'storefront-live',true)
  const fields=result.fields
  console.log('AI photo results',JSON.stringify(fields),'Question:',await page.locator('.sg-question h2').innerText())
  assert.equal(calls,1)
  assert.equal(fields.nameZh,'榕记点心')
  assert.match(fields.nameEn,/Rong Ji Dim Sum/i)
  assert.match(fields.hours,/07[:：]00.*21[:：]00/)
  for(const key of ['address','phone','spend','certification','evidence','kitchen'])assert.equal(fields[key],undefined,key)
  console.log('PASS recognition from image only')
  if (followUp) {
    await page.locator('.sa-entry textarea').fill(answer)
    const turn=page.waitForResponse(agentEndpoint,{timeout:50000})
    await page.locator('.sa-send').click()
    const response=await turn
    assert.equal(response.status(),200,(await response.json()).error)
    await page.locator('.sa-stop').waitFor({state:'detached'})
    assert.equal(calls,2)
    assert.equal(context.name,'榕记点心')
    assert.ok(context.filled.includes('hours'))
    assert.ok(context.question)
    const value=k=>page.locator('#sg-'+k).inputValue()
    assert.equal(await value('nameZh'),fields.nameZh)
    assert.equal(await value('nameEn'),fields.nameEn)
    assert.equal(await value('hours'),fields.hours)
    assert.match(await value('address'),/示例街/)
    assert.equal((await value('phone')).replace(/\D/g,''),'02000000000')
    assert.equal(Number(await value('spend')),48)
    assert.equal(await value('kitchen'),'')
    assert.equal(await page.locator('[data-current]').getAttribute('data-field'),'kitchen')
    await shot(page,'agent-storefront-live',true)
    console.log('PASS real photo to chat, one text reply fills three fields, kitchen pending')
  }
}finally {await browser.close()}
