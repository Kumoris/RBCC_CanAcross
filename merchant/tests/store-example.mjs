import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { base, launch, noOverflow, shot, stable } from './screen.mjs'

// Test the image seen by the merchant, including stale local photo drafts.
// A supplied APP_URL can point at a local landing/merchant.html bundle.
const browser = await launch()
const asset=readFileSync('public/images/rong-ji-storefront.jpg').toString('base64')
const offline=new URL('../CanAcross-Merchant.html',import.meta.url).href
const targets=process.env.APP_URL?[base]:[base,offline]
try {
  for (const target of targets) {
    const bundled=target.startsWith('file:') || target.includes('merchant.html')
    const page=await browser.newPage({viewport:{width:1440,height:950},offline:target.startsWith('file:')})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/**',r=>{errors.push('Unexpected API call');return r.abort()})
    page.setDefaultTimeout(6500)
    const loc=s=>page.locator(s)
    const field=k=>loc('#sg-'+k).inputValue()
    const click=s=>loc(s).click()
    const next=()=>click('.sg-actions .primary')
    const ready=async()=>{await loc('main[data-storage=ready]').waitFor();await stable(page)}
    const expectedPhoto=bundled?'data:image/jpeg;base64,'+asset:'/images/rong-ji-storefront.jpg'
    async function checkPhoto(){
      const img=loc('.cap-preview img')
      await img.waitFor()
      assert.ok(await img.getAttribute('src')===expectedPhoto,'Expected the new sign image')
      assert.equal(await img.evaluate(i=>i.naturalWidth),1448)
      assert.match(await loc('.sg-question').innerText(),/门头招牌/)
      assert.equal(await field('nameZh'),'榕记点心')
      assert.equal(await field('nameEn'),'Rong Ji Dim Sum')
    }
    await page.goto(new URL('#/setup',target).href)
    await ready()
    assert.equal(await field('nameZh'),'')
    assert.equal(await field('nameEn'),'')
    assert.ok(await loc('.cap-example img').getAttribute('src')===expectedPhoto)
    await click('.cap-example button')
    await ready()
    await checkPhoto()
    await noOverflow(page,'Storefront desktop')
    if(!target.startsWith('file:'))await shot(page,'storefront-example',true)
    await click('.cap-zoom')
    await click('.cap-viewer button:first-child')
    await loc('.cap-viewer img.large').waitFor()
    await page.keyboard.press('Escape')
    await click('.lang')
    assert.match(await loc('.sg-question').innerText(),/sign/)
    await noOverflow(page,'Storefront English')
    if(!target.startsWith('file:'))await shot(page,'storefront-example-en',true)
    await click('.lang')
    await next()
    assert.equal(await field('address'),'')
    assert.equal(await field('phone'),'')
    if(!target.startsWith('file:'))await shot(page,'storefront-followup',true)
    await loc('#sg-address').fill('示例街八号')
    await next()
    assert.equal(await field('cuisine'),'广式早茶、点心、肠粉')
    assert.equal(await field('spend'),'')
    await loc('#sg-spend').fill('40')
    assert.equal(await loc('.sg-field:has(#sg-spend) .sg-badge').count(),0)
    await next()
    assert.equal(await field('hours'),'07:00–21:00')
    await next()
    for (const k of ['kitchen','certification','evidence'])assert.equal(await field(k),'')
    await next()
    await loc('.sg-review').waitFor()
    assert.equal(await loc('.sg-review .sg-badge:not(.pending)').count(),4)
    await ready()
    await page.reload()
    await ready()
    assert.match(await loc('.sg-review').innerText(),/示例街八号/)
    await click('.sg-steps button:first-child')
    for (const width of [820,390,320]) {
      await page.setViewportSize({width,height:844})
      await noOverflow(page,'Storefront '+width)
      if(width===390&&!target.startsWith('file:'))await shot(page,'storefront-example-mobile',true)
    }
    // Simulate a previously persisted example in this test profile only.
    await ready()
    await page.evaluate(async()=>{
      const request=indexedDB.open('canacross-merchant')
      const db=await new Promise((resolve,reject)=>{
        request.onsuccess=()=>resolve(request.result)
        request.onerror=()=>reject(request.error)
      })
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('work','readwrite')
        const work=tx.objectStore('work')
        const r=work.get('v1')
        r.onsuccess=()=>{
          const saved=r.result
          const draft=saved.storeDraft
          draft.address='广州市荔湾区'
          draft.spend='40'
          draft.input.photo='/images/canton-tower-dining.jpg'
          work.put(saved,'v1')
        }
        tx.oncomplete=()=>resolve()
        tx.onabort=()=>reject(tx.error)
      })
      db.close()
    })
    await page.reload()
    await ready()
    await checkPhoto()
    await next()
    assert.equal(await field('address'),'')
    await next()
    assert.equal(await field('spend'),'')
    assert.deepEqual(errors,[])
    console.log('PASS',target,'bilingual sign, zoom, source-only fields, manual edits, recovery, old sample, no API calls')
    await page.close()
  }
} finally {await browser.close()}
