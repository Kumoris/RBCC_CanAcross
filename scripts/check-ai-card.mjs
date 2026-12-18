// Run from the repository root with Playwright installed, optionally setting
// CHROME_CHANNEL=chrome. Only synthetic, already confirmed entries are used.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { createProfileServer } from '../backend/server.cjs'
import { confirmDraft, standardPair } from '../src/ai/contract.js'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../src/profile/document.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const folder = 'preview.local/ai-validation'
const temp = mkdtempSync(join(tmpdir(), 'rbcc-ai-card-'))
const file = join(temp, 'profile.json')
process.env.PROFILE_FILE = file
mkdirSync(folder, { recursive: true })
const errors = []
const api = createProfileServer(file, undefined, { env: { AI_ENABLED: 'false' } })
let vite, browser

const request = {
  type: 'preference', canonicalId: null, requiresClarification: false,
  originalText: 'Sauce on the side, please.',
  textZh: '请将酱汁单独盛放，不要直接浇在菜上。谢谢！',
  textEn: 'Please serve the sauce on the side instead of pouring it over the dish. Thank you!',
}
const condition = {
  type: 'conditional', canonicalId: null, requiresClarification: true,
  originalText: '我可以吃熟蒜，但不能吃生蒜。',
  textZh: '我可以吃熟蒜，但请不要加生蒜。', textEn: 'Cooked garlic is fine, but please leave out raw garlic.',
}
function profile(language, preference = request) {
  const requirements = [
    ...[['allergy', 'peanut', 'I am allergic to peanuts.'], ['restriction', 'pork', '我不吃猪肉。']]
      .map(([type, canonicalId, originalText]) => ({
        type, canonicalId, originalText, requiresClarification: false, ...standardPair(type, canonicalId),
      })),
    condition, preference,
  ]
  const other = requirements.map(r => r.originalText).join(' ')
  const dietaryInterpretation = confirmDraft({ detectedLanguage: 'mixed', requirements }, other, 'dietary_requirements')
  return buildProfile({ ...fallbackInfo, language, name: 'Alex' },
    normalizeAnswers({ completed: ['diet'], other, dietaryInterpretation }))
}

async function checkViewport(page, area) {
  const widths = await area.evaluate(el => [document.documentElement, el, ...el.querySelectorAll('.dc-pair, .dc-actions')]
    .filter(node => node.scrollWidth > node.clientWidth + 1)
    .map(node => [node.className, node.scrollWidth, node.clientWidth]))
  assert.deepEqual(widths, [], 'Unexpected horizontal overflow: ' + JSON.stringify(widths))
  assert.equal(await page.locator('body').isVisible(), true)
}

async function verifyCard(page, id, scope, zh) {
  const nested = scope === 'venue' || scope === 'dish'
  const root = page.locator(nested ? '.dc-viewer-context[open]' : '.dc-page')
  const shot = suffix => page.screenshot({ path: join(folder, 'card-' + id + suffix + '.png'), animations: 'disabled' })
  await root.locator('.dc-requests').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await checkViewport(page, root)
  const contents = el => el.evaluate(node => Array.from(node.querySelectorAll('.dc-section'), section =>
    Array.from(section.querySelectorAll('.dc-pair > span'), span => span.textContent).join('\n')).join('\n\n'))
  const text = await contents(root)
  for (const expected of ['我对花生过敏。\nI am allergic to peanuts.', '我不食用猪肉。', condition.textZh,
    condition.textEn, '其他要求\nAdditional Requests', request.textZh, request.textEn]) assert(text.includes(expected), expected)
  assert.equal(text.split(request.textZh).length, 2)
  assert.doesNotMatch(text, /untranslated|未翻译|Alex|DeepSeek|canonicalId|CUSTOM_UNRESOLVED|NEEDS_CONFIRMATION/i)
  if (nested) assert.match(text, /点都德北京路贰店\nDian Dou De/)
  if (scope === 'stress') assert.match(text, /EndOfRequest/)
  if (scope === 'venue') assert.match(text, /哪些菜可以按照上述要求准备/)
  if (scope === 'dish') {
    assert.match(text, /潮州粉果[\s\S]*饮食冲突[\s\S]*花生[\s\S]*共用油锅/)
    assert.doesNotMatch(text, /海天|实拍|蚝油|Jain|Brewed soy sauce/)
  }
  if (scope !== 'stress') await shot('')
  await root.locator('.dc-primary').click()
  const staff = page.locator('.dc-viewer-staff[open]')
  await staff.waitFor()
  await checkViewport(page, staff)
  assert.equal(await contents(staff), text)
  if (scope !== 'stress') await shot('-staff')
  await staff.evaluate(el => { el.scrollTop = el.scrollHeight })
  if (scope !== 'stress') await shot('-staff-end')
  await page.keyboard.press('Escape')
  await staff.waitFor({ state: 'detached' })
  await root.getByRole('button', { name: zh ? '复制文字' : 'Copy Text' }).click()
  await root.getByText(zh ? '已复制' : 'Copied', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text)

  const download = page.waitForEvent('download')
  await root.getByRole('button', { name: zh ? '保存图片' : 'Save as Image' }).click()
  const path = join(scope === 'stress' ? temp : folder, 'card-' + id + '-export.png')
  await (await download).saveAs(path)
  const bytes = readFileSync(path)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  await root.locator('.dc-preview').click()
  const preview = page.locator('.dc-viewer-image[open]')
  const size = await preview.locator('img').evaluate(async image => {
    await image.decode()
    const data = await (await fetch(image.src)).arrayBuffer()
    return [image.naturalWidth, image.naturalHeight, data.byteLength]
  })
  assert.deepEqual(size, [bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes.length])
  assert(size[0] >= (scope === 'stress' ? 400 : 1080) && size[1] > size[0] && size[1] <= 16384)
  await checkViewport(page, preview)
  if (scope !== 'stress') await shot('-preview')
  await preview.locator('.dc-dismiss button').click()
  await preview.waitFor({ state: 'detached' })
  if (nested) {
    await root.locator('.dc-dismiss button').click()
    await root.waitFor({ state: 'detached' })
  }
  console.log(id, 'verified staff view, clipboard, PNG and preview', size)
}

try {
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  process.env.PROFILE_API_URL = 'http://127.0.0.1:' + api.address().port
  vite = await createServer({ envDir: false, cacheDir: join(temp, 'vite-cache'),
    server: { host: '127.0.0.1', port: 5282, hmr: false } })
  await vite.listen()
  const base = vite.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
  for (const [width, height, zh] of [[390, 844, true], [1440, 900, false], [390, 844, false], [1440, 900, true]]) {
    const locale = zh ? 'zh-CN' : 'en'
    const label = width + '-' + locale
    const data = profile(locale)
    writeFileSync(file, JSON.stringify(data))
    const page = await browser.newPage({ viewport: { width, height }, locale,
      permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true })
    page.setDefaultTimeout(10000)
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', event => { if (event.type() === 'error') errors.push(event.text()) })
    await page.route('**/*', route => {
      const url = route.request().url()
      if (url.endsWith('/api/v1/dietary/interpret')) {
        errors.push('Unexpected AI request')
        return route.abort()
      }
      if (url.startsWith(base)) return route.continue()
      return route.fulfill({ status: 204 })
    })
    await page.goto(base + 'dietary-card')
    await verifyCard(page, label + '-general', 'general', zh)
    await page.goto(base + 'restaurants/GZ_00143')
    await page.locator('.rd-actions .dc-launch').click()
    await verifyCard(page, label + '-venue', 'venue', zh)
    await page.locator('.rd-groups button[data-match=EXCLUDED]').click()
    await page.locator('[data-item=GZ_DISH_0340]').click()
    await page.locator('.rd-sheet .dc-launch').click()
    await verifyCard(page, label + '-dish', 'dish', zh)
    await page.keyboard.press('Escape')
    await page.locator('.rd-sheet').waitFor({ state: 'detached' })
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), data)
    if (width === 390 && zh) {
      const long = { ...request, edited: true, textZh: request.textZh + '请分装。\n'.repeat(170) + '谢谢。',
        textEn: request.textEn + ' ' + 'SauceSeparately'.repeat(80) + 'EndOfRequest' }
      writeFileSync(file, JSON.stringify(profile(locale, long)))
      await page.goto(base + 'dietary-card')
      await verifyCard(page, label + '-stress', 'stress', zh)
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await vite?.close()
  api.close()
  rmSync(temp, { recursive: true, force: true })
}
