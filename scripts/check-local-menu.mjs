import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { launch } from '../merchant/tests/screen.mjs'
import connection from '../backend/database/connection.cjs'

// A fresh server, profile, menu and browser. No calls to an AI provider.
const dir = await mkdtemp(join(tmpdir(), 'canacross-menu-'))
const databaseTest = process.argv.includes('--test-postgres')
const out = databaseTest ? 'preview.local/postgres-menu/' : 'preview.local/local-menu/'
await mkdir(out, { recursive:true })
process.env.PROFILE_FILE = join(dir, 'profile.json')
process.env.LOCAL_MENU_DIR = dir
process.env.LOCAL_MENU_ENABLED = '1'
delete process.env.CANACROSS_STORAGE
if (databaseTest) {
  const url = process.env.CANACROSS_TEST_DB_URL
  const config = connection.connectionOptions({SUPABASE_DB_URL:url})
  assert.equal(config.host,'127.0.0.1')
  assert.match(config.database,/^canacross_test_[a-f0-9]{16}$/)
  process.env.SUPABASE_DB_URL = url
  process.env.CANACROSS_STORAGE = 'supabase'
}
delete process.env.PROFILE_API_URL
const viewport = { width:760, height:930 }
const errors = [], times = []
let server, browser, guest, merchant
const button = (page, name) => page.getByRole('button', { name, exact:true })
const tick = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
async function capture(page, name) {
  await page.locator('.toast').waitFor({state:'hidden'})
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(im=>im.decode().catch(()=>{})))
    window.scrollTo(0,0)
  })
  await tick(page)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1),false,name)
  await page.screenshot({path: out+name+'.png',animations:'disabled'})
}
try {
  server = await createServer({server:{host:'127.0.0.1',port:5197,strictPort:false},logLevel:'error'})
  await server.listen()
  const base='http://127.0.0.1:'+server.httpServer.address().port
  const api=base+'/api/v1/local-menu'
  browser=await launch()
  merchant=await browser.newPage({viewport})
  guest=await browser.newPage({viewport})
  for(const page of [merchant,guest]) {
    page.setDefaultTimeout(7500)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('request',request=>{
      const url = new URL(request.url())
      if(url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/v1/')) errors.push(url.pathname)
    })
  }
  const m=selector=>merchant.locator(selector)
  const g=selector=>guest.locator(selector)
  const dish=m('.dish-card').filter({hasText:'鲜虾肠粉'})
  const row=g('.live-venue [data-item]')
  const modal=g('.live-dialog')
  async function menu() {
    const res=await merchant.request.get(api)
    assert.ok(res.ok())
    return res.json()
  }
  const checkStatus=async status=>{
    await g('.live-dialog [data-result="'+status+'"]').waitFor()
    assert.equal(await row.getAttribute('data-match'),status)
  }
  async function preference(option,scope=guest,skip=false) {
    await scope.locator('.live-choice').click()
    const editor=guest.locator('.live-editor')
    if(option) await button(editor,option).click()
    await button(editor,skip?'暂时跳过':'保存偏好').click()
    await editor.waitFor({state:'hidden'})
  }
  async function fact(key,value){
    const field=m('#fact-'+key)
    await field.fill(value)
    if(value) await m('.de-value:has(#fact-'+key+') .de-check').click()
  }
  async function save(){
    await m('.de-save .primary').click()
    await dish.locator('.pub-actions').waitFor()
    await m('main[data-storage="ready"]').waitFor()
  }
  let revision=0
  async function publish(action, expectedPrice,preview=false) {
    const remove=action==='unpublish'
    await dish.locator(remove?'.pub-drop':'.pub-actions button:first-child').click()
    await m('.pub-modal[open]').waitFor()
    if(preview) await capture(merchant,'merchant-preview')
    assert.equal(await guest.evaluate(()=>document.visibilityState),'visible')
    const result=merchant.waitForResponse(r=>r.url().startsWith(api+'/dishes/') && r.request().method()===(remove?'DELETE':'PUT'))
    const click=m('.pub-modal .primary').click()
    const response=await result
    const start=performance.now()
    assert.ok(response.ok(), action+' failed: HTTP '+response.status())
    const body=await response.json()
    assert.equal(body.revision, ++revision)
    await g('.live-venue[data-revision="'+revision+'"]').waitFor({timeout:6500})
    if(remove){
      await modal.waitFor({state:'hidden'})
      assert.equal(await row.count(),0)
      assert.match(await g('.live-venue').innerText(),/已下架/)
    }else{
      assert.equal(await row.count(),1)
      assert.ok((await row.innerText()).includes('¥'+expectedPrice+'.00'))
      if(action!=='publish') {
        assert.ok((await modal.locator('h2').innerText()).includes('¥'+expectedPrice+'.00'))
        if(action==='facts') assert.match(await modal.locator('dl').innerText(),/猪油/)
      }
    }
    await tick(guest)
    const ms=Math.round(performance.now()-start)
    times.push({revision,action,ms})
    console.log(revision,action,ms+'ms')
    await click
    await m('.pub-modal').waitFor({state:'hidden'})
    return body.dishId
  }
  await Promise.all([merchant.goto(base+'/landing/merchant.html#/menu'), guest.goto(base+'/restaurants/GZ_M_RONGJI')])
  await m('.pub-bar').waitFor()
  if (databaseTest) assert.equal((await menu()).storage,'postgres')
  await g('.live-venue[data-revision="0"]').waitFor()
  assert.equal((await menu()).items.length,0)
  assert.equal(await m('.pub-actions').count(),5)
  await capture(guest,'guest-empty-en')
  await g('.live-tools button:last-child').click()
  await button(guest,'设置猪来源偏好').waitFor()
  await preference('猪油', g('.live-prefs'))
  await m('.row-actions .primary').click()
  await m('.cap-example button').click()
  assert.equal(await m('#de-price').inputValue(),'15')
  await m('#de-price').fill('28')
  await fact('ingredients','鲜虾、米浆')
  await fact('sauces','酱油')
  await fact('broth','无')
  await fact('cookingOil','')
  await button(merchant,'保存草稿').click()
  await dish.waitFor()
  assert.equal(await dish.locator('.pub-actions').count(),0)
  assert.equal((await menu()).revision,0)
  await dish.locator('a').first().click()
  await save()
  assert.equal((await menu()).revision,0)
  for(let round=0;round<3;round++){
    if(round){
      await dish.locator('a').first().click()
      await m('#de-price').fill('28')
      await fact('cookingOil','')
      await save()
    }
    const id=await publish('publish',28,round===0)
    await row.click()
    await checkStatus('NEEDS_CONFIRMATION')
    assert.match(await modal.innerText(),/用油待核实/)
    const card=g('.dc-viewer-context')
    if(!round){
      await modal.locator('.dc-launch').click()
      await card.waitFor()
      assert.match(await card.innerText(),/会用猪油吗/)
      await card.locator('.dc-dismiss button').click()
      await card.waitFor({state:'hidden'})
    }
    await preference('不吃猪肉 · 范围待定',modal)
    if(!round){
      await modal.locator('.dc-launch').click()
      await card.waitFor()
      assert.match(await card.innerText(),/会用猪油吗/)
    }
    await dish.locator('a').first().click()
    await fact('cookingOil','猪油')
    await save()
    const saved=(await menu()).items
    assert.equal(saved.length,1)
    assert.ok(!saved[0].facts.cookingOil)
    assert.ok(!('input' in saved[0]))
    await publish('facts',28)
    if(!round){
      assert.doesNotMatch(await card.innerText(),/会用猪油吗|请帮我确认|猪来源成分全部|猪油|lard/i)
      await card.locator('.dc-dismiss button').click()
      await card.waitFor({state:'hidden'})
    }
    await button(modal,'补充偏好').waitFor()
    await checkStatus('NEEDS_CONFIRMATION')
    if(!round){
      await capture(guest,'guest-pending')
      await preference('',modal,true)
      await checkStatus('NEEDS_CONFIRMATION')
      await preference('只避开猪肉本身',modal)
      await checkStatus('MATCHED')
      await preference('全部猪来源成分',modal)
      await checkStatus('EXCLUDED')
      await modal.locator('.dc-launch').click()
      await card.waitFor()
      assert.match(await card.innerText(),/含有猪油/)
      await card.locator('.dc-dismiss button').click()
      await card.waitFor({state:'hidden'})
    }
    await preference('猪油',modal)
    await checkStatus('EXCLUDED')
    await dish.locator('a').first().click()
    await m('#de-price').fill('32')
    await save()
    assert.equal((await menu()).items[0].priceFen,2800)
    await publish('price',32)
    await checkStatus('EXCLUDED')
    if(!round) {
      await capture(guest,'guest-conflict')
      await m('.search-box input').fill('鲜虾肠粉')
      await m('.dish-card').nth(1).waitFor({state:'detached'})
      await capture(merchant,'merchant-menu')
      await modal.locator('header button').click()
      await capture(guest,'guest-menu')
      await Promise.all([merchant,guest].map(p=>p.setViewportSize({width:1440,height:970})))
      await capture(guest,'guest-wide')
      await capture(merchant,'merchant-wide')
      await g('.live-tools button:last-child').click()
      await g('.live-tools').getByText('中文').waitFor()
      await m('.lang').click()
      await m('.pub-bar').getByText('Open guest view').waitFor()
      await capture(merchant,'merchant-wide-en')
      await row.click()
      await checkStatus('EXCLUDED')
      assert.match(await modal.innerText(),/Shrimp Rice Rolls/i)
      await capture(guest,'guest-wide-en')
      await modal.locator('header button').click()
      await g('.live-tools button:last-child').click()
      await m('.lang').click()
      await Promise.all([merchant,guest].map(p=>p.setViewportSize(viewport)))
      await guest.context().setOffline(true)
      await g('.live-indicator[data-stale=true]').waitFor()
      assert.match(await row.innerText(),/32.00/)
      await guest.context().setOffline(false)
      await g('.live-indicator[data-stale=false]').waitFor()
      await guest.reload()
      await g('.live-venue[data-revision="3"]').waitFor()
      await row.click()
      await checkStatus('EXCLUDED')
    }
    await modal.locator('.live-choice').click()
    await modal.locator('.live-editor').waitFor()
    await publish('unpublish')
    const old=await guest.request.get(base+'/api/v1/catalog/dishes/'+id)
    assert.equal(old.status(),404)
    assert.equal((await menu()).items.length,0)
  }
  // Uploaded dish photos follow the saved dish on publication, never before it.
  await m('.row-actions .primary').click()
  await m('.capture input[type=file]').setInputFiles('public/images/rolls.webp')
  await m('.cap-preview img').waitFor()
  await m('#de-zh').fill('手工肠粉')
  await m('#de-price').fill('0')
  await m('.de-save .primary').click()
  const extra=m('.dish-card').filter({hasText:'手工肠粉'})
  await extra.locator('.pub-actions button').first().click()
  await m('.pub-preview img').waitFor()
  assert.equal(await m('.pub-modal input[type=checkbox]').count(),0)
  assert.equal((await menu()).revision,12)
  await m('.pub-modal .primary').click()
  await m('.pub-modal').waitFor({state:'hidden'})
  const published=(await menu()).items[0]
  assert.match(published.imageRef,/^\/api\/v1\/local-menu\/images\/[0-9a-f]{64}\.jpg$/)
  assert.equal((await guest.request.get(base+published.imageRef)).status(),200)
  await g('.live-venue[data-revision="13"]').waitFor()
  assert.match(await row.innerText(),/¥0\.00/)
  async function verifyImage(locator,ref) {
    const image=locator.locator('img')
    await image.waitFor()
    assert.equal(await image.getAttribute('src'),ref)
    assert.ok(await image.evaluate(async img=>{await img.decode();return img.naturalWidth>0}))
  }
  await verifyImage(row,published.imageRef)
  await row.click()
  await verifyImage(modal,published.imageRef)
  await button(extra,'已发布 · 更新').waitFor()
  await extra.locator('.pub-actions button').first().click()
  await m('.pub-modal .primary').click()
  await m('.pub-modal').waitFor({state:'hidden'})
  assert.equal((await menu()).revision,13)
  async function updatePhoto(path,nextRevision) {
    await extra.locator('a').first().click()
    if (path) {
      const previous=await m('.capture').evaluate(el=>el.querySelector('.cap-preview img')?.src ?? null)
      await m('.capture input[type=file]').setInputFiles(path)
      await merchant.waitForFunction(old=>document.querySelector('.cap-preview img')?.src &&
        document.querySelector('.cap-preview img').src!==old,previous)
    } else await m('.cap-clear').click()
    await m('.de-save .primary').click()
    await button(extra,'修改待发布').click()
    assert.equal((await menu()).revision,nextRevision-1)
    assert.equal(await m('.pub-modal input[type=checkbox]').count(),0)
    assert.equal(await m('.pub-preview img').count(),path?1:0)
    await m('.pub-modal .primary').click()
    await g('.live-venue[data-revision="'+nextRevision+'"]').waitFor()
    const {imageRef}=(await menu()).items[0]
    if(path) {
      assert.ok(imageRef)
      await verifyImage(row,imageRef)
      await verifyImage(modal,imageRef)
    } else {
      assert.equal(imageRef,null)
      assert.equal(await row.locator('img').count(),0)
      assert.equal(await modal.locator('img').count(),0)
    }
    return imageRef
  }
  const replacement=await updatePhoto('public/images/fish.webp',14)
  assert.notEqual(replacement,published.imageRef)
  assert.equal((await guest.request.get(base+published.imageRef)).status(),404)
  await updatePhoto(null,15)
  assert.equal((await guest.request.get(base+replacement)).status(),404)
  await updatePhoto('public/images/rolls.webp',16)
  await m('.top-right summary').click()
  await m('.top-right details a[href="#/settings"]').click()
  merchant.once('dialog',d=>d.accept())
  await button(merchant,'重置演示数据').click()
  await m('main>.quick').waitFor()
  await merchant.goto(base+'/landing/merchant.html#/menu')
  await m('.pub-live>button').click()
  assert.equal((await menu()).revision,16)
  assert.equal(await extra.count(),0)
  await button(m('.pub-live'),'下架').click()
  await m('.pub-modal .primary').click()
  await g('.live-venue[data-revision="17"]').waitFor()
  assert.equal((await guest.request.get(base+published.imageRef)).status(),404)
  assert.deepEqual(errors,[])
  const report={times,maxMs:Math.max(...times.map(t=>t.ms)),over5s:times.filter(t=>t.ms>5000).length}
  await writeFile(out+'results.json',JSON.stringify(report,null,2)+'\n')
  assert.equal(report.over5s,0)
  console.log('PASS two-window menu, 12 real UI operations, max',report.maxMs,'ms')
} catch(error) {
  for(const [name,page] of [['merchant',merchant],['guest',guest]]) if(page) {
    console.error(name,(await page.locator('body').innerText().catch(()=>'' )).slice(0,650))
    await page.screenshot({path:out+name+'-error.png'}).catch(()=>{})
  }
  console.error(errors)
  throw error
} finally {
  await browser?.close()
  await server?.close()
  await rm(dir,{force:true,recursive:true})
}
