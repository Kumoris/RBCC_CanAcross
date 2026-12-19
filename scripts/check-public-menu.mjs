// Run through test:postgres -- --public on the production build, never a deployed store.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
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
  const liveAuth=process.argv.includes('--live-auth')
  const email=liveAuth ? process.env.MERCHANT_TEST_EMAIL : 'merchant@example.org'
  const password=liveAuth ? process.env.MERCHANT_TEST_PASSWORD : randomBytes(18).toString('hex')
  delete process.env.MERCHANT_TEST_EMAIL
  delete process.env.MERCHANT_TEST_PASSWORD
  assert.ok(email && password,'Set MERCHANT_TEST_EMAIL and MERCHANT_TEST_PASSWORD for --live-auth')
  Object.assign(process.env,{SUPABASE_DB_URL:url,CANACROSS_STORAGE:'supabase',
    CANACROSS_PUBLIC_MENU_ENABLED:'true',MERCHANT_ORIGIN:base,
    MERCHANT_DEEPSEEK_API_KEY:'',AI_ENABLED:'false',DEEPGRAM_API_KEY:''})
  // Substitute only the external identity service in the default offline run.
  const network=globalThis.fetch
  if (!liveAuth) {
    const id=randomUUID()
    Object.assign(process.env,{SUPABASE_URL:'https://fixture.supabase.co',
      SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',MERCHANT_AUTH_USER_ID:id})
    globalThis.fetch=async (endpoint,init)=>{
      if (endpoint===process.env.SUPABASE_URL+'/auth/v1/logout?scope=local') return new Response(null,{status:204})
      assert.equal(endpoint,process.env.SUPABASE_URL+'/auth/v1/token?grant_type=password')
      const body=JSON.parse(init.body)
      if (body.email!==email || body.password!==password) return new Response(null,{status:400})
      return Response.json({user:{id,email_confirmed_at:new Date().toISOString()},
        access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600})
    }
  }
  try {app=(await import('../backend/host.mjs')).default} finally {globalThis.fetch=network}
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
  const aiAccess=async(page,signedIn)=>{
    for(const path of ['dish-analysis','menu-analysis','store-analysis','assistant','store-agent']) {
      const res=await page.request.post(base+'/api/'+path,{headers:{origin:base}})
      assert.equal(res.status(),signedIn ? 503 : 401)
      assert.equal((await res.json()).error,signedIn ? 'noKey' : 'signIn')
    }
  }
  await aiAccess(guest,false)
  const initial=await read()
  assert.equal(initial.access,'guest')
  assert.equal(initial.items.length,0)
  await Promise.all([merchant.goto(base+'/landing/merchant.html#/menu'),guest.goto(base+'/restaurants/GZ_M_RONGJI')])
  const m=q=>merchant.locator(q)
  const row=guest.locator('.live-venue [data-item]')
  await guest.locator('.live-venue[data-revision="'+initial.revision+'"]').waitFor()
  const submit=m('.pub-auth button[type=submit]')
  await m('#pub-email').waitFor()
  await merchant.screenshot({path:out+'login.png'})
  await merchant.setViewportSize({width:390,height:844})
  await merchant.screenshot({path:out+'login-mobile.png'})
  assert.ok(await merchant.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await m('.lang').click()
  await merchant.getByPlaceholder('Merchant email').waitFor()
  await merchant.getByRole('button',{name:'Show password'}).click()
  assert.equal(await m('#pub-password').getAttribute('type'),'text')
  await merchant.getByRole('button',{name:'Hide password'}).click()
  assert.equal(await m('#pub-password').getAttribute('type'),'password')
  await m('.lang').click()
  await merchant.setViewportSize({width:1360,height:920})
  await m('#pub-email').fill(email)
  if (!liveAuth) {
    await m('#pub-password').fill('wrong')
    await submit.click()
    await m('.pub-bar [role=alert]').waitFor()
    assert.equal(await m('.pub-live').count(),0)
  }
  await m('#pub-password').fill(password).catch(()=>{throw Error('Could not fill the merchant password')})
  await submit.click()
  await m('.pub-live').waitFor({timeout:16000})
  await aiAccess(merchant,true)
  await aiAccess(guest,false)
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
  await submit.click()
  await m('#pub-email').waitFor()
  await aiAccess(merchant,false)
  assert.equal((await merchant.request.delete(api+'/dishes/a')).status(),401)
  for(const page of [guest,merchant]) assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert.deepEqual(errors,[])
  console.log('PASS',liveAuth?'Supabase Auth':'mock Auth','login, AI access, HTTPS publish, mobile photo, price, refresh, unpublish, logout')
} finally {
  await browser?.close()
  tls?.close()
  app?.close()
  await rm(dir,{recursive:true,force:true})
}
