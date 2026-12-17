import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { catalog } from '../../data/catalog'
import { checkEligibility } from '../../eligibility/check'
import { tasteOfHome } from '../../taste-of-home/restaurantResults'
import { matchRestaurants, type Certification, type MatchingResult, type Restaurant } from '../../matching'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import type { Answers } from '../../profile/guide'
import { users } from '../../lib/guide'
import { effectiveProfile } from '../../profile/persona'
import { communicationData } from '../communication'
import { findRestaurant, reasons } from '../presentation'
import { pathText, Recipe } from '../MenuItemDetails'
import { RestaurantDetails } from '../RestaurantDetails'
import { certificationText } from '../RestaurantFacts'
import { mapSearch } from '../RestaurantLocation'

const day = '2026-12-17'
const halal = '餐厅须有清真认证'
const kosher = '餐厅须有犹太洁食认证'
const profile = (input: Partial<Answers>) => buildProfile(fallbackInfo, normalizeAnswers(input))
function run(input: Partial<Answers>) {
  const personal = profile(input)
  return checkEligibility(personal, { asOf: day })
}
function page(result: MatchingResult, id: string, zh = false) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={['/restaurants/' + encodeURIComponent(id)]}>
    <Routes><Route path="/restaurants/:restaurantId" element={
      <RestaurantDetails zh={zh} result={result} userId="mine" day={day} back={() => {}} switchLanguage={() => {}} />
    } /></Routes>
  </MemoryRouter>)
}

describe('Restaurant details route', () => {
  it('reuses the restaurant from the list, with language-aware names and real counts', () => {
    const result = run({ avoid: [halal], allergy: ['花生'] })
    const venue = findRestaurant(result, 'palm')!
    expect(venue).toBe(tasteOfHome(result, 'MY')[0])
    const en = page(result, 'palm')
    expect(en).toMatch(/<h1[^>]*>Palm &amp; Spice<\/h1>/)
    expect(en).toContain('Matches your preferences')
    expect(en).toContain('1 dish matches your requirements.')
    expect(en).toContain('data-item="douhua"')
    expect(en).not.toContain('data-item="chicken"')
    expect(en).not.toContain('amap.com')
    const zh = page(result, 'palm', true)
    expect(zh).toMatch(/<h1[^>]*>棕榈香厨<\/h1>/)
    expect(zh).toContain('该门店的清真认证已核实。')
    expect(zh).toContain('符合当前饮食要求')
    expect(zh).toContain('Mock')
  })

  it('distinguishes an unanswered questionnaire from explicit unrestricted dining', () => {
    const browse = page(run({}), 'palm', true)
    expect(browse).toContain('当前仅供浏览，尚未核对您的饮食要求。')
    expect(browse).toContain('href="/settings"')
    expect(browse).not.toContain('rd-groups')
    expect(browse).not.toContain('符合条件')
    expect(page(run({ completed: ['diet'] }), 'palm')).toContain('No dietary restrictions selected.')
  })

  it('shows the pending group first when a venue certificate is unknown', () => {
    const result = run({ avoid: [kosher] })
    const en = page(result, 'palm')
    expect(en).toContain('Confirmation needed')
    expect(en).toContain('Confirm current kosher certification')
    expect(en).toMatch(/data-match="NEEDS_CONFIRMATION" aria-pressed="true"/)
    expect(en.match(/data-item=/g)).toHaveLength(2)
    expect(page(result, 'palm', true)).toContain('部分信息需要核实')
  })

  it('keeps an excluded branch excluded on direct visits, even with recipes on file', () => {
    const result = run({ avoid: [halal] })
    const en = page(result, 'jade')
    expect(en).toContain('Dietary conflicts found')
    expect(en).toContain('This branch has no halal certification.')
    expect(en).not.toContain('data-item=')
    expect(en).toContain('No recorded dishes match')
    expect(page(result, 'jade', true)).toContain('存在饮食要求冲突')
    expect(findRestaurant(result, 'jade')!.dishes.every(d => d.status === 'EXCLUDED')).toBe(true)
  })

  it('differentiates missing listings, missing menus and all-conflicting menus', () => {
    expect(page(run({}), 'unknown')).toContain('Restaurant not found')
    const noMenu = page(run({ avoid: [halal] }), 'mist')
    expect(noMenu).toContain('menu is not yet available')
    expect(noMenu).not.toContain('rd-groups')
    const conflict = page(run({ allergy: ['牛奶'], veg: '蛋奶素' }), 'willow')
    expect(conflict).toContain('Every recorded dish conflicts')
    expect(conflict).not.toContain('data-item=')
  })

  it('uses only the current persona and keeps temporary filters outside the saved profile', () => {
    const personal = profile({ avoid: [kosher] })
    const saved = structuredClone(personal)
    const states = Object.fromEntries(users.map(user => [user.id,
      findRestaurant(checkEligibility(effectiveProfile(user, personal), { asOf: day }), 'palm')?.status]))
    expect(states).toEqual({ amir: 'MATCHED', maya: 'EXCLUDED', linh: 'MATCHED', alex: 'MATCHED' })
    const result = checkEligibility(personal, { asOf: day })
    expect(tasteOfHome(result, '', true, ['indian']).map(r => r.restaurantId)).not.toContain('palm')
    expect(page(result, 'palm')).toContain('Confirm current kosher certification')
    expect(page(result, 'palm')).not.toContain('does not serve any selected cuisine')
    const explicit = checkEligibility({ ...personal, restaurantMatching: {
      ...personal.restaurantMatching, requiredCuisines: ['indian'],
    } }, { asOf: day })
    expect(page(explicit, 'palm')).toContain('does not serve any selected cuisine')
    expect(personal).toEqual(saved)
  })

  it('renders the actual evidence for vegetarian and combined vegan requirements', () => {
    expect(page(run({ veg: '蛋奶素' }), 'willow')).toContain('meets your vegetarian-only requirement')
    const result = run({ veg: '纯素', allergy: ['花生'], avoid: [kosher, halal] })
    const venue = findRestaurant(result, 'saffron')!
    expect(venue.matchedDishCount).toBe(2)
    const en = page(result, 'saffron')
    expect(en).toContain('vegan-only requirement')
    expect(en).toContain('verified kosher certification')
    expect(en).toContain('verified halal certification')
    for (const item of [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]) {
      for (const [status, count] of [['MATCHED', item.matchedDishCount], ['NEEDS_CONFIRMATION', item.pendingDishCount],
        ['EXCLUDED', item.excludedDishCount]] as const) {
        expect(item.dishes.filter(d => d.status === status)).toHaveLength(count)
      }
    }
  })
})

describe('Evidence, ingredients and communication data', () => {
  const venue: Restaurant = { id: 'new branch', nameEn: 'Branch', nameZh: '分店' }
  it.each<[Certification, string, string]>([
    [{ status: 'verified', validUntil: day }, 'Verified', 'MATCHED'],
    [{ status: 'verified', validUntil: '2026-12-16' }, 'Expired or dates unconfirmed', 'NEEDS_CONFIRMATION'],
    [{ status: 'verified', validFrom: '2027-01-01' }, 'Expired or dates unconfirmed', 'NEEDS_CONFIRMATION'],
    [{ status: 'verified', restaurantId: 'different' }, 'Branch not confirmed', 'NEEDS_CONFIRMATION'],
    [{ status: 'not_certified' }, 'Not certified', 'EXCLUDED'],
    [{ status: 'unknown' }, 'Unknown', 'NEEDS_CONFIRMATION'],
  ])('uses the same branch and validity check as the engine for %j', (cert, label, status) => {
    const result = matchRestaurants(profile({ avoid: [halal] }), [{ ...venue, certifications: { halal: cert } }],
      [{ ...catalog.dishes[0], restaurantId: venue.id }], catalog.ingredients, { asOf: day })
    expect(certificationText(cert, venue.id, day, false)).toBe(label)
    expect(findRestaurant(result, venue.id)?.status).toBe(status)
    expect(page(result, venue.id)).toContain(label)
  })

  it('uses safe fallbacks for new restaurants and only displays supplied optional fields', () => {
    const result = matchRestaurants(profile({}), [venue], [], [])
    const html = page(result, venue.id)
    expect(html).toContain('rd-fallback')
    expect(html).toContain('Street address not listed')
    expect(html).not.toContain('¥')
    expect(html).not.toContain('amap.com')
    const next = matchRestaurants(profile({}), [{ ...venue, openingHours: '09–15', phone: 'test phone' }],
      [{ ...venue, id: 'dish', restaurantId: venue.id, price: '¥8' }], [])
    expect(page(next, venue.id)).toMatch(/09–15.*test phone.*¥8/)
  })

  it('never creates directions for mock, unverified or blank addresses', () => {
    const address = '广州 测试 & 地址 #1'
    expect(mapSearch({ ...venue, address })).toBeUndefined()
    expect(mapSearch({ ...venue, address, addressVerified: true, mock: true })).toBeUndefined()
    expect(mapSearch({ ...venue, address: '   ', addressVerified: true })).toBeUndefined()
    const link = new URL(mapSearch({ ...venue, address, addressVerified: true })!)
    expect(link.origin).toBe('https://uri.amap.com')
    expect(link.searchParams.get('keyword')).toBe(address)
    expect(link.searchParams.get('city')).toBe('广州')
    expect(link.searchParams.has('position')).toBe(false)
  })

  it('traces nested sauces into the allergen, with distinct possible ingredients and sources', () => {
    const tide = findRestaurant(run({ allergy: ['虾蟹等甲壳类'] }), 'tide')!
    const fish = tide.dishes.find(d => d.dishId === 'tide-fish')!
    const check = fish.conflicts.find(c => c.ingredientId === 'dried_shrimp')!
    expect(pathText(check, true)).toBe('秘制 XO 酱 → XO酱 → 虾米 → 甲壳类过敏原')
    expect(pathText(check, false)).toMatch(/dried shrimp → crustacean allergen/i)
    const rice = tide.dishes.find(d => d.dishId === 'tide-rice')!
    const html = renderToStaticMarkup(<Recipe dish={{ ...rice.dish, broth: ['ginger'], allergens: ['egg'] }} zh={false} />)
    expect(html).toMatch(/Cooking oil.*Broth.*Declared allergens.*May contain.*peanut.*Optional garnish/)
    expect(reasons({ ...fish, conflicts: [...fish.conflicts, check] }, true)).toEqual(reasons(fish, true))
  })

  it('passes explicit requirements and bilingual questions without exposing identity or mutating the result', () => {
    const result = run({ avoid: [kosher], allergy: ['花生'] })
    const palm = findRestaurant(result, 'palm')!
    const item = palm.dishes.find(d => d.dishId === 'chicken')!
    const data = communicationData(palm, result.criteria, item)
    expect(data.restaurant.nameZh).toBe('棕榈香厨')
    expect(data.dish?.nameZh).toBe('豉油鸡')
    expect(data.allergens).toEqual(['peanut'])
    expect(data.requirements.requiredCertifications).toEqual(['kosher'])
    expect(data.questions.some(q => q.zh.includes('油锅') && q.en.includes('fryer'))).toBe(true)
    expect(data.pendingChecks).toEqual(item.pendingChecks)
    expect(data).not.toHaveProperty('basicInfo')
    data.pendingChecks.length = 0
    expect(item.pendingChecks.length).toBeGreaterThan(0)
  })
})
