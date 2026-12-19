// Browser acceptance for both editors. Mock provider responses, real Vite and temporary profile API.
// Run with Playwright available to Node. CHROME_CHANNEL=chrome selects the installed Chrome.
import { createServer } from 'vite'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')
const tmp = mkdtempSync(join(tmpdir(), 'canacross-editor-'))
const output = process.env.SCREENSHOT_DIR || 'preview.local/ai-validation'
mkdirSync(output, { recursive: true })
process.env.PROFILE_FILE = join(tmp, 'demo.json')
process.env.AI_ENABLED = 'false'
delete process.env.PROFILE_API_URL
process.env.VITE_CATALOG = 'mock'

const row = (type, canonicalId, originalText, textZh, textEn, requiresClarification = false) =>
  ({ type, canonicalId, originalText, textZh, textEn, requiresClarification })
const draft = (...requirements) => ({
  schemaVersion: '1.0', detectedLanguage: 'mixed', requirements,
  translation: { zh: requirements.map(r => r.textZh).join(''), en: requirements.map(r => r.textEn).join(' ') },
  unresolvedRequirements: [], clarifications: [],
})
const mixedText = "I'm allergic to peanuts, no pork or lard, sauce on the side."
const fixtures = new Map([
  [mixedText, draft(
    row('allergy', 'peanut', 'allergic to peanuts', '我对花生过敏。', 'I am allergic to peanuts.'),
    row('restriction', 'pork', 'no pork', '我不吃猪肉。', 'No pork.'),
    row('restriction', 'lard', 'lard', '我不吃猪油。', 'No lard please.'),
    row('preference', null, 'sauce on the side', '请将酱料另放。', 'Please put the sauce on the side.'),
  )],
  ['花生', draft(row('allergy', 'peanut', '花生', '我对花生过敏。', 'I am allergic to peanuts.'))],
  ['芝麻', draft(row('allergy', 'sesame', '芝麻', '我对芝麻过敏。', 'I am allergic to sesame.'))],
  ['我不吃海鲜。', draft(row('restriction', 'seafood', '我不吃海鲜。', '我不吃海鲜。', 'I avoid seafood.', true))],
  ['不吃海鲜', draft(row('restriction', 'seafood', '不吃海鲜', '我不吃海鲜。', 'I avoid seafood.', true))],
])

let server, browser
try {
  server = await createServer({
    cacheDir: join(tmp, 'vite-cache'),
    server: { host: '127.0.0.1', port: 5362, hmr: false },
  })
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', event => { if (event.type() === 'error') errors.push(event.text()) })
  const calls = []
  const pending = []
  let delay = false
  await page.route('**/api/v1/dietary/interpret', async route => {
    const request = route.request().postDataJSON()
    assert.deepEqual(Object.keys(request).sort(), ['inputType', 'locale', 'text'])
    calls.push(request)
    if (delay) {
      delay = false
      await new Promise(resolve => pending.push(resolve))
    }
    // Unrecognized fixture input exercises the invalid-response fallback.
    await route.fulfill({ json: fixtures.get(request.text) ?? { error: 'unavailable' } })
  })

  const ai = name => '[data-ai="' + name + '"]'
  const click = selector => page.locator(selector).first().click()
  const other = '[data-custom-input=other]'
  const custom = '[data-custom-input=custom]'
  const answers = () => JSON.parse(readFileSync(process.env.PROFILE_FILE, 'utf8')).answers
  const save = async () => {
    await click('.edit-actions [type=submit]')
    await page.waitForSelector('.sync:has-text("已保存")')
  }
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => [
      document.documentElement, ...document.querySelectorAll('dialog[open],.window-body,.edit-body,.diet-analysis,.da-item,.da-edit,.da-follow'),
    ].some(x => x.scrollWidth > x.clientWidth + 1))
    assert.equal(overflow, false, name + ' layout overflow')
    await page.screenshot({ path: join(output, 'editor-' + name + '.png'), animations: 'disabled' })
  }
  const analyze = async () => {
    await click(ai('analyze'))
    await page.waitForSelector(ai('confirm'))
  }
  const confirm = async () => {
    if (await page.locator(ai('allergy')).count()) {
      assert(await page.locator(ai('confirm')).isDisabled())
      await page.locator(ai('allergy')).check()
    }
    await click(ai('confirm'))
    await page.waitForSelector(ai('confirm'), { state: 'detached' })
    await page.waitForSelector(ai('edit'))
  }
  const addNote = async (id, note) => {
    const section = page.locator('section[aria-labelledby="onb-' + id + '"]')
    await section.locator('.onb-more').click()
    await section.locator('.onb-other').click()
    await section.locator('.onb-new-rule input').fill(note)
    await section.locator('.onb-new-rule button').click()
  }
  const waitForDelayed = async () => {
    delay = true
    const requested = page.waitForRequest('**/api/v1/dietary/interpret')
    await click(ai('analyze'))
    await requested
    await page.waitForSelector(ai('cancel'))
    assert.equal(await page.locator(ai('analyze')).count(), 0)
    assert.equal(pending.length, 1)
  }

  await page.goto(server.resolvedUrls.local[0] + 'me')
  await click('.me-diet .me-link')
  await addNote('diet', mixedText)
  await page.locator(ai('analyze')).scrollIntoViewIfNeeded()
  assert.equal(calls.length, 0)
  await shot('onboarding-en')
  await analyze()
  assert.equal(await page.locator(ai('answer')).count(), 0)
  assert.equal(await page.locator(ai('remove')).count(), 4)
  assert(await page.locator('.onb-submit').isDisabled())
  await shot('review-en')
  await click('[data-type=restriction] ' + ai('edit-item'))
  await page.locator(ai('zh')).scrollIntoViewIfNeeded()
  await shot('edit-en')
  await page.locator(ai('category')).selectOption('preference')
  await page.locator(ai('zh')).fill('请尽量不要使用猪肉。')
  assert.equal(await page.locator(ai('target')).inputValue(), 'pork')
  await click('[data-type=restriction] ' + ai('remove'))
  await confirm()
  await addNote('allergy', '花生')
  await analyze()
  await confirm()
  assert.equal(existsSync(process.env.PROFILE_FILE), false)
  await click('.onb-submit')
  await page.waitForSelector('.sync:has-text("Saved")')
  assert.match(await page.locator('.me-diet').innerText(), /Peanuts[\s\S]*I would prefer/)
  await shot('me-en')
  assert.equal(answers().dietaryInterpretation.requirements.length, 3)
  assert(!answers().dietaryInterpretation.translation.en.includes('lard'))
  assert(answers().dietaryInterpretation.translation.zh.includes('请尽量不要使用猪肉'))
  assert.equal(answers().allergyInterpretation.originalText, '花生')
  await page.reload()
  const settings = page.locator('.me-settings > button')
  await settings.press('Enter')
  await page.waitForSelector('.language-toggle button[aria-pressed=true]:focus')
  await click('.language-toggle button:last-child')
  await page.keyboard.press('Escape')
  assert.equal(await settings.getAttribute('aria-expanded'), 'false')
  assert(await settings.evaluate(button => document.activeElement === button))
  await page.waitForSelector('.sync:has-text("已保存")')
  assert.match(await page.locator('.me-diet').innerText(), /花生过敏[\s\S]*请尽量/)
  await click('.me-row:has([data-section=diet])')
  await click(ai('edit'))
  await shot('saved-zh')
  assert.equal(calls.length, 2)
  await page.fill(other, '字'.repeat(1001))
  assert(await page.locator(ai('analyze')).isDisabled())
  await page.fill(other, '请把酱料单独放。')
  await click(ai('analyze'))
  await page.waitForSelector('.diet-analysis [role=alert]')
  await page.locator('.diet-analysis [role=alert]').scrollIntoViewIfNeeded()
  await shot('failure-zh')
  assert(await page.locator('.edit-actions [type=submit]').isEnabled())
  await save()
  assert.equal(answers().other, '请把酱料单独放。')
  assert.equal(answers().dietaryInterpretation, undefined)
  assert.equal(answers().allergyInterpretation.originalText, '花生')
  await click('.me-row:has([data-section=diet])')
  await page.fill(other, mixedText)
  await waitForDelayed()
  await shot('loading-zh')
  await page.fill(other, '我不吃海鲜。')
  await analyze()
  pending.shift()()
  await click(ai('confirm'))
  await page.waitForSelector('.da-review [role=alert]')
  await click('[data-choice=unsure]')
  await click(ai('resolve'))
  await confirm()
  await save()
  assert.equal(answers().dietaryInterpretation.requirements[0].canonicalId, null)
  assert.equal(answers().dietaryInterpretation.requirements[0].requiresClarification, true)
  await click('.me-row:has([data-section=diet])')
  await page.fill(other, '不吃海鲜')
  await analyze()
  await click('[data-choice=fish]')
  await click('[data-choice=crustacean]')
  await page.locator(ai('resolve')).scrollIntoViewIfNeeded()
  await shot('follow-up-zh')
  await click(ai('resolve'))
  await confirm()
  await save()
  assert.deepEqual(answers().dietaryInterpretation.requirements.map(x => x.canonicalId), ['fish', 'crustacean'])
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('.me-row:has([data-section=allergy])')
  await click(ai('edit'))
  await shot('allergy-desktop-zh')
  await click(ai('manual'))
  await page.fill(custom, '芝麻')
  await waitForDelayed()
  await click(ai('cancel'))
  pending.shift()()
  await analyze()
  await confirm()
  await save()
  assert.equal(answers().allergyInterpretation.requirements[0].canonicalId, 'sesame')
  assert.equal(calls.at(-1).locale, 'zh-CN')
  assert.equal(calls.at(-1).inputType, 'allergens')
  await click('.me-row:has([data-section=allergy])')
  await page.fill(custom, '花生')
  await waitForDelayed()
  await page.keyboard.press('Escape')
  await page.waitForSelector('.profile-modal', { state: 'detached' })
  pending.shift()()
  await click('.me-row:has([data-section=allergy])')
  assert.equal(await page.locator(custom).inputValue(), '芝麻')
  await page.fill(custom, '')
  await save()
  assert.equal(answers().allergyInterpretation, undefined)
  assert.equal(answers().dietaryInterpretation.requirements.length, 2)

  // Resetting a demo must leave the personal profile and its confirmed notes intact.
  const personal = answers()
  const picker = page.locator('.me-person select')
  await picker.selectOption('linh')
  const reset = async () => {
    await settings.click()
    await click('.settings-popover .reset-row')
    await page.waitForSelector('#reset-description')
  }
  await reset()
  await click('.edit-actions button:first-child')
  assert(await settings.evaluate(button => document.activeElement === button))
  assert.match(await page.locator('.me-diet').innerText(), /Bánh cuốn/)
  await reset()
  await click('.edit-actions [type=submit]')
  await page.reload()
  await page.waitForSelector('.me-tags em')
  assert.equal(await page.locator('.me-tags em').count(), 4)
  await picker.selectOption('mine')
  assert.deepEqual(answers(), personal)
  await reset()
  await save()
  assert.equal(answers().dietaryInterpretation, undefined)
  assert.equal(JSON.parse(readFileSync(process.env.PROFILE_FILE, 'utf8')).basicInfo.language, 'zh-CN')
  assert.deepEqual(errors, [])
  console.log('PASS editor browser tests • mocked analysis •', browser.version(), '• screenshots in', output)
} finally {
  await browser?.close()
  await server?.close()
  rmSync(tmp, { recursive: true, force: true })
}
