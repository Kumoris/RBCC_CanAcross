import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../../data/mock'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { blank, type Answers } from '../../profile/guide'
import { users } from '../../lib/guide'
import { effectiveProfile, myPersona } from '../../profile/persona'
import { checkEligibility } from '../../eligibility/check'
import { tasteOfHome } from '../../taste-of-home/restaurantResults'
import {
  applyScores, matchRestaurant, matchRestaurants, normalizeProfile, normalizeRestaurant, recommendationInput,
  type MatchingProfile, type MatchingResult, type Restaurant,
} from '..'

const { restaurants, dishes, ingredients } = mockCatalog
const halal = '餐厅须有清真认证'
const kosher = '餐厅须有犹太洁食认证'

function profile(answers: Partial<Answers>, requiredCuisines: string[] = []): MatchingProfile {
  const base = buildProfile(fallbackInfo, normalizeAnswers(answers), '2026-12-17T00:00:00.000Z')
  return { ...base, restaurantMatching: { ...base.restaurantMatching, requiredCuisines } }
}
const run = (p: MatchingProfile) => matchRestaurants(p, restaurants, dishes, ingredients)
const matches = (r: MatchingResult) => r.matchedRestaurants.map(v => v.restaurantId).sort()
const row = (r: MatchingResult, id: string) =>
  [...r.matchedRestaurants, ...r.pendingRestaurants, ...r.excludedRestaurants].find(v => v.restaurantId === id)!

describe('Venue evidence and intersections', () => {
  it('03 admits verified halal venues and rejects explicit negatives even on a pork-free dish', () => {
    const result = run(profile({ avoid: [halal] }))
    expect(matches(result)).toEqual(['palm', 'saffron'])
    expect(row(result, 'jade').conflicts[0].ruleId).toBe('HALAL_CERTIFICATION')
    expect(row(result, 'jade').excludedDishIds).toContain('rolls')
    expect(row(result, 'palm').matchedRules[0].evidenceSource).toBe('halalCertified')
  })
  it('04 only accepts verified kosher certification, regardless of recipe', () => {
    const result = run(profile({ avoid: [kosher] }))
    expect(matches(result)).toEqual(['saffron'])
    expect(row(result, 'marigold').status).toBe('EXCLUDED')
  })
  it('05 treats false or missing legacy flags as unknown, explicit certification takes precedence', () => {
    const result = run(profile({ avoid: [halal] }))
    expect(row(result, 'lotus').status).toBe('NEEDS_CONFIRMATION')
    expect(row(result, 'pearl').pendingChecks[0].ruleId).toBe('HALAL_CERTIFICATION')
    expect(normalizeRestaurant({ ...restaurants[1], certifications: { halal: { status: 'unknown' } } })
      .certifications.halal.status).toBe('unknown')
  })
  it('06 keeps kosher unknown separate and cannot promote any of its dishes', () => {
    const result = run(profile({ avoid: [kosher] }))
    expect(row(result, 'palm')).toMatchObject({ status: 'NEEDS_CONFIRMATION', pendingDishCount: 2, matchedDishCount: 0 })
    expect(row(result, 'palm').pendingChecks[0].ruleId).toBe('KOSHER_CERTIFICATION')
  })
  it('07 accepts only vegetarian and vegan venues, preserving unknowns', () => {
    const r = run(profile({ veg: '蛋奶素' }))
    expect(matches(r)).toEqual(['marigold', 'saffron', 'willow'])
    expect(row(r, 'mist').pendingChecks[0].ruleId).toBe('VEGETARIAN_VENUE')
  })
  it('08 restricts vegans to entire vegan venues and still checks the recipe', () => {
    const p = profile({ veg: '纯素' })
    const r = run(p)
    expect(matches(r)).toEqual(['saffron'])
    const { restaurant, dishes: menu } = row(r, 'saffron')
    const altered = { ...menu[0].dish, ingredients: ['honey'] }
    expect(matchRestaurants(p, [restaurant], [altered], ingredients).excludedRestaurants[0].excludedDishIds).toEqual([altered.id])
  })
  it('09 a vegetable dish cannot rescue a regular venue', () => {
    const r = run(profile({ avoid: ['吃素'] }))
    expect(row(r, 'pepper').excludedDishIds).toContain('pepper-greens')
    expect(row(r, 'pepper').conflicts[0].ruleId).toBe('VEGETARIAN_VENUE')
  })
  it('10 accepts any of the requested cuisines and requires evidence', () => {
    const india = ['marigold', 'pepper', 'saffron']
    expect(matches(run(profile({}, ['indian'])))).toEqual(india)
    const p = profile({}, ['indian', 'british'])
    expect(matches(run(p))).toEqual([...india, 'oak', 'willow'].sort())
    expect(matchRestaurant({ ...restaurants[0], cuisineTags: [] }, normalizeProfile(p)).status).toBe('NEEDS_CONFIRMATION')
  })
  it('12 intersects Indian cuisine with vegetarian venues', () => {
    expect(matches(run(profile({ veg: '蛋奶素' }, ['indian'])))).toEqual(['marigold', 'saffron'])
  })
  it('13 enforces Indian, vegetarian and kosher at once', () => {
    const r = run(profile({ veg: '蛋奶素', avoid: [kosher] }, ['indian']))
    expect(matches(r)).toEqual(['saffron'])
    expect(r.matchedRestaurants[0].matchedRules.map(v => v.ruleId)).toEqual([
      'KOSHER_CERTIFICATION', 'VEGETARIAN_VENUE', 'INDIAN_CUISINE', 'MENU_MATCH',
    ])
  })
  it('requires the right branch and an explicit day within any stated validity window', () => {
    const criteria = normalizeProfile(profile({ avoid: [halal] }))
    const inspect = (day?: string, restaurantId = 'jade') => {
      const r: Restaurant = { ...restaurants[0], certifications: { halal: {
        status: 'verified', restaurantId, validFrom: '2026-02-01', validUntil: '2026-02-28',
      } } }
      return matchRestaurant(r, criteria, day).status
    }
    expect(inspect('2026-02-01')).toBe('MATCHED')
    expect(inspect('2026-02-28')).toBe('MATCHED')
    for (const day of [undefined, '2026-01-31', '2026-03-01', '2026-02-30']) expect(inspect(day)).toBe('NEEDS_CONFIRMATION')
    expect(inspect('2026-02-01', 'saffron')).toBe('NEEDS_CONFIRMATION')
  })
  it('handles verified, missing and explicitly unmet kitchen requirements', () => {
    const result = run(profile({ avoid: ['肉类与乳制品分开'] }))
    expect(matches(result)).toEqual(['saffron'])
    expect(row(result, 'pepper').status).toBe('EXCLUDED')
    expect(row(result, 'palm').pendingChecks[0].ruleId).toBe('MEAT_DAIRY_SEPARATION')
  })
})

describe('Aggregation and handoff', () => {
  it('27 combines two certifications, cuisine, vegan venue, kitchen and allergy checks', () => {
    const p = profile({ avoid: [halal, kosher, '肉类与乳制品分开'], veg: '纯素', allergy: ['芒果'] }, ['indian'])
    const result = run(p)
    expect(result.summary).toEqual({ total: 14, matched: 1, pending: 0, excluded: 13 })
    expect(result.matchedRestaurants[0]).toMatchObject({
      matchedDishIds: ['saffron-greens'], excludedDishIds: ['saffron-sago'], pendingDishIds: [],
      matchedDishCount: 1, pendingDishCount: 0, excludedDishCount: 1,
    })
    expect(run(p)).toEqual(result)
  })
  it('28 never relaxes filters if no venue qualifies', () => {
    const r = run(profile({ veg: '纯素', avoid: [halal] }, ['british']))
    expect(r.summary).toEqual({ total: 14, matched: 0, pending: 0, excluded: 14 })
    expect(recommendationInput(r).candidates).toEqual([])
  })
  it('29 separates missing menus, incomplete recipes and known conflicts', () => {
    const r = run(profile({ allergy: ['牛奶'] }))
    expect(row(r, 'mist')).toMatchObject({ status: 'NEEDS_CONFIRMATION', dishes: [], pendingChecks: [{ ruleId: 'MENU_MISSING' }] })
    expect(row(r, 'pearl').pendingChecks[0].ruleId).toBe('INGREDIENTS_INCOMPLETE')
    expect(row(r, 'marigold').conflicts[0].ruleId).toBe('MENU_CONFLICT')
    expect(row(r, 'marigold').excludedDishCount).toBe(1)
  })
  it('31 never copies demo choices to My profile or vice versa', () => {
    const p = profile({ allergy: ['芒果'], avoid: [kosher] })
    const original = JSON.stringify(p)
    for (const user of users) {
      expect(checkEligibility(effectiveProfile(user, p), { data: mockCatalog }))
        .toEqual(checkEligibility(effectiveProfile(user, blank()), { data: mockCatalog }))
    }
    expect(JSON.stringify(p)).toBe(original)
    expect(checkEligibility(effectiveProfile(myPersona(p), p), { data: mockCatalog })).toEqual(run(p))
  })
  it('32 only reorders current candidates, rejecting stale, cross-venue, pending and excluded IDs', () => {
    const p = profile({ allergy: ['花生'], avoid: [halal], taste: ['熟悉的菜', '尝鲜'], familiar: ['Gyoza'] })
    const r = run(p)
    const payload = recommendationInput(r)
    expect(payload.preferences).toMatchObject({ familiar: ['Gyoza'], explore: true })
    expect(JSON.stringify(payload)).not.toMatch(/basicInfo|answers|peanut|allergy/)
    payload.candidates[0].dishId = 'chicken'
    const order = applyScores(r, [
      { restaurantId: 'palm', dishId: 'chicken', score: 999 },
      { restaurantId: 'lotus', dishId: 'fish', score: 1000 },
      { restaurantId: 'saffron', dishId: 'douhua', score: 850 },
      { restaurantId: 'palm', dishId: 'douhua', score: 2 },
      { restaurantId: 'saffron', dishId: 'saffron-greens', score: 7 },
    ])
    expect(order.map(c => c.dishId)).toEqual(['saffron-greens', 'douhua', 'saffron-sago'])
    expect(order.every(c => c.status === 'MATCHED' && c.matchedRules.length > 0)).toBe(true)
  })
  it('33 filters the home list by region without losing excluded and pending evidence', () => {
    const r = run(profile({ avoid: [halal], allergy: ['花生'] }))
    expect(tasteOfHome(r, '').flatMap(x => x.matchedDishIds).sort()).toEqual(['douhua', 'saffron-greens', 'saffron-sago'])
    expect(tasteOfHome(r, 'MY').map(x => x.restaurantId)).toEqual(['palm'])
    expect(r.matchedRestaurants.flatMap(x => x.matchedDishIds)).not.toContain('chicken')
    expect(row(r, 'palm').excludedDishIds).toContain('chicken')
    expect(tasteOfHome(r, '', true).length).toBeGreaterThan(0)
    expect(tasteOfHome(r, '', true).every(x => x.status === 'NEEDS_CONFIRMATION')).toBe(true)
  })
  it('keeps skipped and uncertain profiles out of personalized ranking', () => {
    for (const p of [blank(), profile({ allergyUncertain: true }), profile({ other: '有些香料需要询问' })]) {
      const r = run(p)
      expect(r.matchedRestaurants).toHaveLength(0)
      expect(recommendationInput(r).candidates).toHaveLength(0)
      expect(tasteOfHome(r, '', true).flatMap(v => v.pendingDishIds)).toHaveLength(dishes.length)
      expect(r.pendingRestaurants.flatMap(x => x.dishes)).toHaveLength(dishes.length)
    }
  })
  it('deduplicates identical input rows and surfaces conflicting identifiers', () => {
    const r = restaurants[0]
    const dish = dishes[0]
    const p = profile({ completed: ['diet'] })
    const once = matchRestaurants(p, [r, r], [dish, dish], ingredients)
    expect(once.summary.total).toBe(1)
    expect(once.matchedRestaurants[0].matchedDishIds).toEqual(['rolls'])
    expect(() => matchRestaurants(p, [r, { ...r, nameEn: 'Other branch' }], [], [])).toThrow(/Conflicting restaurant/)
  })
})

describe('Catalog evidence boundaries', () => {
  it('requires recipe completeness even on a certification-only search', () => {
    const p = profile({ avoid: [halal] })
    const dish = { ...dishes.find(d => d.id === 'chicken')!, ingredientStatus: undefined }
    const result = matchRestaurants(p, restaurants.filter(r => r.id === dish.restaurantId), [dish], ingredients)
    expect(result.pendingRestaurants[0].pendingChecks[0].ruleId).toBe('INGREDIENTS_INCOMPLETE')
  })

  it('flags a recipe that contradicts a required vegan-only venue even if the user eats eggs', () => {
    const p = profile({ veg: '蛋奶素', vegExtra: ['必须是纯素餐厅'] })
    const dish = { ...dishes.find(d => d.id === 'saffron-greens')!, ingredients: ['egg'] }
    const result = matchRestaurants(p, restaurants.filter(r => r.id === dish.restaurantId), [dish], ingredients)
    expect(result.pendingRestaurants[0].pendingChecks[0].ruleId).toBe('VEGAN_VENUE_RECIPE')
  })
})
