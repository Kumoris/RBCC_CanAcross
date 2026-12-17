import { describe, expect, it, vi } from 'vitest'
import { mockCatalog as data } from '../data/mock'
import { checkEligibility } from '../eligibility/check'
import { users } from '../lib/guide'
import { sourceRank } from '../lib/matching'
import type { Catalog, MatchingResult } from '../matching/types'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import type { Answers } from '../profile/guide'
import { demoProfile } from '../profile/persona'
import { findRestaurant } from '../restaurant/presentation'
import { tasteOfHome } from '../taste-of-home/restaurantResults'
import { dishKey, discoverInput, pendingDishes, savedNeeds, visibleInput, type DishKey } from './adapter'
import { applyExtras, emptyFilters, filterDishes, orderDishes, shuffledOrder } from './discoverFilters'
import { applyRanking, createRankingSession, type Ranking } from './ranking'

const halal = '餐厅须有清真认证'
const asOf = '2026-12-17'
const check = (answers: Partial<Answers>, catalog: Catalog = data) =>
  checkEligibility(buildProfile({ ...fallbackInfo, country: 'MY', name: 'Never send this' },
    normalizeAnswers(answers)), { data: catalog, asOf })
const ids = (items: readonly DishKey[]) => items.map(i => i.dishId)
const peanut = { avoid: [halal], allergy: ['花生'] }

function compare(result: MatchingResult) {
  const input = discoverInput(result, data)
  const included = new Map(input.candidates.map(item => [dishKey(item), item]))
  const pending = new Map(pendingDishes(result).map(item => [dishKey(item), item]))
  for (const venue of [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]) {
    for (const dish of venue.dishes) {
      const key = dishKey({ restaurantId: venue.restaurantId, dishId: dish.dishId })
      const shown = included.get(key)
      if (dish.status === 'MATCHED') {
        expect(venue.status).toBe('MATCHED')
        expect(shown?.status).toBe(dish.status)
        expect(shown?.matchedRules).toEqual(dish.matchedRules)
      } else expect(shown).toBeUndefined()
      if (dish.status === 'NEEDS_CONFIRMATION') expect(pending.get(key)?.pendingChecks).toEqual(dish.pendingChecks)
      else expect(pending.has(key)).toBe(false)
    }
  }
  return input
}

describe('Discover uses the same venue and recipe evidence', () => {
  it.each(users)('compares every pair and rule for $name without equating final lists', user => {
    const { candidates } = compare(checkEligibility(demoProfile(user), { data, asOf }))
    const order = candidates.map(c => (c.confidence ? sourceRank[c.confidence] : 3) * 2 + Number(!c.dish.isGuangzhouClassic))
    expect(order).toEqual([...order].sort())
    expect(order.length).toBeGreaterThan(0)
  })

  it('keeps the four demo feeds distinct and preserves the original familiar comparison', () => {
    const feeds = users.map(user => discoverInput(checkEligibility(demoProfile(user), { data, asOf }), data))
    expect(new Set(feeds.map(input => ids(input.candidates).join())).size).toBe(4)
    const linh = feeds[users.findIndex(u => u.id === 'linh')]
    expect(linh.preferences.familiar[0]).toMatch(/bánh cuốn/i)
    expect(linh.candidates[0].dish.familiarComparisons?.some(c => c.text.includes('bánh cuốn'))).toBe(true)
  })

  it('keeps Indian candidates after a Malaysian home filter, and removes peanut oil on both pages', () => {
    const initial = check({ avoid: [halal] })
    expect(tasteOfHome(initial, 'MY')[0].matchedDishCount).toBe(2)
    expect(ids(compare(initial).candidates)).toContain('chicken')
    const result = check(peanut)
    const palm = tasteOfHome(result, 'MY', false, ['malaysian'])[0]
    expect(palm.matchedDishIds).toEqual(['douhua'])
    expect(palm.dishes.find(d => d.dishId === 'chicken')?.conflicts)
      .toContainEqual(expect.objectContaining({ ingredientPath: ['peanut_oil'] }))
    const input = compare(result)
    expect(ids(input.candidates).sort()).toEqual(['douhua', 'saffron-greens', 'saffron-sago'])
    expect(savedNeeds(result)).toMatchObject({ requireHalalMeat: true, allergens: ['peanut'], certifications: ['halal'] })
    expect(JSON.stringify(input)).not.toMatch(/Never send this|basicInfo|avatar|answers|updatedAt|restaurantMatching/)
    expect(input.candidates.every(i => i.dish.ingredients.every(ref => !!ref.ingredientId))).toBe(true)
    expect(input.candidates.find(c => c.dishId === 'saffron-greens')?.dish.ingredients[0]).toEqual({ ingredientId: 'bok_choy' })
    expect(input.candidates.find(c => c.dishId === 'douhua')?.dish.ingredients[0].source).toBeDefined()
  })

  it.each([{ validUntil: '2020-01-01' }, { restaurantId: 'other' }, { status: 'unknown' as const }])(
    'never passes a mismatched, expired or unknown certificate to ranking (%j)', change => {
      const copy = structuredClone(data)
      const venue = copy.restaurants.find(r => r.id === 'palm')!
      venue.certifications = { halal: { status: 'verified', ...change } }
      const result = check({ avoid: [halal] }, copy)
      expect(findRestaurant(result, 'palm')?.status).toBe('NEEDS_CONFIRMATION')
      expect(discoverInput(result, copy).candidates.some(i => i.restaurantId === 'palm')).toBe(false)
      expect(pendingDishes(result).some(i => i.restaurantId === 'palm')).toBe(true)
    })

  it('respects whole-venue diets, compound sauces, possible traces and shared fryers', () => {
    for (const veg of ['蛋奶素', '纯素']) {
      const result = check({ veg })
      expect(findRestaurant(result, 'pepper')?.status).toBe('EXCLUDED')
      expect(ids(compare(result).candidates)).not.toContain('pepper-greens')
    }
    const result = check({ allergy: ['花生', '虾蟹等甲壳类'] })
    const tide = findRestaurant(result, 'tide')!
    expect(tide.dishes[0].conflicts).toContainEqual(expect.objectContaining({
      ingredientPath: ['house_xo', 'xo_sauce', 'dried_shrimp'],
    }))
    expect(tide.dishes[1].conflicts).toContainEqual(expect.objectContaining({ possible: true }))
    expect(tide.dishes[1].conflicts).toContainEqual(expect.objectContaining({ ruleId: 'CROSS_CONTACT_FRYER' }))
    expect(compare(result).candidates.some(c => c.restaurantId === 'tide')).toBe(false)
  })

  it('omits missing and cross-venue raw joins and handles optional and mixed ingredient fields', () => {
    const result = check(peanut)
    const copy = structuredClone(data)
    copy.dishes.find(d => d.id === 'douhua')!.restaurantId = 'wrong'
    copy.dishes.find(d => d.id === 'saffron-sago')!.ingredients = undefined
    copy.dishes.find(d => d.id === 'saffron-greens')!.ingredients = ['salt', { ingredientId: 'cumin' }]
    copy.restaurants.find(r => r.id === 'saffron')!.cuisineTags = [' Indian ']
    const input = discoverInput(result, copy)
    expect(visibleInput(input, ['indian']).candidates).toHaveLength(2)
    expect(ids(input.candidates)).not.toContain('douhua')
    expect(input.candidates.find(d => d.dishId === 'saffron-sago')?.dish.ingredients).toEqual([])
    expect(input.candidates.find(d => d.dishId === 'saffron-greens')?.dish.ingredients)
      .toEqual([{ ingredientId: 'salt' }, { ingredientId: 'cumin' }])
  })
})

describe('Independent filters and guarded ranking', () => {
  it('keeps the main branch category filter and Shuffle inside the verified candidate set', () => {
    const result = check(peanut)
    const { candidates } = discoverInput(result, data)
    const snacks = filterDishes(candidates, { ...emptyFilters, Category: ['Snacks'] })
    expect(ids(snacks)).toEqual(['douhua', 'saffron-sago'])
    const order = shuffledOrder(candidates, 'surprise', snacks)
    expect(ids(orderDishes(snacks, order))).toEqual(['saffron-sago', 'douhua'])
    expect(ids(candidates)).toEqual(['douhua', 'saffron-greens', 'saffron-sago'])
    expect(tasteOfHome(result, 'MY')[0].matchedDishIds).toEqual(['douhua'])
  })

  it('applies temporary exclusions to compound ingredients, traces and incomplete menus', () => {
    const ingredients = new Map(data.ingredients.map(item => [item.id, item]))
    const dish = { id: 'test', nameEn: 'Test', nameZh: '测试', restaurantId: 'fixture', ingredients: ['ginger'] }
    const rows = [
      { dish }, { dish: { ...dish, sauces: ['house_xo'] } }, { dish: { ...dish, mayContain: ['lard'] } },
      { dish: { ...dish, ingredients: [{ ingredientId: 'beef' }] } },
      { dish: { ...dish, ingredients: undefined } }, { dish: { ...dish, broth: ['unlisted'] } },
    ]
    expect(filterDishes(rows, { ...emptyFilters, Flavour: ['Ginger'] })).toHaveLength(4)
    expect(applyExtras(rows, ['pork', 'seafood', 'beef'], ingredients)).toEqual([{ dish }])
    expect(applyExtras(rows, [], ingredients)).toHaveLength(6)
  })

  it('sorts only selected home venues and keeps unscored dishes in their Discover order', () => {
    const result = check(peanut)
    const input = discoverInput(result, data)
    expect(result.matchedRestaurants.map(v => v.restaurantId)).toEqual(['palm', 'saffron'])
    expect(tasteOfHome(result, '').map(v => v.restaurantId)).toEqual(['saffron', 'palm'])
    expect(result.matchedRestaurants.map(v => v.restaurantId)).toEqual(['palm', 'saffron'])
    expect(ids(input.candidates)).toEqual(['douhua', 'saffron-greens', 'saffron-sago'])
    expect(ids(applyRanking(result, input, { scores: [] }))).toEqual(ids(input.candidates))
    const one = { restaurantId: 'saffron', dishId: 'saffron-sago', score: 1 }
    expect(ids(applyRanking(result, input, { scores: [one] }))).toEqual(['saffron-sago', 'douhua', 'saffron-greens'])
  })

  it('allows session filters to narrow only and isolates their mutations and order from the home page', () => {
    const result = check(peanut)
    const original = structuredClone(result)
    const input = discoverInput(result, data)
    const visible = visibleInput(input, ['indian'], rows => {
      // Stand-in for a combination of category, flavour, method and extra restrictions.
      const selected = rows.filter(c => c.dish.nameEn.includes('Greens')
        && c.dish.ingredients.some(i => i.ingredientId === 'cumin')
        && c.dish.cookingMethods?.includes('stir_fry')
        && !c.dish.ingredients.some(i => i.ingredientId === 'mango'))
      rows[0].dish.ingredients.length = 0
      return [...selected, { restaurantId: 'palm', dishId: 'chicken' }, { restaurantId: 'palm', dishId: 'douhua' }]
    })
    expect(ids(visible.candidates)).toEqual(['saffron-greens'])
    expect(visible.candidates[0].dish.ingredients.length).toBeGreaterThan(0)
    const reversed = applyRanking(result, input, { order: [...input.candidates].reverse() })
    expect(ids(reversed)).toEqual(ids(input.candidates).reverse())
    expect(result).toEqual(original)
    expect(tasteOfHome(result, 'MY')[0].matchedDishCount).toBe(1)
  })

  it('rejects blocked, pending, stale, duplicated and non-finite scores and rechecks the visible subset', () => {
    const result = check(peanut)
    const input = discoverInput(result, data)
    const visible = visibleInput(input, ['indian'])
    const keys = [
      ['palm', 'chicken'], ['lotus', 'fish'], ['palm', 'saffron-sago'], ['nowhere', 'missing'],
      ['palm', 'douhua'], ['saffron', 'saffron-sago'], ['saffron', 'saffron-sago'],
    ].map(([restaurantId, dishId]) => ({ restaurantId, dishId }))
    const scores = keys.map((key, index) => ({ ...key, score: 999 - index }))
    scores.push({ restaurantId: 'saffron', dishId: 'saffron-greens', score: Infinity })
    scores.push({ restaurantId: 'saffron', dishId: 'saffron-greens', score: NaN })
    for (const order of [{ scores }, { order: keys }]) {
      expect(ids(applyRanking(result, visible, order))).toEqual(['saffron-sago', 'saffron-greens'])
    }
    const stale = discoverInput(check({ avoid: [halal] }), data)
    expect(ids(applyRanking(result, stale, { scores }))).not.toContain('chicken')
  })

  it('skips a ranker for an empty result or visible set and never supplies a fallback menu', async () => {
    const session = createRankingSession()
    const rank = vi.fn(() => ({ scores: [] }))
    for (const result of [check({}), check({ allergyUncertain: true }), check(peanut)]) {
      const input = visibleInput(discoverInput(result, data), ['missing'])
      expect(await session.run(result, input, rank)).toEqual([])
    }
    expect(rank).not.toHaveBeenCalled()
  })

  it('discards late user, preference or filter responses and shields the input from the ranker', async () => {
    const session = createRankingSession()
    const result = check(peanut)
    const input = discoverInput(result, data)
    const original = structuredClone(input)
    let finish!: (value: Ranking) => void
    const old = session.run(result, input, payload => {
      payload.candidates.length = 0
      payload.preferences.flavors.push('private edit')
      return new Promise<Ranking>(done => { finish = done })
    })
    const next = check({ veg: '纯素', taste: ['尝鲜'] })
    const current = await session.run(next, discoverInput(next, data), payload => {
      expect(payload.preferences.explore).toBe(true)
      return { order: [...payload.candidates].reverse() }
    })
    finish({ scores: [] })
    expect(await old).toBeUndefined()
    expect(input).toEqual(original)
    expect(current?.length).toBeGreaterThan(0)
    const pending = session.run(result, input, () => ({ order: [] }))
    session.invalidate()
    expect(await pending).toBeUndefined()
  })
})
