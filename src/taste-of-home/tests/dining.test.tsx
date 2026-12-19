import { renderToReadableStream } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import api from '../../../backend/catalogStore.cjs'
import projection from '../../../backend/tasteCatalog.cjs'
import rules from '../../data/religionFilters.json'
import { checkEligibility } from '../../eligibility/check'
import type { Catalog, Dish, MatchingProfile } from '../../matching'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { myPersona } from '../../profile/persona'
import { districtName, findRestaurant } from '../../restaurant/presentation'
import { branchCatalog } from '../guangzhou'
import { matchTaste } from '../matchTaste'
import { forStaff, isRecipeMatch } from '../recipePreview'
import { diningTier, groupBranches, tasteSections } from '../restaurantResults'
import { matchedExamples, menuCount } from '../cardEvidence'
import { alternativeNotice, dishEvidence } from '../matchEvidence'
import { TasteOfHomePage } from '../TasteOfHomePage'
import { listingFor, menuEvidenceFor, recipeSource } from '../dining'
import { attachMenus } from '../attachMenus'
import { branchPhoto } from '../branchPhotos'
import { publicMenus } from '../branchMenus'
import { halalAdditions, halalBranches } from '../halalDirectory'
import { withDiningDirectory } from '../venueDirectory'

const day = '2026-12-18'
const profile = (religionTaboos: string[], answers = {}, country = 'IL') =>
  buildProfile({ ...fallbackInfo, country }, normalizeAnswers({ completed: ['diet'], religionTaboos, ...answers }))
const defaults = (id: string) => rules.religions.find(r => r.id === id)!.taboos.filter(t => t.defaultChecked).map(t => t.id)
const jewish = profile(defaults('judaism'))
const muslim = profile(defaults('islam'), {}, 'US')
const city = 'GZ_TOH_CHABAD'

function fixture(): Catalog {
  const dish = (id: string, ingredients: string[], details: Partial<Dish> = {}): Dish => ({
    id, nameEn: id, nameZh: id, restaurantId: 'branch', ingredientEvidence: 'gz_standard_recipe',
    ingredientStatus: 'unknown', ingredients, ...details,
  })
  return {
    restaurants: [{ id: 'branch', nameZh: '清真', nameEn: 'Kosher', evidence: 'gz_venue',
      cuisineTags: ['halal_mideast_northwest'], certifications: { halal: { status: 'unknown', source: 'gz_signage' } } }],
    ingredients: ['chicken', 'milk', 'beef', 'cheese', 'peanut_oil', 'pork', 'sauce', 'cream', 'rice', 'blood', 'scaleless_fish']
      .map(id => ({ id, nameZh: id, nameEn: id, tags: [id], components: id === 'sauce' ? ['cream'] : [] })),
    dishes: [dish('poultry', ['chicken']), dish('drink', ['milk']), dish('burger', ['beef', 'cheese']),
      dish('compound', ['chicken'], { sauces: ['sauce'] }), dish('maybe', ['chicken'], { mayContain: ['milk'] }),
      dish('peanut', ['rice'], { cookingOil: ['peanut_oil'] }), dish('pork', ['pork'])],
  }
}

describe('Taste-only regional and religious rules', () => {
  it('uses the home region to break ties without hiding other or untagged venues or changing the shared order', () => {
    const base = matchTaste(profile([]), fixture(), day)
    const sample = base.matchedRestaurants[0]
    const make = (id: string, country: string, count = 2) => ({
      ...sample, restaurantId: id, matchedDishCount: count,
      restaurant: { ...sample.restaurant, id, cuisineCountries: country ? [country] : [], cuisineTags: [id] },
    })
    const rows = [make('other', 'CN'), make('unknown', ''), make('home', 'MY'), make('more', 'US', 3)]
    const combined = { ...base, matchedRestaurants: rows, pendingRestaurants: rows.slice(0, 3).map(row => ({
      ...row, status: 'NEEDS_CONFIRMATION' as const, restaurantId: 'pending-' + row.restaurantId,
    })) }
    const view = tasteSections(combined, 'MY', [])
    expect(view.matches.map(r => r.restaurantId)).toEqual(['more', 'home', 'other', 'unknown'])
    expect(view.pending.map(r => r.restaurantId)).toEqual(['pending-home', 'pending-other', 'pending-unknown'])
    expect(tasteSections(combined, 'MY', ['other']).matches.map(r => r.restaurantId)).toEqual(['other'])
    expect(tasteSections(combined, '', []).matches.map(r => r.restaurantId)).toEqual(['more', 'other', 'unknown', 'home'])
    expect(rows.map(r => r.restaurantId)).toEqual(['other', 'unknown', 'home', 'more'])
  })

  it('uses the actual pair definition per dish and keeps allergies and explicit kitchen rules', () => {
    const data = fixture()
    const active = profile(defaults('judaism'), { allergy: ['花生'] })
    const result = matchTaste(active, data, day)
    const v = result.matchedRestaurants[0]
    expect(result.criteria.requiredChecks).toEqual([])
    expect(v.matchedDishIds).toEqual(['poultry', 'drink'])
    expect(v.excludedDishIds).toEqual(['burger', 'compound', 'peanut', 'pork'])
    expect(v.pendingDishIds).toEqual(['maybe'])
    expect(v.dishes[3].conflicts.some(c => c.ruleId === 'RELIGION_MEAT_DAIRY_DISH')).toBe(true)
    expect(v.dishes[5].conflicts.some(c => c.ruleId === 'ALLERGEN_PEANUT')).toBe(true)
    const kitchen = profile(defaults('judaism'), { avoid: ['肉类与乳制品分开'] })
    expect(matchTaste(kitchen, data, day).summary.pending).toBe(1)
    expect(matchTaste(profile(['judaism_meat_dairy_separation']), { ...data, dishes: data.dishes.slice(2, 4) }, day)
      .excludedRestaurants[0].conflicts[0].ruleId).toBe('MENU_CONFLICT')
  })

  it.each(['islam_zabiha_certified', 'judaism_kosher_certified', 'sikh_no_kutha_meat'])('applies %s to meat without blocking a separate drink', id => {
    const result = matchTaste(profile([id]), fixture(), day)
    const row = result.matchedRestaurants[0]
    expect(row.pendingDishIds).toContain('poultry')
    expect(row.matchedDishIds).toContain('drink')
    expect(listingFor(row.restaurant)).toBeUndefined()
    expect(result.criteria.unresolvedRestrictions).toEqual([])
  })

  it('never infers restaurant type from labels, country, missing sources or a conflicting request', () => {
    const data = withDiningDirectory(fixture())
    expect(matchTaste(profile([]), data, day).dining).toBeUndefined()
    const strict = matchTaste(profile([], { avoid: ['餐厅须有犹太洁食认证'] }), data, day)
    const view = tasteSections(strict, 'IL', [])
    expect(view.featured.map(r => r.restaurantId)).toEqual([city])
    expect(view.alternatives).toEqual([])
    expect(view.matches).toHaveLength(0)
    expect(view.pending).toHaveLength(0)
    expect(listingFor({ ...view.featured[0].restaurant, address: 'different branch' })).toBeUndefined()
    const both = matchTaste(profile([], { avoid: ['餐厅须有犹太洁食认证', '餐厅须有清真认证'] }), data, day)
    expect(tasteSections(both, 'IL', []).featured).toHaveLength(0)
    expect(tasteSections(both, 'IL', []).alternatives).toHaveLength(0)
    const vegan = matchTaste(profile(defaults('judaism'), { veg: '纯素' }), data, day)
    expect(findRestaurant(vegan, city)?.status).toBe('EXCLUDED')
    expect(tasteSections(vegan, 'IL', []).featured).toHaveLength(0)
    expect(tasteSections(vegan, 'IL', []).alternatives).toHaveLength(0)
  })

  it('keeps sources in the directory and screens alternatives under the same cuisine filter', () => {
    const data = withDiningDirectory(fixture())
    const result = matchTaste(jewish, data, day)
    const all = tasteSections(result, 'IL', [])
    expect(result.matchedRestaurants.map(r => r.restaurantId)).toEqual(['branch'])
    expect(all.featured).toEqual(tasteSections(result, '', []).featured)
    expect(all.matches).toEqual([])
    expect(all.pending).toEqual([])
    expect(all.featured.map(r => r.restaurantId)).toEqual([city])
    expect(all.alternatives.map(r => r.restaurantId)).toEqual(['branch'])
    expect(tasteSections(result, 'IL', ['indian_cuisine'])).toEqual({ featured: [], alternatives: [], matches: [], pending: [] })
    expect(tasteSections(result, 'IL', ['halal_mideast_northwest'])).toEqual({
      featured: [], alternatives: result.matchedRestaurants, matches: [], pending: [],
    })
    expect(tasteSections(result, 'IL', ['kosher']).featured).toHaveLength(1)
    expect(tasteSections(result, 'IL', ['kosher']).alternatives).toHaveLength(0)
    expect(matchTaste(profile(['unknown_rule']), data, day).summary.matched).toBe(0)
    expect(matchTaste(profile(['islam_no_pork_shared_wok']), data, day).summary.matched).toBe(0)
    const restricted: MatchingProfile = profile(['judaism_meat_dairy_separation'])
    restricted.answers.completed = []
    expect(matchTaste(restricted, data, day).criteria.mode).toBe('restricted')
  })

  it('keeps recipe results for manual food restrictions without inferring a restaurant type', () => {
    const result = matchTaste(profile([], { avoid: ['不吃猪肉'] }), fixture(), day)
    expect(result.dining).toBeUndefined()
    expect(tasteSections(result, 'IL', []).matches.map(r => r.restaurantId)).toEqual(['branch'])
    expect(tasteSections(result, 'IL', []).alternatives).toEqual([])
  })

  it('separates menu evidence from operating requirements when only a drink passes', () => {
    const data = fixture()
    data.dishes = data.dishes.slice(0, 2)
    const result = matchTaste(profile(['islam_zabiha_certified']), data, day)
    const [row] = tasteSections(result, '', []).alternatives
    expect(row.matchedDishIds).toEqual(['drink'])
    expect(row.pendingDishIds).toEqual(['poultry'])
    expect(menuCount(row, true)).toContain('1 / 2')
    expect(matchedExamples(row, false)).toBe('drink')
    expect(dishEvidence(row.dishes[0], false).reason).toContain('Halal')
    expect(dishEvidence(row.dishes[1], true)).toEqual({ label: '通过菜谱初筛', reason: '未经门店核实' })
    expect(forStaff(row.dishes[1]).status).toBe('NEEDS_CONFIRMATION')
    const onlyMeat = matchTaste(profile(['islam_zabiha_certified']), { ...data, dishes: [data.dishes[0]] }, day)
    expect(tasteSections(onlyMeat, '', []).alternatives).toEqual([])
  })

  it('never promotes a pending/excluded row, a zero count or a duplicate, even with no listed venue', () => {
    const result = matchTaste(profile(['judaism_no_pork']), fixture(), day)
    const [ok] = result.matchedRestaurants
    expect(diningTier(ok, result)).toBe('alternative')
    expect(diningTier({ ...ok, matchedDishCount: 0 }, result)).toBeUndefined()
    expect(diningTier({ ...ok, status: 'EXCLUDED' }, result)).toBeUndefined()
    expect(diningTier({ ...ok, status: 'NEEDS_CONFIRMATION' }, result)).toBeUndefined()
    expect(tasteSections({ ...result, matchedRestaurants: [ok, ok] }, '', []).alternatives).toEqual([ok])
    for (const requiredVenueType of ['vegetarian', 'vegan'] as const) {
      expect(diningTier(ok, { ...result, criteria: { ...result.criteria, requiredVenueType } })).toBeUndefined()
    }
  })

  it('does not fill an empty directory with recipe matches or listings without evidence', async () => {
    const data = withDiningDirectory(fixture())
    const branch = data.restaurants.find(v => v.id === city)!
    const listing = listingFor(branch)!
    const noSources = { ...branch, diningListing: { ...listing, sources: [] } }
    expect(listingFor(noSources)).toBeUndefined()
    expect(listingFor({ ...branch, nameZh: '另一家餐厅' })).toBeUndefined()
    expect(listingFor({ ...branch, nameZh: branch.nameZh + '(暂停营业)' })).toBeUndefined()
    expect(listingFor({ ...branch, mock: true })).toBeUndefined()
    const result = matchTaste(jewish, { ...data, restaurants: [data.restaurants[0], noSources] }, day)
    expect(result.summary.matched).toBeGreaterThan(0)
    expect(tasteSections(result, 'IL', [])).toEqual({ featured: [], matches: [], pending: [],
      alternatives: result.matchedRestaurants })
    const stream = await renderToReadableStream(<MemoryRouter initialEntries={['/taste-of-home']}>
      <TasteOfHomePage user={myPersona(jewish)} result={result} zh={false} cuisines={['halal_mideast_northwest']}
        mock={false} setReview={() => {}} clearCuisines={() => {}} />
    </MemoryRouter>)
    await stream.allReady
    const html = await new Response(stream).text()
    expect(html).toContain('No documented Kosher restaurants match these filters.')
    expect(html).toContain('Clear cuisine filters')
    expect(html).toContain('Other restaurants with matching dishes')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('href="/discover#nearby"')
    expect(html).not.toMatch(/data-venue=|Recipe screening|status-picker|taste-fair/)
  })
})

describe('Public Guangzhou listings', () => {
  const halalCount = halalBranches.length + halalAdditions.length
  const published = new Set(publicMenus.filter(m => m.branch !== 'CHABAD').map(m => m.branch)).size
  let data: Catalog
  beforeAll(async () => {
    const store = new api.CatalogStore()
    await store.ensureLoaded()
    const raw = branchCatalog(JSON.parse(JSON.stringify(projection.buildTasteCatalog(store))))
    data = withDiningDirectory(raw)
    expect(raw.restaurants).toHaveLength(1204)
    expect(raw.restaurants.some(v => v.id.startsWith('GZ_TOH_') || listingFor(v))).toBe(false)
    expect(data.restaurants).toHaveLength(raw.restaurants.length + halalAdditions.length + 1)
    expect(data.restaurants.slice(0, raw.restaurants.length).map(r => r.image))
      .toEqual(raw.restaurants.map(r => r.image))
    expect(raw.dishes).toHaveLength(15644)
    expect(raw.dishes.every((dish, i) => data.dishes[i] === dish)).toBe(true)
    expect(withDiningDirectory(data).dishes).toBe(data.dishes)
    expect(data.restaurants.find(r => r.id === 'GZ_00890')?.nameEn).toBe('Xinyue Xinjiang Restaurant · Kaisa Plaza')
    expect(raw.restaurants.find(r => r.id === 'GZ_00890')?.nameEn).not.toBe('Xinyue Xinjiang Restaurant · Kaisa Plaza')
    expect(withDiningDirectory(data).restaurants).toHaveLength(data.restaurants.length)
  })

  it('anchors sources to distinct Guangzhou branches without reusing menus or treating host hotels as kosher', () => {
    const listed = data.restaurants.filter(listingFor)
    expect(listed).toHaveLength(halalCount + 1)
    expect(new Set(listed.map(r => r.address)).size).toBe(listed.length)
    expect(new Set(data.restaurants.map(r => r.id)).size).toBe(data.restaurants.length)
    const halal = listed.filter(r => listingFor(r)?.kind === 'halal')
    expect(new Set(halal.map(r => districtName(r, true))).size).toBe(11)
    expect(halalBranches.length).toBeGreaterThanOrEqual(29)
    expect(halalAdditions.length).toBeGreaterThanOrEqual(37)
    expect(halal.filter(r => !r.id.startsWith('GZ_TOH_'))).toHaveLength(halalBranches.length)
    expect(halal.filter(r => r.id.startsWith('GZ_TOH_'))).toHaveLength(halalAdditions.length)
    for (const restaurant of listed) {
      const listing = listingFor(restaurant)!
      expect(listing.sources.length).toBeGreaterThan(0)
      for (const source of listing.sources) expect(new URL(source.url).protocol).toBe('https:')
    }
    const original = listed.find(r => r.id === 'GZ_00890')!
    expect(listingFor({ ...original, nameZh: '其他品牌' })).toBeUndefined()
    expect(listingFor({ ...original, address: '同一品牌其他分店' })).toBeUndefined()
    expect(listingFor({ ...original, certifications: { halal: { status: 'unknown', source: 'menu_contains_pork' } } })).toBeUndefined()
    expect(listed.map(r => r.id)).not.toContain('GZ_00857')
    expect(listed.filter(r => listingFor(r)?.kind === 'kosher').map(r => r.id)).toEqual([city])
  })

  it('binds photos and credits to reviewed branches without affecting eligibility evidence', () => {
    const additions = data.restaurants.filter(r => r.id.startsWith('GZ_TOH_'))
    const missing = additions.filter(r => !r.image).map(r => r.id)
    expect(missing).toEqual(['GZ_TOH_QINGHAI'])
    const photos = new Set<string>()
    for (const r of additions) {
      const listing = listingFor(r)!
      expect(branchPhoto(r.id, '另一家门店')).toBeUndefined()
      if (!r.image) {
        expect(listing.photo).toBeUndefined()
        continue
      }
      expect(listing.photo?.src).toBe(r.image)
      expect(new URL(r.image).protocol).toBe('https:')
      expect(new URL(listing.photo!.source.url).protocol).toBe('https:')
      expect(r.certifications).toBeUndefined()
      photos.add(r.image)
    }
    expect(photos.size).toBe(additions.length - missing.length)
    const branch = additions.find(r => r.id === city)!
    const incoming = { ...branch, image: 'https://example.org/own.jpg' }
    const result = withDiningDirectory({ ...data, restaurants: [incoming] }).restaurants[0]
    expect(result.image).toBe(incoming.image)
    expect(listingFor(result)?.photo).toBeUndefined()
  })

  it('renders a large card for each featured branch and keeps the actual status and order', async () => {
    const result = matchTaste(muslim, data, day)
    const { featured } = tasteSections(result, 'US', [])
    const stream = await renderToReadableStream(<MemoryRouter initialEntries={['/taste-of-home']}>
      <TasteOfHomePage user={myPersona(muslim)} result={result} zh={false} cuisines={[]} mock={false}
        setReview={() => {}} />
    </MemoryRouter>)
    await stream.allReady
    const html = await new Response(stream).text()
    expect(html).toContain('cards grid sm:grid-cols-2 lg:grid-cols-3 taste-listed-grid')
    expect(html.match(/class="card restaurant taste-listing-link"/g)).toHaveLength(featured.length)
    expect(html.match(/class="photo"/g)).toHaveLength(featured.length)
    expect(html.match(/class="taste-credits"/g)).toHaveLength(featured.length)
    expect(Array.from(html.matchAll(/data-venue="([^"]+)" data-status="([^"]+)"/g), m => [m[1], m[2]]))
      .toEqual(featured.map(item => [item.restaurantId, item.status]))
    expect(html).toContain('Restaurant dish photo')
    expect(html).toContain('No photo available')
    expect(html).toContain('Check street number')
    expect(html).toContain('Photo listing shows 捷进西路8号102室')
    expect(html).not.toContain('GZ_TOH_YAOBAI')
  })

  it('lists Chabad first and keeps the unspecified sandwich filling pending for Jewish requirements', async () => {
    const original = structuredClone(jewish)
    const result = matchTaste(jewish, data, day)
    const view = tasteSections(result, 'IL', [])
    expect(view.featured).toEqual(tasteSections(result, 'CN', []).featured)
    expect(view.featured.map(v => v.restaurantId)).toEqual([city])
    const branch = view.featured[0]
    expect(branch.restaurant.certifications?.kosher?.status).toBe('unknown')
    expect(branch.matchedRules.some(rule => rule.ruleId === 'LISTED_KOSHER')).toBe(true)
    const sandwich = branch.dishes.find(item => item.dish.nameZh === '三明治')!
    expect(sandwich.pendingChecks.map(rule => rule.ruleId)).toContain('INGREDIENTS_INCOMPLETE')
    expect(sandwich.dish.ingredients).toEqual([])
    expect(menuEvidenceFor(sandwich.dish)?.question?.zh).toContain('馅料')
    expect(sandwich.status).toBe('NEEDS_CONFIRMATION')
    const past = branch.dishes.filter(d => menuEvidenceFor(d.dish)?.source.menuYear === 2024)
    expect(past).toHaveLength(12)
    expect(past.every(d => menuEvidenceFor(d.dish)?.source.url.endsWith('/35.pdf#page=6'))).toBe(true)
    expect(branch).toMatchObject({ matchedDishCount: 9, pendingDishCount: 4, excludedDishCount: 0 })
    expect(isRecipeMatch(branch)).toBe(true)
    expect(forStaff(branch).status).toBe('NEEDS_CONFIRMATION')
    expect(view.matches).toHaveLength(0)
    expect(view.pending).toHaveLength(0)
    expect(view.alternatives).toHaveLength(result.summary.matched - 1)
    expect(dishEvidence(sandwich, true).reason).toContain('馅料')
    expect(result.summary.matched).toBeGreaterThan(0)
    expect(result.summary.total).toBe(result.summary.matched + result.summary.pending + result.summary.excluded)
    for (const v of [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]) {
      if (v.matchedDishCount + v.pendingDishCount + v.excludedDishCount !== v.dishes.length) throw Error(v.restaurantId)
      if (v.dishes.some(d => d.status === 'MATCHED' && d.conflicts.length)) throw Error(v.restaurantId)
    }
    const stream = await renderToReadableStream(<MemoryRouter initialEntries={['/taste-of-home']}>
      <TasteOfHomePage user={myPersona(jewish)} result={result} zh cuisines={[]} mock={false}
        setReview={() => {}} />
    </MemoryRouter>)
    await stream.allReady
    const html = await new Response(stream).text()
    expect(html.match(/data-venue="GZ_TOH_CHABAD"/g)).toHaveLength(1)
    expect(html).toContain('href="/taste-of-home/restaurants/GZ_TOH_CHABAD"')
    expect(html).toContain('https://chabadgz.com/about-us/')
    expect(html).toContain('src="https://www.chabadgz.com/39.jpg"')
    expect(html).toContain('https://www.chabadgz.com/#gallery')
    expect(html).toContain('loading="lazy"')
    expect(html).not.toContain('table-setting.svg')
    expect(html).toContain('含往期菜品')
    expect(html).toContain('往届广交会洁食供餐（已结束）')
    expect(html).toContain('https://chabadgz.com/canton-fair/')
    expect(html).toContain('https://www.jcc-cn.com/')
    expect(html).toContain('2026 年 10 月')
    expect(html).toContain('2025 年 10 月')
    expect(html.match(/data-venue=/g)).toHaveLength(1)
    expect(html).toContain('其他有符合条件菜品的餐厅')
    expect(html).toContain('aria-expanded="false"')
    expect(html.indexOf('taste-alt-heading')).toBeLessThan(html.indexOf('taste-fair'))
    expect(html).toContain('href="/discover#nearby"')
    expect(html).not.toMatch(/已扩展|仅看家乡菜系|查看全部地区|菜系下暂无|按菜谱初筛|status-picker|taste-other/)
    expect(jewish).toEqual(original)
  })

  it('covers the single Jewish pork rule independently of defaults, keeping every eligible branch once', () => {
    const result = matchTaste(profile(['judaism_no_pork']), data, day)
    const order = result.matchedRestaurants.map(r => r.restaurantId)
    const view = tasteSections(result, 'CN', [])
    expect(view.featured.map(r => r.restaurantId)).toEqual([city])
    const ids = view.alternatives.map(r => r.restaurantId)
    expect(ids.length).toBeGreaterThan(0)
    expect(ids).not.toContain(city)
    expect(ids.sort()).toEqual(order.filter(id => id !== city).sort())
    expect(groupBranches(view.alternatives).flatMap(g => g.branches.map(r => r.restaurantId)).sort()).toEqual(ids)
    expect(view.alternatives.every(r => r.status === 'MATCHED' && r.matchedDishCount > 0)).toBe(true)
    expect(result.matchedRestaurants.map(r => r.restaurantId)).toEqual(order)
    expect(alternativeNotice(result.dining!, false)).toContain('Kosher')
  })

  it('keeps the same shrimp dumpling out of every branch preview without suppressing other eligible dishes', () => {
    const result = matchTaste(profile([], { allergy: ['虾蟹等甲壳类'] }), data, day)
    const suffix = '::GZ_DISH_0036'
    const all = [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]
    const dumplings = all.flatMap(row => row.dishes.filter(d => d.dishId.endsWith(suffix)))
    expect(dumplings).toHaveLength(139)
    expect(dumplings.every(d => d.status === 'EXCLUDED' && d.conflicts.some(r => r.ruleId === 'ALLERGEN_CRUSTACEAN'))).toBe(true)
    const sections = tasteSections(result, '', [])
    expect(sections.alternatives).toHaveLength(0)
    const branch = sections.matches.find(row => row.restaurantId === 'GZ_00143')!
    expect(branch.excludedDishIds).toContain(branch.restaurantId + suffix)
    expect(branch.matchedDishCount).toBeGreaterThan(0)
    expect(matchedExamples(branch, true)).not.toContain('虾饺')
    expect(forStaff(branch).pendingChecks.some(r => r.ruleType === 'cross_contact')).toBe(true)
  })

  it('combines preferred directories, but a hard venue requirement takes precedence over either preference', () => {
    const subset = { ...data,
      restaurants: data.restaurants.filter(v => [city, 'GZ_00890', 'GZ_TOH_YIBOER'].includes(v.id)),
      dishes: data.dishes.filter(d => [city, 'GZ_00890', 'GZ_TOH_YIBOER'].includes(d.restaurantId)) }
    const mixed = matchTaste(profile(['judaism_no_pork', 'islam_no_pork']), subset, day)
    const view = tasteSections(mixed, '', [])
    expect(new Set(view.featured.map(r => listingFor(r.restaurant)?.kind))).toEqual(new Set(['kosher', 'halal']))
    expect(view.alternatives).toEqual([])
    const strict = matchTaste(profile(['islam_no_pork'], { avoid: ['餐厅须有犹太洁食认证'] }), subset, day)
    expect(tasteSections(strict, '', []).featured.map(v => v.restaurantId)).toEqual([city])
    expect(tasteSections(strict, '', ['halal_mideast_northwest']).alternatives).toEqual([])
  })

  it('keeps separate evidence for branch dishes and reference recipes without inventing branch details', () => {
    const rows = data.dishes.filter(menuEvidenceFor)
    expect(rows).toHaveLength(publicMenus.flatMap(menu => menu.entries).length)
    expect(published).toBe(25)
    expect(new Set(rows.map(row => row.restaurantId)).size).toBe(published + 1)
    expect(new Set(rows.map(row => row.id)).size).toBe(149)
    expect(new Set(rows.map(row => row.restaurantId + ':' + row.nameZh)).size).toBe(rows.length)
    expect(rows.filter(d => menuEvidenceFor(d)?.catalogId)).toHaveLength(51)
    expect(rows.filter(d => menuEvidenceFor(d)?.recipeUrl)).toHaveLength(45)
    expect(rows.filter(d => menuEvidenceFor(d)?.question)).toHaveLength(53)
    for (const row of rows) {
      const evidence = menuEvidenceFor(row)!
      expect(new URL(evidence.source.url).protocol).toBe('https:')
      expect(row.ingredientStatus).toBe('unknown')
      expect(row.price ?? row.image ?? row.crossContact).toBeUndefined()
      if (evidence.recipeUrl) {
        expect(new URL(evidence.recipeUrl).protocol).toBe('https:')
        expect(row.ingredientEvidence).toBe(recipeSource)
      } else if (evidence.catalogId) {
        const original = data.dishes.find(d => d.id.endsWith('::' + evidence.catalogId))
        expect(original?.nameZh).toBe(evidence.catalogName)
        expect(original?.ingredients).toEqual(row.ingredients)
        expect(row.ingredientEvidence).toBe('gz_standard_recipe')
      } else expect(evidence.question?.en).toBeTruthy()
    }
    const signature = rows.filter(dish => dish.nameZh === '秘制椒麻鸡')
    expect(signature.map(dish => dish.restaurantId)).toEqual(['GZ_TOH_SALANDER_TERMINAL'])
    expect(rows.some(d => d.restaurantId === 'GZ_TOH_SALANDER_XIHUA' && d.nameZh === '羊肉汤')).toBe(true)
  })

  it.each(['SALANDER_TERMINAL', 'SALANDER_XIHUA'])('links %s to the canonical lamb recipe while retaining its menu name', branch => {
    const dish = data.dishes.find(d => d.restaurantId === 'GZ_TOH_' + branch && d.nameZh === '精品手抓肉')
    expect(dish).toMatchObject({
      ingredientEvidence: 'gz_standard_recipe', ingredientStatus: 'unknown',
      menuEvidence: { catalogId: 'GZ_DISH_0218', catalogName: '手抓羊肉' },
    })
    expect(dish?.ingredients?.length).toBeGreaterThan(0)
  })

  it('rejects different branches, preserves supplied menus and falls back if a recipe ID is reused', () => {
    const restaurant = data.restaurants.find(v => v.id === 'GZ_TOH_SILK_ROAD')!
    const template = data.dishes.find(d => d.id.endsWith('::GZ_DISH_0646'))!
    const sample = { ...data, restaurants: [restaurant, data.restaurants.find(v => v.id === template.restaurantId)!],
      dishes: [{ ...template, nameZh: '另一道菜' }] }
    const changed = { ...restaurant, address: '其他分店' }
    expect(attachMenus({ ...sample, restaurants: [changed] }).dishes).toBe(sample.dishes)
    const supplied = [...sample.dishes, { ...template, restaurantId: restaurant.id, id: 'from-branch' }]
    expect(attachMenus({ ...sample, dishes: supplied }).dishes).toBe(supplied)
    const result = matchTaste(muslim, attachMenus(sample), day)
    const item = findRestaurant(result, restaurant.id)!.dishes.find(d => d.dish.nameZh === '新疆大盘鸡')!
    expect(item.status).toBe('NEEDS_CONFIRMATION')
    expect(item.dish.ingredients).toBeUndefined()
    expect(menuEvidenceFor(item.dish)?.catalogId).toBeUndefined()
  })

  it('screens against a linked recipe, keeps staff checks, and excludes sesame for a sesame allergy', () => {
    const id = 'GZ_TOH_ALMARAH'
    const subset = { ...data, restaurants: data.restaurants.filter(r => r.id === id),
      dishes: data.dishes.filter(d => d.restaurantId === id) }
    const menu = findRestaurant(matchTaste(muslim, subset, day), id)!
    expect(menu).toMatchObject({ matchedDishCount: 3, pendingDishCount: 3, excludedDishCount: 0 })
    const hummus = menu.dishes.find(d => d.dish.nameEn === 'Hummus')!
    expect(isRecipeMatch(hummus)).toBe(true)
    expect(forStaff(hummus).status).toBe('NEEDS_CONFIRMATION')
    expect(menu.dishes.filter(d => menuEvidenceFor(d.dish)?.question)
      .every(d => d.status === 'NEEDS_CONFIRMATION')).toBe(true)
    const allergic = matchTaste(profile(defaults('islam'), { allergy: ['芝麻'] }), subset, day)
    const next = findRestaurant(allergic, id)!
    expect(next.excludedDishIds).toContain(hummus.dishId)
    expect(next.dishes.find(d => d.dishId === hummus.dishId)?.conflicts.map(c => c.ruleId)).toContain('ALLERGEN_SESAME')
    expect(hummus.status).toBe('MATCHED')
  })

  it('keeps allergies and additional alcohol rules on a past kosher menu and avoids assuming fillings', () => {
    const subset = { ...data, restaurants: data.restaurants.filter(r => r.id === city),
      dishes: data.dishes.filter(d => d.restaurantId === city) }
    const active = profile(defaults('judaism'), { allergy: ['鸡蛋'], avoid: ['不含酒精'] })
    const checked = findRestaurant(matchTaste(active, subset, day), city)!
    const item = (id: string) => checked.dishes.find(d => d.dishId.endsWith('::public:' + id))!
    expect(item('shakshuka').conflicts.map(c => c.ruleId)).toContain('ALLERGEN_EGG')
    expect(item('jewishBrisket').conflicts.map(c => c.ruleId)).toContain('EXCLUDE_ALCOHOL')
    expect(item('borekas').status).toBe('NEEDS_CONFIRMATION')
  })

  it('accepts documented halal branches with unknown certificates and keeps shared eligibility strict', () => {
    const personal = profile([], { avoid: ['餐厅须有清真认证'] })
    const active = matchTaste(personal, data, day)
    const listed = tasteSections(active, '', []).featured
    expect(listed).toHaveLength(halalCount)
    expect(listed.map(v => v.restaurantId)).toEqual(expect.arrayContaining(['GZ_00098', 'GZ_00235', 'GZ_01154', 'GZ_01325']))
    expect(listed.every(v => v.restaurant.certifications?.halal?.status === 'unknown')).toBe(true)
    expect(listed.filter(v => v.dishes.length && isRecipeMatch(v))).toHaveLength(halalBranches.length + published)
    const missing = listed.filter(v => !v.dishes.length)
    expect(missing).toHaveLength(halalAdditions.length - published)
    expect(missing.every(v => v.status === 'NEEDS_CONFIRMATION' && !isRecipeMatch(v) &&
      v.pendingChecks.some(c => c.ruleId === 'MENU_MISSING'))).toBe(true)
    expect(checkEligibility(personal, { data, asOf: day }).summary.matched).toBe(0)
  })

  it('does not use a source to override actual conflicts with the selected dietary rules', () => {
    const result = matchTaste(muslim, data, day)
    const view = tasteSections(result, 'US', [])
    expect(view.featured).toHaveLength(halalCount - 2)
    expect(view.featured.every(row => listingFor(row.restaurant)?.kind === 'halal')).toBe(true)
    expect(view.featured.filter(row => row.matchedDishCount > 0)).toHaveLength(halalBranches.length + published - 3)
    expect(view.featured.filter(row => !row.dishes.length && row.status === 'NEEDS_CONFIRMATION')).toHaveLength(halalAdditions.length - published)
    expect(view.featured.some(row => row.restaurantId === 'GZ_00239')).toBe(false)
    const firstMatches = view.featured.filter(v => v.status === 'MATCHED')
    expect(view.alternatives).toHaveLength(result.matchedRestaurants.length - firstMatches.length)
    expect(view.alternatives.every(v => v.status === 'MATCHED' && !view.featured.includes(v))).toBe(true)
    expect(view.alternatives.some(v => v.restaurantId === 'GZ_00239')).toBe(false)
    const conflict = findRestaurant(result, 'GZ_00239')!
    expect(conflict.status).toBe('EXCLUDED')
    expect(conflict.conflicts.map(reason => reason.ruleId)).toContain('MENU_CONFLICT')
    expect(conflict.dishes[0].conflicts.map(reason => reason.ruleId)).toContain('EXCLUDE_COOKING_WINE')
    expect(view.matches).toEqual([])
    expect(view.pending).toEqual([])
    expect(result.matchedRestaurants.length).toBeGreaterThan(view.featured.length)
    expect(view.featured.filter(v => v.dishes.length && !v.matchedDishCount).map(v => v.restaurantId))
      .toEqual(['GZ_TOH_XIXINGJIA'])
    expect(findRestaurant(result, 'GZ_TOH_XIXINGJIA')).toMatchObject({ status: 'NEEDS_CONFIRMATION', pendingDishCount: 6 })
    const fish = findRestaurant(result, 'GZ_TOH_YAOBAI')!
    expect(fish.status).toBe('EXCLUDED')
    expect(fish.dishes[0].conflicts.map(c => c.ruleId)).toContain('EXCLUDE_COOKING_WINE')
    const yiboer = findRestaurant(result, 'GZ_TOH_YIBOER')!
    expect(yiboer).toMatchObject({ status: 'MATCHED', matchedDishCount: 2, pendingDishCount: 1, excludedDishCount: 1 })
    expect(yiboer.dishes.find(d => d.dish.nameZh === '新疆沙湾大盘鸡')?.conflicts.map(c => c.ruleId))
      .toContain('EXCLUDE_COOKING_WINE')
    const regional = tasteSections(result, 'CN', [])
    for (const key of ['featured', 'alternatives', 'matches', 'pending'] as const) {
      expect(regional[key].map(r => r.restaurantId).sort()).toEqual(view[key].map(r => r.restaurantId).sort())
    }
    const tagged = result.matchedRestaurants.map(r => r === view.featured[0]
      ? { ...r, restaurant: { ...r.restaurant, cuisineCountries: ['MY'] } } : r)
    expect(tasteSections({ ...result, matchedRestaurants: tagged }, 'MY', []).featured).toHaveLength(view.featured.length)
  })
})
