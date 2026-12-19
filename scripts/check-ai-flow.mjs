// Run from repo root with Playwright installed. One synthetic response is
// replayed via the real API adapter. The test never contacts a model service.
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createProfileServer } from '../backend/server.cjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const out = 'preview.local/ai-validation'
mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'canacross-flow-'))
const file = join(temp, 'profile.json')
const note = "I'm allergic to peanuts. I don't eat pork or lard, and I'd prefer the sauce on the side."
const requirements = [
  ['allergy', 'peanut', "I'm allergic to peanuts.", '我对花生过敏。', 'I am allergic to peanuts.'],
  ['restriction', 'pork', "I don't eat pork or lard", '我不吃猪肉和猪油。', 'I do not eat pork or lard.'],
  ['restriction', 'lard', "I don't eat pork or lard", '我不吃猪油。', 'I do not eat lard.'],
  ['preference', null, "I'd prefer the sauce on the side.", '请把酱汁单独放。', 'I would prefer the sauce on the side.'],
].map(([type, canonicalId, originalText, textZh, textEn]) => ({ type, canonicalId, originalText, textZh, textEn, requiresClarification: false }))
const fixture = {
  schemaVersion: '1.0', detectedLanguage: 'en', requirements,
  translation: { en: note, zh: '我对花生过敏。我不吃猪肉和猪油。请把酱汁单独放。' },
  unresolvedRequirements: [], clarifications: [],
}
let calls = 0
const api = createProfileServer(file, undefined, {
  env: { AI_ENABLED: 'true', AI_API_KEY: 'test-only', AI_BASE_URL: 'https://fixture.invalid' },
  fetch: async (_url, init) => {
    calls++
    const { messages } = JSON.parse(init.body)
    assert.deepEqual(JSON.parse(messages[1].content), { text: note, inputType: 'dietary_requirements', locale: 'en' })
    return Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(fixture) } }] })
  },
})
const errors = []
let browser, vite, page
try {
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  process.env.PROFILE_API_URL = 'http://127.0.0.1:' + api.address().port
  vite = await createServer({ envDir: false, cacheDir: join(temp, 'cache'), server: { host: '127.0.0.1', port: 5353, hmr: false } })
  await vite.listen()
  const base = vite.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
  page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(8500)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  await page.route('**/*', route => route.request().url().startsWith(base)
    ? route.continue() : route.fulfill({ status: 204 }))
  const click = q => page.locator(q).first().click()
  const visible = q => page.locator(q).first().waitFor()
  const saved = () => JSON.parse(readFileSync(file, 'utf8')).answers
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + name)
    await page.screenshot({ path: join(out, 'flow-' + name + '.png'), animations: 'disabled' })
  }
  await page.goto(base + 'me')
  await click('.me-diet .me-link')
  await click('[aria-labelledby="onb-diet"] .onb-more')
  await click('.onb-rules .onb-other')
  await page.fill('.onb-rules .onb-new-rule input', note)
  await click('.onb-rules .onb-new-rule button')
  await click('[data-ai=analyze]')
  await visible('[data-ai=allergy]')
  assert.equal(existsSync(file), false)
  assert.equal(await page.locator('[data-ai=remove]').count(), 4)
  await page.locator('[data-ai=allergy]').check()
  await click('[data-ai=confirm]')
  await click('.onb-submit')
  await visible('.sync:has-text("Saved")')
  const doc = saved()
  assert.equal(doc.other, note)
  assert(doc.dietaryInterpretation.confirmed)
  assert.equal(doc.dietaryInterpretation.requirements[1].textZh, '我不吃猪肉。')
  await page.reload()
  await click('.me-diet .me-link')
  await visible('dialog.user-onboarding[open] [data-ai=edit]')
  await click('.onb-submit')
  await visible('.sync:has-text("Saved")')
  assert.deepEqual(saved().dietaryInterpretation, doc.dietaryInterpretation)
  await click('nav a[href="/"]')
  await visible('.fit-results')
  await click('.nearby-feed .fit-tabs button:has-text("Needs confirmation")')
  const first = page.locator('.nearby-feed a[data-venue^=GZ_][data-status=NEEDS_CONFIRMATION]').first()
  await first.waitFor()
  await first.evaluate(e => e.scrollIntoView({ block: 'center' }))
  await shot('list-en')
  const id = await first.getAttribute('data-venue')
  const response = page.waitForResponse(r => r.url().endsWith('/catalog/venues/' + id))
  await first.click()
  const detail = await (await response).json()
  assert.equal(detail.venue.status, 'NEEDS_CONFIRMATION')
  assert(detail.criteria.allergens.includes('peanuts'))
  assert(detail.criteria.excludedTags.includes('pork') && detail.criteria.excludedTags.includes('lard'))
  assert(detail.dishes.every(d => d.status !== 'MATCHED'))
  assert(detail.dishes.some(d => d.pendingChecks.some(r => r.ruleId === 'CROSS_CONTACT_CHECK')))
  await visible('.rd-summary[data-match=NEEDS_CONFIRMATION]')
  await shot('venue-en')
  await click('.rd-language')
  await visible('.rd-language[aria-label="Switch to English"]')
  await visible('.rd-summary[data-match=NEEDS_CONFIRMATION]')
  await shot('venue-zh')
  await click('.rd-groups button[data-match=NEEDS_CONFIRMATION]')
  await click('button[data-item][data-match=NEEDS_CONFIRMATION]')
  await visible('.rd-sheet')
  await shot('dish-zh')
  await click('.rd-sheet .dc-launch')
  await visible('.dc-viewer-context .dc-requests')
  const card = await page.locator('.dc-viewer-context').innerText()
  assert.match(card, /我对花生过敏/)
  assert.match(card, /sauce on the side/)
  assert.doesNotMatch(card, /untranslated|未翻译/i)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await click('nav a[href="/dietary-card"]')
  await visible('.dc-requests')
  const picker = page.locator('.persona select')
  await picker.selectOption({ index: 1 })
  await page.locator('.dc-requests').waitFor({ state: 'detached' })
  assert(!(await page.locator('body').innerText()).includes('sauce on the side'))
  await picker.selectOption('mine')
  await visible('.dc-requests')
  await click('nav a[href="/me"]')
  await click('.me-row:has([data-section=diet])')
  await page.fill('[data-custom-input=other]', '')
  await click('dialog.profile-modal[open] .edit-actions [type=submit]')
  await visible('.sync:has-text("已保存")')
  assert(!saved().dietaryInterpretation)
  await page.goto(base + 'restaurants/' + id)
  await visible('.rd-summary[data-match=MATCHED]')
  assert.equal(calls, 1)
  assert.deepEqual(errors, [])
  console.log({ id, confirmed: doc.dietaryInterpretation.requirements.length, dishes: detail.dishes.length,
    mockCalls: calls, errors, statusAfterDeletion: 'MATCHED' })
} catch (error) {
  if (page) console.error((await page.locator('body').innerText()).slice(0, 500), errors.slice(0, 3))
  throw error
} finally {
  await browser?.close()
  await vite?.close()
  api.close()
  rmSync(temp, { recursive: true, force: true })
}
