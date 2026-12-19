// Run through test:postgres -- --public on the production build, never a deployed store.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,readFile,rm,mkdir} from 'node:fs/promises'
import {createServer} from 'node:https'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {launch} from '../merchant/tests/screen.mjs'
import connection from '../backend/database/connection.cjs'

const url=process.env.CANACROSS_TEST_DB_URL
const config=connection.connectionOptions({SUPABASE_DB_URL:url})
assert.equal(config.host,'127.0.0.1')
assert.match(config.database,/^canacross_test_[a-f0-9]{16}$/)
const dir=await mkdtemp(join(tmpdir(),'cc-https-'))
const out='preview.local/public-menu/'
await mkdir(out,{recursive:true})
let tls,app,browser
try {
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=127.0.0.1','-keyout','key.pem','-out','cert.pem'],{cwd:dir,stdio:'ignore'})
  tls=createServer({key:await readFile(join(dir,'key.pem')),cert:await readFile(join(dir,'cert.pem'))})
  tls.listen(0,'127.0.0.1')
  await once(tls,'listening')
  const base='https://127.0.0.1:'+tls.address().port
  const code=randomBytes(18).toString('hex')
  Object.assign(process.env,{SUPABASE_DB_URL:url,CANACROSS_STORAGE:'supabase',
    CANACROSS_PUBLIC_MENU_ENABLED:'true',MERCHANT_ORIGIN:base,MERCHANT_DEMO_CODE:code,
    MERCHANT_DEEPSEEK_API_KEY:'',AI_ENABLED:'false',DEEPGRAM_API_KEY:''})
  app=(await import('../backend/host.mjs')).default
  tls.on('request',app.listeners('request')[0])
  browser=await launch()
  // Only the disposable loopback certificate above. PostgreSQL configuration is unchanged.
  const newPage=async(width,height)=>{
    const page=await browser.newPage({viewport:{width,height},ignoreHTTPSErrors:true})
    page.setDefaultTimeout(8000)
    await page.route('**/*',route=>route.request().url().startsWith(base+'/') ? route.continue() : route.abort())
    return page
  }
  const merchant=await newPage(1360,920)
  const guest=await newPage(390,844)
  const errors=[]
  for(const page of [merchant,guest]) {
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(r.url().endsWith('/api/v1/profile')) errors.push('shared visitor profile')})
  }
  const api=base+'/api/v1/local-menu'
  const read=async()=> (await guest.request.get(api)).json()
  assert.equal((await guest.request.get(base+'/api/ready')).status(),200)
  assert.equal((await guest.request.get(base+'/api/v1/profile')).status(),404)
  assert.equal((await guest.request.put(api+'/dishes/a')).status(),401)
  assert.equal((await guest.request.post(base+'/api/dish-analysis',{headers:{origin:base}})).status(),401)
  const initial=await read()
  assert.equal(initial.access,'guest')
  assert.equal(initial.items.length,0)
  await Promise.all([merchant.goto(base+'/landing/merchant.html#/menu'),guest.goto(base+'/restaurants/GZ_M_RONGJI')])
  const m=q=>merchant.locator(q)
  const row=guest.locator('.live-venue [data-item]')
  await guest.locator('.live-venue[data-revision="'+initial.revision+'"]').waitFor()
  await m('#pub-code').fill(code)
  await m('.pub-auth button').click()
  await m('.pub-live').waitFor()
  await merchant.reload()
  await m('.pub-live').waitFor()
  await guest.locator('.live-tools button:last-child').click()
  await guest.locator('.live-prefs .live-choice').click()
  await guest.getByRole('button',{name:'猪油',exact:true}).click()
  await guest.locator('.live-editor .live-primary').click()
  await guest.reload()
  await guest.getByRole('button',{name:'猪油',exact:true}).waitFor()
  const other=await newPage(390,844)
  await other.goto(base+'/restaurants/GZ_M_RONGJI')
  await other.getByRole('button',{name:'Set pork preference',exact:true}).waitFor()
  await other.close()
  await m('.row-actions .primary').click()
  await m('.capture input[type=file]').setInputFiles('public/images/rolls.webp')
  await m('.cap-preview img').waitFor()
  await m('#de-zh').fill('手工肠粉')
  await m('#de-price').fill('28')
  await m('#fact-cookingOil').fill('猪油')
  await m('.de-value:has(#fact-cookingOil) .de-check').click()
  await m('.de-save .primary').click()
  const dish=m('.dish-card').filter({hasText:'手工肠粉'})
  const publish=async(step,price)=>{
    await dish.locator(price?'.pub-actions button:first-child':'.pub-drop').click()
    const response=merchant.waitForResponse(r=>r.url().startsWith(api+'/dishes/'))
    await m('.pub-modal .primary').click()
    assert.ok((await response).ok())
    const start=performance.now()
    await guest.locator('.live-venue[data-revision="'+(initial.revision+step)+'"]').waitFor({timeout:5000})
    console.log('Hosted menu step',step,Math.round(performance.now()-start)+'ms')
    if(price) assert.ok((await row.innerText()).includes('¥'+price+'.00'))
    else assert.equal(await row.count(),0)
    await m('.pub-modal').waitFor({state:'hidden'})
  }
  await dish.waitFor()
  assert.equal((await read()).items.length,0)
  await publish(1,28)
  const [item]=(await read()).items
  assert.ok(!('localDishId' in item))
  assert.match(item.imageRef,/^\/api\/v1\/local-menu\/images\//)
  await row.locator('img').evaluate(img=>img.decode())
  assert.equal(await row.getAttribute('data-match'),'EXCLUDED')
  await guest.screenshot({path:out+'phone.png'})
  await dish.getByRole('button',{name:'已发布 · 更新'}).waitFor()
  await m('.pub-scan').click()
  await m('.pub-qr svg').waitFor()
  await merchant.evaluate(()=>scrollTo(0,0))
  await merchant.screenshot({path:out+'desktop.png'})
  await m('.pub-scan').click()
  await dish.locator('a').first().click()
  await m('#de-price').fill('32')
  await m('.de-save .primary').click()
  await publish(2,32)
  await guest.reload()
  await row.waitFor().catch(async error=>{
    console.error('Guest after reload:',(await guest.locator('body').innerText()).slice(0,500),errors)
    throw error
  })
  assert.match(await row.innerText(),/32\.00/)
  await publish(3)
  assert.equal((await guest.request.get(base+item.imageRef)).status(),404)
  await m('.pub-auth button').click()
  await m('#pub-code').waitFor()
  assert.equal((await merchant.request.delete(api+'/dishes/a')).status(),401)
  for(const page of [guest,merchant]) assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.deepEqual(errors,[])
  console.log('PASS HTTPS desktop publish, mobile guest photo, price, refresh, unpublish, session isolation')
} finally {
  await browser?.close()
  tls?.close()
  app?.close()
  await rm(dir,{recursive:true,force:true})
}
