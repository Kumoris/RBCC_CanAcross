// Default run is an isolated UI test. --live explicitly submits only three project dish photos.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {base, launch, noOverflow, shot, stable} from './screen.mjs'
const live = process.argv.includes('--live')
const browser = await launch()
try {
  const p = await browser.newPage({viewport:{width:1440,height:1024}})
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror',e=>errors.push(e.message))
  let calls = 0
  const endpoint = '**/api/dish-analysis'
  const loc = s=>p.locator(s)
  const click = s=>loc(s).click()
  const field = s=>loc(s).inputValue()
  const checkBranding = async () => assert.doesNotMatch(await loc('body').innerText(), /deep\s*seek|深度求索/i)
  const fixture = {
    nameZh:'鲜虾肠粉',nameEn:'Shrimp Rice Rolls',category:'rice',
    ingredients:['虾','肠粉皮','葱花'],method:'蒸制',potentialAllergens:['crustacean'],
    followUp:{field:'cookingOil',questionZh:'制作这份鲜虾肠粉时，蒸盘上刷的是什么油？',questionEn:'Which oil do you use to grease the tray for these shrimp rice rolls?'},
  }
  if (!live) {
    await p.route(endpoint,async route=>{
      ++calls
      const {image,lang} = route.request().postDataJSON()
      assert.ok(image.startsWith('data:image/jpeg;base64,/9j/'))
      assert.equal(lang,'zh')
      if (calls === 1) return route.fulfill({status:503,json:{error:'noKey'}})
      if (calls === 3) await new Promise(done=>setTimeout(done,400))
      await route.fulfill({json:fixture})
    })
  } else {
    p.on('request',req=>{ if (req.url().endsWith('/api/dish-analysis')) ++calls })
  }
  const upload = async name => {
    await loc('.capture input[type=file]').setInputFiles(fileURLToPath(new URL('../public/images/'+name+'.webp',import.meta.url)))
    await loc('.cap-preview img').waitFor()
  }
  const analyze = async () => {
    await click('.ai-analyze')
    await loc('#ai-reply,.ai-input [role=alert]').first().waitFor({timeout:34000})
  }
  await p.goto(base)
  await stable(p)
  await checkBranding()
  await click('main>.quick .q-dish')
  assert.equal(await loc('.ai-analyze').innerText(),'AI 智能分析')
  await checkBranding()
  assert.ok(await loc('.ai-analyze').isDisabled())
  await upload('rolls')
  assert.equal(calls,0)
  if (!live) {
    await analyze()
    assert.match(await loc('.ai-input [role=alert]').innerText(),/AI 服务尚未配置/)
    await checkBranding()
    assert.equal(await field('#de-zh'),'')
    assert.equal(await loc('.cap-preview img').count(),1)
  }
  await analyze()
  if (await loc('.ai-input [role=alert]').count()) throw new Error(await loc('.ai-input [role=alert]').innerText())
  assert.ok(await field('#de-zh'))
  assert.ok(await field('#de-en'))
  assert.equal(await field('#de-price'),'')
  assert.equal(await field('#fact-cookingOil'),'')
  assert.equal(await field('#fact-crossContact'),'')
  assert.equal(await loc('.de-fact .confirmed').count(),0)
  const question = await loc('.ai-question label').innerText()
  await checkBranding()
  const target = (await loc('.ai-kicker').innerText()).split(' · ').at(-1)
  console.log(live?'LIVE':'SIMULATED',await field('#de-zh'),question)
  const answers = {烹调用油:'我们使用花生油刷盘。',酱料:'用生抽和芝麻油。',汤底:'没有汤底。',厨房交叉接触:'与其他菜品共用蒸盘。'}
  const answer = answers[target]
  assert.ok(answer)
  await loc('#ai-reply').fill(answer)
  await loc('main[data-storage=ready]').waitFor()
  await p.reload()
  assert.equal(await field('#ai-reply'),answer)
  await click('.lang')
  await checkBranding()
  assert.notEqual(question,await loc('.ai-question label').innerText())
  assert.equal(await field('#ai-reply'),answer)
  await click('.lang')
  for (const width of [320,390,1024,1440]) {
    await p.setViewportSize({width,height:1000})
    await noOverflow(p,'dish analysis '+width)
  }
  await shot(p,live?'dish-real-ai':'dish-ai-ui-test',true)
  const row = loc('.de-fact').filter({has:p.getByText(target,{exact:true})})
  await click('.ai-actions .primary')
  assert.equal(await row.locator('input').inputValue(),answer)
  await row.locator('.unknown').waitFor()
  await row.locator('.de-check').click()
  await row.locator('.confirmed').waitFor()
  await loc('#de-price').fill('19')
  await loc('#de-zh').fill('现场核对 · 测试菜品')
  await loc('#de-en').fill('Verified dish test')
  await click('.de-save .primary')
  await loc('.dish-grid').waitFor()
  await loc('main[data-storage=ready]').waitFor()
  await p.reload()
  await p.getByText('现场核对 · 测试菜品',{exact:true}).click()
  assert.equal(await row.locator('input').inputValue(),answer)
  await row.locator('.confirmed').waitFor()
  assert.equal(await field('#de-price'),'19')
  assert.equal(calls,live ? 1 : 2)
  console.log('PASS upload, analysis, bilingual question, resume, local reply, confirm, save and reopen')
  if (live) {
    for (const name of ['fish','pork-buns']) {
      await click('.brand')
      await click('main>.quick .q-dish')
      await upload(name)
      await analyze()
      if (await loc('.ai-input [role=alert]').count()) throw new Error(await loc('.ai-input [role=alert]').innerText())
      console.log('LIVE', name,await field('#de-zh'),await loc('.ai-question label').innerText())
    }
    assert.equal(calls,3)
  } else {
    await click('.brand')
    await click('main>.quick .q-dish')
    await upload('rolls')
    await click('.ai-analyze')
    await loc('.ai-analyze[aria-busy=true]').waitFor()
    await click('.cap-clear')
    await p.waitForTimeout(550)
    assert.equal(await field('#de-zh'),'')
    assert.equal(await loc('#ai-reply').count(),0)
    await click('.cap-example button')
    await loc('.de-voice').waitFor()
    assert.equal(await loc('.ai-analyze').count(),0)
    console.log('PASS stale response discarded and presets isolated')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
