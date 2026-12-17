// Optional integration test. Start at the repository root with Playwright
// installed. Vite serves the real StrictMode app with two test-only spies.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../src/profile/document.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const temp = mkdtempSync(join(tmpdir(), 'rbcc-eligibility-'))
const file = join(temp, 'profile.json')
process.env.PROFILE_FILE = file
delete process.env.PROFILE_API_URL
const shots = process.env.SCREENSHOT_DIR
if (shots) mkdirSync(shots, { recursive: true })
const spy = {
  name: 'eligibility-spies',
  enforce: 'pre',
  transform(code, id) {
    // Only the explicit ranking case below supplies this test double.
    if (id.endsWith('/src/Results.tsx')) {
      return code.replace('<Discover ', '<Discover rank={window.fixtureRank} ')
    }
    const name = id.endsWith('/src/matching/matchingEngine.ts') ? 'matchRestaurants'
      : id.endsWith('/src/eligibility/check.ts') ? 'checkEligibility' : null
    if (!name) return
    const start = 'export function ' + name + '('
    assert(code.includes(start))
    return code.replace(start, 'function actual(') + `
      export function ${name}(...args) {
        window.calls.${name}++
        return actual(...args)
      }`
  },
}
const log = []
const errors = []
let server, browser
try {
  server = await createServer({ plugins: [spy], cacheDir: join(temp, 'vite-cache'),
    server: { host: '127.0.0.1', port: 5273, hmr: false } })
  await server.listen()
  const base = server.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => { window.calls = { checkEligibility: 0, matchRestaurants: 0 } })
  const find = selector => page.locator(selector)
  const click = selector => find(selector).first().click()
  const btn = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click()
  const wait = async () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const until = selector => find(selector).first().waitFor()
  const profile = () => JSON.parse(readFileSync(file, 'utf8'))
  const save = (answers, country = '', language = 'en') =>
    writeFileSync(file, JSON.stringify(buildProfile({ ...fallbackInfo, country, language }, normalizeAnswers(answers))))
  const go = async (path, selector) => {
    await page.goto(base + path)
    await until(selector)
  }
  const measure = async (label, expected, action) => {
    await page.evaluate(() => { window.calls = { checkEligibility: 0, matchRestaurants: 0 } })
    await action()
    await wait()
    const calls = await page.evaluate(() => window.calls)
    const row = { label, ...calls }
    console.log(label, calls.checkEligibility, calls.matchRestaurants)
    log.push(row)
    assert.deepEqual(calls, { checkEligibility: expected, matchRestaurants: expected }, label)
  }
  const snap = async (name, top = true) => {
    if (top) await page.evaluate(() => window.scrollTo(0, 0))
    await page.mouse.move(0, 0)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter(i => i.getBoundingClientRect().top <= innerHeight).map(i => i.decode()))
    })
    await wait()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    assert(await find('.tea-copy .profile > span').evaluateAll(tags => tags.every(tag =>
      tag.scrollWidth <= tag.clientWidth + 1 && tag.scrollHeight <= tag.clientHeight + 1)), name + ' profile labels')
    if (shots) await page.screenshot({ path: join(shots, name + '.png') })
  }
  const cuisine = async (...names) => {
    await click('.filters')
    for (const name of names) await btn(name)
    await click('dialog[open] [type=submit]')
  }
  const list = () => find('.card').evaluateAll(els => els.map(el => [el.dataset.venue, el.dataset.dish, el.dataset.status]))
  const status = async expected => assert.equal(await find('.rd-summary').getAttribute('data-match'), expected)
  const halal = { avoid: ['餐厅须有清真认证'] }
  const peanut = { ...halal, allergy: ['花生'] }

  save(halal, 'MY')
  await measure('Discover first load', 1, () => go('', '.discover-page article'))
  await measure('Discover refresh', 1, async () => { await page.reload(); await until('.discover-page article') })
  const saved = profile()
  await measure('Taste tab and Malaysian filter', 0, async () => {
    await btn('Taste of Home')
    await cuisine('Malaysian')
    assert.match(await find('.restaurant').innerText(), /2 matching dishes/)
  })
  await measure('Discover filter and disclosure', 0, async () => {
    await btn('Discover Guangzhou')
    assert(await find('[data-dish=saffron-greens]').count())
    assert.equal(await find('.filters strong').count(), 0)
    await cuisine('Indian')
    assert.equal((await list()).length, 2)
    assert((await list()).every(([id]) => id === 'saffron'))
    await click('article summary')
  })
  await measure('Taste filter retained and open detail', 0, async () => {
    await btn('Taste of Home')
    assert.match(await find('.scope').innerText(), /Malaysian/)
    assert(!await find('[data-venue=saffron]').count())
    await click('a.restaurant')
    await until('.rd-page')
    await status('MATCHED')
  })
  assert.deepEqual(profile(), saved)
  await measure('Settings add peanut allergy', 0, async () => {
    await click('.rd-summary a')
    await btn(/^Food allergies/)
    await btn('Peanuts')
    await btn('Save changes')
    await until('.sync:has-text("Saved")')
    assert.deepEqual(profile().answers.allergy, ['花生'])
  })
  await measure('Changed restriction on return', 1, async () => {
    await click('.restaurant-return')
    await until('.rd-page')
    assert.deepEqual(await find('.rd-groups span').allTextContents(), ['1', '0', '1'])
  })
  await measure('Menu, restaurant and dish cards', 0, async () => {
    await btn('Show Dietary Card')
    await until('.dc-viewer-context')
    assert.match(await find('.dc-viewer-context').innerText(), /Palm & Spice/)
    await page.goBack()
    await click('.rd-groups button:last-child')
    await click('[data-item=chicken]')
    await btn('Ask About This Dish')
    await until('.dc-conflicts')
    assert.match(await find('.dc-viewer-context').innerText(), /豉油鸡[\s\S]*Soy Sauce Chicken[\s\S]*花生油[\s\S]*peanut oil/)
    await snap('dish-card-en', false)
    await btn('Show to Staff')
    await until('.dc-viewer-staff')
    await page.keyboard.press('Escape')
    await until('.dc-viewer-context .dc-dismiss')
    await btn('Exit')
    await until('.rd-sheet')
    await page.keyboard.press('Escape')
    await find('.rd-sheet').waitFor({ state: 'detached' })
  })
  await measure('Language toggles and back', 0, async () => {
    await click('.rd-language')
    await until('html[lang=zh-CN]')
    await find('.rd-intro').evaluate(el => el.scrollIntoView({ block: 'start' }))
    assert.match(await find('[data-item=chicken]').innerText(), /花生油/)
    await snap('excluded-zh', false)
    await click('.rd-language')
    await until('html[lang=en]')
    await click('.rd-back')
    await until('.restaurant')
    assert.match(await find('.restaurant').innerText(), /1 matching dish/)
    await btn('Discover Guangzhou')
    assert.equal(await find('[data-dish=chicken]').count(), 0)
    assert.equal(await find('[data-dish=saffron-greens]').count(), 1)
  })
  await measure('Taste-only edit and return', 0, async () => {
    await click('nav a[href="/settings"]')
    await btn(/^Taste preferences/)
    await btn('Flavours & textures')
    await btn('Mild')
    await btn('Save changes')
    await until('.sync:has-text("Saved")')
    assert.deepEqual(profile().crossCulturalRecommendation.flavors, ['清淡'])
    await click('nav a[href="/"]')
    await until('.discover-page article')
  })
  await measure('Discover controls keep saved requirements and shuffle only eligible dishes', 0, async () => {
    const before = await list()
    assert.deepEqual(before.map(row => row[1]), ['douhua', 'saffron-greens', 'saffron-sago'])
    await btn(/^To confirm/)
    assert.equal(await find('.discover-order').count(), 0)
    assert((await list()).every(row => row[2] === 'NEEDS_CONFIRMATION'))
    await btn(/^Matches/)
    assert.deepEqual(await list(), before)
    await btn(/My Dietary Needs/)
    assert(await page.getByRole('checkbox', { name: /Peanuts/ }).isDisabled())
    assert(await page.getByRole('checkbox', { name: /Halal-certified/ }).isChecked())
    await snap('saved-needs-en', false)
    await page.getByRole('checkbox', { name: 'No pork or pork derivatives' }).check()
    await page.keyboard.press('Escape')
    await btn('Flavour')
    await page.getByRole('checkbox', { name: 'Ginger' }).check()
    await page.keyboard.press('Escape')
    assert.deepEqual((await list()).map(row => row[1]), ['douhua'])
    await btn('Taste of Home')
    assert.equal((await list()).length, 1)
    await btn('Discover Guangzhou')
    assert.deepEqual((await list()).map(row => row[1]), ['douhua'])
    await btn('Clear filters')
    await btn('Category')
    await page.getByRole('checkbox', { name: 'Snacks' }).check()
    await page.keyboard.press('Escape')
    assert.deepEqual((await list()).map(row => row[1]), ['douhua', 'saffron-sago'])
    await btn('Surprise Me')
    assert.deepEqual((await list()).map(row => row[1]), ['saffron-sago', 'douhua'])
    await btn('Shuffle')
    assert.deepEqual((await list()).map(row => row[1]), ['douhua', 'saffron-sago'])
    await btn('Familiar Flavours')
    await btn('Clear filters')
    assert.deepEqual(await list(), before)
  })
  await measure('Injected ranking, filtered subset and return', 0, async () => {
    const before = await list()
    await btn('Taste of Home')
    const home = await list()
    await page.evaluate(() => {
      window.fixtureRank = async ({ candidates, preferences }) => {
        window.rankingPreferences = preferences
        return { order: [{ restaurantId: 'palm', dishId: 'chicken' }, ...candidates.reverse()] }
      }
    })
    await btn('Discover Guangzhou')
    const reversed = [...before].reverse()
    await until('.cards article:first-child[data-dish="' + reversed[0][1] + '"]')
    assert.deepEqual(await list(), reversed)
    assert.deepEqual(await page.evaluate(() => window.rankingPreferences.flavors), ['清淡'])
    await cuisine('Indian')
    await until('.cards article:first-child[data-dish="' + reversed[0][1] + '"]')
    assert.deepEqual(await list(), reversed.filter(([id]) => id === 'saffron'))
    await btn('Taste of Home')
    assert.deepEqual(await list(), home)
    await page.evaluate(() => { delete window.fixtureRank })
    await btn('Discover Guangzhou')
  })
  await measure('General card, search and back', 0, async () => {
    await click('nav a[href="/dietary-card"]')
    await until('.dc-paper')
    assert.match(await find('.dc-paper').innerText(), /我对花生过敏/)
    await click('nav a[href="/"]')
    await click('header .search')
    await until('.placeholder')
    await page.goBack()
    await until('.tabs')
  })
  const mine = profile()
  for (const id of ['amir', 'maya', 'alex', 'linh', 'mine']) {
    await measure('Switch to ' + id, 1, async () => {
      await find('header select').selectOption(id)
      await until('article[data-dish]')
      assert.equal(await find('.filters strong').count(), 0)
      assert.deepEqual(profile(), mine)
    })
  }
  for (const [path, selector] of [['settings', '.settings-view'], ['search', '.placeholder'], ['dietary-card', '.dc-paper']]) {
    await measure('Direct ' + path, 0, () => go(path, selector))
  }
  for (const [id, expected] of [['palm', 'MATCHED'], ['lotus', 'NEEDS_CONFIRMATION'], ['jade', 'EXCLUDED'], ['mist', 'NEEDS_CONFIRMATION']]) {
    await measure('Direct ' + id, 1, async () => {
      await go('restaurants/' + id, '.rd-page')
      await status(expected)
      if (id === 'jade') assert.equal(await find('.rd-item').count(), 0)
      if (id === 'mist') assert.match(await find('.rd-empty').innerText(), /not yet available/)
    })
  }
  await measure('Missing ID', 1, () => go('restaurants/not-in-catalog', '.rd-missing'))
  save(halal)
  await go('', '.tabs')
  await btn('Taste of Home')
  await cuisine('American', 'British', 'Vietnamese')
  await btn(/^To confirm/)
  const venues = await list()
  assert(venues.length >= 4)
  await measure('Two independent tabs and review groups', 0, async () => {
    await btn('Discover Guangzhou')
    await cuisine('Malaysian')
    await btn('Taste of Home')
    assert.deepEqual(await list(), venues)
  })
  for (const via of ['app', 'browser', 'refresh']) {
    await measure('Restore list via ' + via, via === 'refresh' ? 1 : 0, async () => {
      const link = find('.restaurant').nth(venues.length - 2)
      await link.evaluate(e => e.scrollIntoView({ block: 'center' }))
      const y = await page.evaluate(() => scrollY)
      assert(y > 300)
      await link.focus()
      await page.keyboard.press('Enter')
      await until('.rd-page')
      await status('NEEDS_CONFIRMATION')
      if (via === 'refresh') { await page.reload(); await until('.rd-page'); await status('NEEDS_CONFIRMATION') }
      if (via === 'browser') await page.goBack()
      else await click('.rd-back')
      await until('.restaurant')
      await wait()
      assert.equal(await find('.tabs [aria-pressed=true]').innerText(), 'Taste of Home')
      assert.equal(await find('.filters strong').innerText(), '3')
      assert.match(await find('.status-picker [aria-pressed=true]').innerText(), /To confirm/)
      assert.deepEqual(await list(), venues)
      assert(Math.abs(await page.evaluate(() => scrollY) - y) < 2)
      assert(await link.evaluate(el => document.activeElement === el))
    })
  }
  await find('header select').selectOption('maya')
  assert.equal(await find('.filters strong').count(), 0)
  assert.match(await find('.status-picker [aria-pressed=true]').innerText(), /Matches/)
  for (const answers of [{}, { taste: ['尝鲜'], completed: ['taste'] }, { completed: ['diet'] }]) {
    save(answers)
    await go('', '.tabs')
    const browse = !answers.completed?.includes('diet')
    for (const tab of ['Discover Guangzhou', 'Taste of Home']) {
      await btn(tab)
      await cuisine('Malaysian')
      assert.equal(await find('.status-picker').count(), browse ? 0 : 1)
      if (browse) assert((await list()).every(row => row[2] === 'BROWSE'))
    }
  }
  for (const [width, height] of [[390, 844], [430, 932], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    for (const lang of ['en', 'zh-CN']) {
      save(peanut, 'MY', lang)
      await go('', '.tabs')
      for (const [tab, button] of [['discover', '.tabs button:first-child'], ['taste', '.tabs button:last-child']]) {
        await click(button)
        await until('.card')
        await snap(tab + '-' + width + '-' + lang)
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        await wait()
        assert(await page.evaluate(() =>
          [...document.querySelectorAll('.card')].every(el => el.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top + 1)))
      }
      await click('a.restaurant')
      await until('.rd-page')
      await snap('detail-' + width + '-' + lang)
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await wait()
      assert(await page.evaluate(() =>
        document.querySelector('.rd-actions').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top + 1))
    }
  }
  // Drop only this run's temporary fixture and isolate guide storage.
  rmSync(file)
  await page.evaluate(() => localStorage.clear())
  await measure('Onboarding', 0, () => go('', 'dialog.user-onboarding[open]'))
  await snap('onboarding-en')
  await measure('Complete native questionnaire', 1, async () => {
    await click('[data-section="allergy"]')
    await click('[data-allergy="花生"]')
    await click('[data-next]')
    await click('[data-next]')
    await until('.discover-page article')
    assert.equal(await find('[data-dish=chicken]').count(), 0)
  })
  await measure('Refill, cancel and save the questionnaire from Settings', 0, async () => {
    await click('nav a[href="/settings"]')
    await until('.sync:has-text("Saved")')
    const saved = profile()
    assert.deepEqual(saved.answers.allergy, ['花生'])
    await btn('Edit dining questionnaire')
    await click('[data-section="allergy"]')
    assert.equal(await find('[data-allergy="花生"]').getAttribute('aria-pressed'), 'true')
    await click('[data-allergy="花生"]')
    await page.keyboard.press('Escape')
    assert.deepEqual(profile(), saved)
    await btn('Edit dining questionnaire')
    await click('[data-section="taste"]')
    await click('[data-value="尝鲜"]')
    await click('[data-next]')
    await click('[data-next]')
    await until('.sync:has-text("Saved")')
    assert.deepEqual(profile().answers.allergy, ['花生'])
    assert.equal(profile().crossCulturalRecommendation.explore, true)
  })
  assert.deepEqual(errors, [])
  if (shots) writeFileSync(join(shots, 'calls.json'), JSON.stringify(log, null, 2))
  console.log('PASS', browser.version(), '3 viewport sizes × 2 languages')
} finally {
  await browser?.close()
  await server?.close()
  rmSync(temp, { force: true, recursive: true })
}
