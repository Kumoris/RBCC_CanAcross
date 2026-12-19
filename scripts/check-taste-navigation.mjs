// Run from the project root with Playwright installed. Uses only an isolated
// loopback server, local catalog, temporary profiles and local image assets.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { createProfileServer } from '../backend/server.cjs'
import { buildProfile, fallbackInfo } from '../src/profile/document.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const out = 'preview.local/navigation-check'
mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'canacross-nav-'))
const file = join(temp, 'profile.json')
const api = createProfileServer(file, undefined, { env: { AI_ENABLED: 'false' } })
const errors = []
let browser, vite

async function check(base, width, height, pending = false) {
  const info = { ...fallbackInfo, name: 'Sam', language: pending ? 'zh-CN' : 'en' }
  const answers = { completed: ['diet', 'allergy', 'veg'], veg: '非素食', avoid: pending ? ['餐厅须有清真认证'] : [] }
  writeFileSync(file, JSON.stringify(buildProfile(info, answers)))
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  let snapshots = 0
  page.on('request', request => {
    if (request.url().endsWith('/api/v1/taste-of-home/catalog')) {
      snapshots++
      assert.equal(request.method(), 'GET')
      assert.equal(request.postData(), null)
    }
  })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  await page.route('**/*', route => {
    const url = route.request().url()
    if (url.includes('/api/v1/dietary/interpret')) {
      errors.push('Unexpected AI request')
      return route.abort()
    }
    return url.startsWith(base) ? route.continue() : route.fulfill({ status: 204 })
  })

  const find = selector => page.locator(selector)
  const click = selector => find(selector).click()
  const visible = selector => find(selector).first().waitFor()
  const at = path => page.waitForURL(url => url.pathname === '/' + path)
  const venues = find('a[data-venue]:visible')
  const ids = () => venues.evaluateAll(links => links.map(a => a.dataset.venue))
  const tabs = find('.tabs:visible button')
  const labels = async links => (await links.allInnerTexts()).map(text => text.trim())
  const home = async (index, zh = false) => {
    await at(index ? 'taste-of-home' : 'discover')
    await visible('.tabs:visible button[aria-pressed=true]')
    await visible('.tea-welcome')
    await visible('header a[href="/search"]')
    assert.deepEqual(await labels(tabs), zh ? ['探索广州', '家乡味道'] : ['Discover Guangzhou', 'Taste of Home'])
    assert.equal(await tabs.nth(index).getAttribute('aria-pressed'), 'true')
    assert.deepEqual(await labels(find('nav a')), zh ? ['首页', '扫描', '饮食卡', '我的'] : ['Home', 'Scan', 'Dietary Card', 'Me'])
    assert.deepEqual(await labels(find('nav a[aria-current=page]')), [zh ? '首页' : 'Home'])
  }
  const taste = async (zh = false) => {
    await tabs.nth(1).click()
    await visible('.hometown-feed a[data-venue^="GZ_"]')
    assert((await venues.evaluateAll(links => links.every(a => a.pathname === '/taste-of-home/restaurants/' + a.dataset.venue))))
    assert(!await find('.hometown-feed .demo').count())
    await home(1, zh)
    assert.equal(await find('.fit-results:visible, .nearby-feed:visible').count(), 0)
  }
  const catalog = async (zh = false) => {
    await visible('.fit-results [data-dish]')
    await visible('.nearby-feed a[data-venue^=GZ_]')
    await home(0, zh)
    assert.equal(await find('.nearby-feed h2:visible').first().innerText(), zh ? '附近餐厅' : 'Nearby Venues')
    assert((await ids()).every(id => id.startsWith('GZ_')))
    assert.equal(await find('.hometown-feed:visible').count(), 0)
  }
  const anchored = async () => {
    await page.waitForURL(base + 'discover#nearby')
    await catalog(true)
    await page.waitForFunction(() => {
      const heading = document.querySelector('.nearby-feed h2')?.getBoundingClientRect()
      return heading && heading.top >= 0 && heading.bottom <= innerHeight - 80
    })
  }
  async function shot(name) {
    if (name.startsWith('nearby-')) {
      await find('.nearby-feed:visible').evaluate(el => el.scrollIntoView({ block: 'start' }))
    } else if (!name.startsWith('detail-')) {
      await page.evaluate(() => window.scrollTo(0, 0))
      assert(await tabs.evaluateAll(buttons => buttons.length === 2 && buttons.every(button => {
        const { top, left, bottom, right } = button.getBoundingClientRect()
        return top >= 0 && left >= 0 && right <= innerWidth && bottom <= document.querySelector('nav').getBoundingClientRect().top
      })), 'tabs in view on ' + name)
    }
    await page.evaluate(async () => {
      await document.fonts.ready
      const inView = Array.from(document.images).filter(img => {
        const rect = img.getBoundingClientRect()
        return rect.width > 0 && rect.left < innerWidth && rect.right > 0 && rect.top < innerHeight && rect.bottom > 0
      })
      // A clipped carousel image can be deferred by the browser indefinitely.
      await Promise.race([
        Promise.allSettled(inView.map(img => img.decode())),
        new Promise(resolve => setTimeout(resolve, 1200)),
      ])
    })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + name)
    await page.screenshot({ path: join(out, width + '-' + name + '.png'), animations: 'disabled' })
    console.log(width, name)
  }
  async function cuisines(...names) {
    await click('button.filters:visible')
    const modal = find('.profile-modal[open]')
    for (const name of names) await modal.getByRole('button', { name, exact: true }).click()
    await modal.locator('button[type=submit]').click()
  }
  async function roundTrip(link, via) {
    const before = await ids()
    const href = await link.getAttribute('href')
    await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const y = await page.evaluate(() => scrollY)
    await link.focus()
    await page.keyboard.press('Enter')
    await at(href.slice(1))
    await visible('.rd-page')
    if (via === 'refresh') {
      await page.reload()
      await visible('.rd-page')
    }
    if (via === 'browser') await page.goBack()
    else await click('.rd-back')
    await at('taste-of-home')
    await venues.first().waitFor()
    assert.deepEqual(await ids(), before)
    await page.waitForFunction(y => Math.abs(scrollY - y) < 3, y)
    assert(await link.evaluate(el => document.activeElement === el), 'restore focus via ' + via)
    return y
  }

  try {
    if (pending) {
      await page.goto(base + 'taste-of-home')
      await visible('.hometown-feed a[data-venue^="GZ_"]')
      await home(1, true)
      await cuisines('西餐/快餐', '印度菜', '东南亚菜')
      await page.getByRole('button', { name: /^待核实/ }).click()
      await visible('.hometown-feed a[data-status=NEEDS_CONFIRMATION]')
      assert((await ids()).length >= 4)
      await shot('pending-zh')
      const y = await roundTrip(venues.last(), 'refresh')
      assert(y > 100, 'test a scrolled list')
      assert.match(await find('.status-picker:visible [aria-pressed=true]').innerText(), /待核实/)
      assert.equal(await find('.filters:visible strong').innerText(), '3')
      return
    }

    await page.goto(base + 'discover')
    await catalog()
    await shot('discover-en')
    const expand = find('button[aria-controls="city-dishes"]')
    const foldedHeight = await find('.city-dishes').evaluate(el => el.offsetHeight)
    await expand.click()
    assert.equal(await expand.getAttribute('aria-expanded'), 'true')
    assert(await find('.city-dishes').evaluate(el => el.offsetHeight) > foldedHeight)
    await expand.click()
    assert.equal(await expand.getAttribute('aria-expanded'), 'false')

    await click('.fit-bar button.fit-primary:visible')
    await click('.fit-index [aria-controls=fit-cuisine]')
    await find('[data-section=cuisine]').getByRole('button', { name: 'Cantonese', exact: true }).click()
    const filtered = endpoint => page.waitForResponse(response =>
      response.url().endsWith('/catalog/' + endpoint + '/query') && response.ok() &&
      response.request().postDataJSON().cuisines?.some(id => id.startsWith('cantonese')))
    await Promise.all([filtered('dishes'), filtered('venues'), click('.fit-foot button.fit-primary')])
    await visible('.fit-tag:has-text("Cantonese")')
    await catalog()
    await shot('nearby-en')
    const venue = await venues.first().getAttribute('href')
    const nearbyY = await page.evaluate(() => scrollY)
    assert(nearbyY > 100)
    const nearby = await ids()
    await venues.first().click()
    await at(venue.slice(1))
    await click('.rd-back')
    await at('discover')
    await catalog()
    await visible('.fit-tag:has-text("Cantonese")')
    assert.deepEqual(await ids(), nearby)
    await page.waitForFunction(y => Math.abs(scrollY - y) < 3, nearbyY)

    assert.equal(snapshots, 0, 'no call to the matching catalog while in Discover')
    await taste()
    const all = await ids()
    assert.equal(all.length, 24)
    assert(all.every(id => id.startsWith('GZ_')))
    const scanned = snapshots
    assert(scanned > 0)
    assert.match(await find('.hometown-feed .status-picker [aria-pressed=true]').innerText(), /Matches.*1198/)
    assert.match(await find('.hometown-feed .status-picker [aria-pressed=false]').innerText(), /To confirm.*6$/)
    assert.match(await venues.first().innerText(), /Standard recipes.*Unverified by restaurant/)
    assert.equal(await find('.filters:visible strong').count(), 0)
    await shot('taste-en')
    await venues.first().click()
    await visible('.rd-summary[data-match=MATCHED]')
    assert.match(await find('.rd-summary').innerText(), /Not verified by the restaurant/)
    assert.match(await find('.rd-item').first().innerText(), /Unverified by restaurant/)
    await shot('detail-matched-en')
    await click('.rd-back')
    await visible('.hometown-feed a[data-venue]')
    await click('.hometown-feed .status-picker [aria-pressed=false]')
    assert.equal(await venues.count(), 6)
    assert.equal(await find('.hometown-feed a[data-status=MATCHED]').count(), 0)
    await click('.hometown-feed .status-picker [aria-pressed=false]')
    await click('.taste-more')
    assert.equal((await ids()).length, 48)
    await roundTrip(venues.last(), 'browser')
    await cuisines('Indian')
    const indian = await ids()
    assert.equal(indian.length, 5)
    await roundTrip(venues.first(), 'app')
    assert.equal(snapshots, scanned, 'filter and detail reuse the same matching result')
    assert.equal(await find('.filters:visible strong').innerText(), '1')
    await tabs.first().click()
    await catalog()
    await visible('.fit-tag:has-text("Cantonese")')
    await taste()
    assert.deepEqual(await ids(), indian)
    await venues.first().click()
    await click('.rd-language')
    await visible('html[lang=zh-CN] .rd-page')
    await shot('detail-zh')
    await click('.rd-back')
    await at('taste-of-home')
    await visible('.hometown-feed a[data-venue]')
    await home(1, true)
    assert.deepEqual(await ids(), indian)
    await shot('taste-zh')

    const user = find('header select')
    await user.selectOption('amir')
    await visible('.hometown-feed a[data-venue^=GZ_]')
    assert.equal(await find('.filters:visible strong').count(), 0)
    const amir = await ids()
    assert(amir.length > 0 && !amir.some(id => indian.includes(id)))
    await venues.first().click()
    await visible('.rd-summary[data-match=NEEDS_CONFIRMATION]')
    assert.match(await find('.rd-summary').innerText(), /清真认证/)
    await click('.rd-groups button[data-match=EXCLUDED]')
    await visible('.rd-item[data-match=EXCLUDED]')
    await find('.rd-item[data-match=EXCLUDED]').first().click()
    await visible('dialog[open] .rd-recipe')
    assert.match(await find('.rd-recipe').innerText(), /广州标准菜谱/)
    await shot('detail-conflict-zh')
    const dish = await find('#rd-dish-title').innerText()
    await click('.rd-sheet .dc-launch')
    await visible('.dc-viewer-context[open]')
    assert((await find('.dc-viewer-context').innerText()).includes(dish))
    await click('.dc-viewer-context button[aria-label="退出"]')
    await visible('.rd-sheet[open]')
    await page.keyboard.press('Escape')
    await click('.rd-back')
    await user.selectOption('maya')
    await visible('.hometown-feed .empty-results')
    await click('.taste-region')
    await visible('.hometown-feed a[data-venue^=GZ_]')
    assert((await ids()).length > 0)
    assert((await venues.allInnerTexts()).every(text => text.includes('素食馆')))
    assert.equal(await find('.hometown-feed a[data-status=MATCHED]').count(), 10)
    await roundTrip(venues.first(), 'app')
    await user.selectOption('alex')
    await visible('.hometown-feed a[data-venue^=GZ_]')
    const matched = Number((await venues.first().locator('footer').innerText()).match(/\d+/)[0])
    assert(matched > 0)
    await venues.first().click()
    await visible('.rd-summary[data-match=MATCHED]')
    assert.match(await find('.rd-summary').innerText(), /交叉接触/)
    assert.match(await find('.rd-summary').innerText(), /未经门店核实/)
    assert.equal(await find('.rd-item[data-match=MATCHED]').count(), matched)
    assert.equal(Number(await find('.rd-groups button[data-match=MATCHED] span').innerText()), matched)
    await shot('detail-allergy-zh')
    await find('.rd-item').first().click()
    await visible('dialog[open] .rd-dish-check[data-match=MATCHED]')
    assert.match(await find('dialog[open] .rd-dish-check').innerText(), /未经门店核实.*交叉接触/s)
    await shot('detail-dish-zh')
    await click('.rd-sheet .dc-launch')
    await visible('.dc-viewer-context[open]')
    assert.match(await find('.dc-viewer-context').innerText(), /油锅/)
    await click('.dc-viewer-context button[aria-label="退出"]')
    await visible('.rd-sheet[open]')
    await page.keyboard.press('Escape')
    await click('.rd-actions .dc-launch')
    await visible('.dc-viewer-context[open]')
    assert.match(await find('.dc-viewer-context').innerText(), /花生/)
    await click('.dc-viewer-context button[aria-label="退出"]')
    await click('.rd-groups button[data-match=EXCLUDED]')
    await find('.rd-item').first().click()
    assert.match(await find('dialog[open] .rd-dish-check').innerText(), /花生/)
    await page.keyboard.press('Escape')
    await click('.rd-back')
    await user.selectOption('mine')
    await visible('.hometown-feed a[data-venue]')
    assert.deepEqual(await ids(), all)
    await page.reload()
    await visible('.hometown-feed a[data-venue]')
    assert.deepEqual(await ids(), all)
    await home(1, true)
    await page.goto(base + 'nearby')
    await anchored()
    await shot('discover-zh')
    await shot('nearby-zh')
    await taste(true)
    await page.goBack()
    await at('discover')
    await catalog(true)

    // Without a list history entry, each detail still resolves to its own list.
    await page.goto(base + 'taste-of-home/restaurants/' + all[0])
    await visible('.rd-summary[data-match=MATCHED]')
    await shot('detail-guangzhou-zh')
    await click('.rd-back')
    await at('taste-of-home')
    await visible('.hometown-feed a[data-venue]')
    await page.goto(base + 'restaurants/palm')
    await click('.rd-back')
    await at('taste-of-home')
    await visible('.hometown-feed a[data-venue]')
    await page.goto(new URL(venue, base).href)
    await click('.rd-back')
    await anchored()

    // A missing catalog must never substitute mock matches for Nearby Venues.
    await page.route('**/api/v1/catalog/meta', route => route.fulfill({ status: 204 }))
    await page.reload()
    await home(0, true)
    assert.equal(await find('.nearby-feed:visible, a[data-venue^=GZ_]:visible').count(), 0)
    await taste(true)
    assert.deepEqual(await ids(), all)
    await page.route('**/api/v1/taste-of-home/catalog', route => route.fulfill({ json: {} }))
    await page.reload()
    await visible('.taste-loading button')
    assert.equal(await find('.hometown-feed a[data-venue]').count(), 0)
    await page.unroute('**/api/v1/taste-of-home/catalog')
    await click('.taste-loading button')
    await visible('.hometown-feed a[data-venue]')
    assert.deepEqual(await ids(), all)
  } catch (error) {
    console.error(width, page.url(), await page.evaluate(() => ({
      scrollY, headingY: document.querySelector('.nearby-feed h2')?.getBoundingClientRect().top,
    })), (await find('body').innerText()).slice(0, 350), errors)
    throw error
  } finally {
    await page.close()
  }
}

try {
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  process.env.PROFILE_API_URL = 'http://127.0.0.1:' + api.address().port
  vite = await createServer({ envDir: false, cacheDir: join(temp, 'cache'), server: { host: '127.0.0.1', port: 5357, hmr: false } })
  await vite.listen()
  const base = vite.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
  for (const [width, height] of [[390, 844], [430, 932], [1440, 900]]) {
    await check(base, width, height)
    await check(base, width, height, true)
    assert.deepEqual(errors, [])
    console.log(width, height, 'passed navigation, filters, detail, history, language, demo users and layout')
  }
} finally {
  await browser?.close()
  await vite?.close()
  api.close()
  rmSync(temp, { recursive: true, force: true })
}
