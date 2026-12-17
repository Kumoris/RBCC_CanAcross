import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { checkEligibility } from '../eligibility/check'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { parseSearchIntent } from './mockIntentParser'
import { searchCatalog, type SearchFilters } from './search'
import { intentFilters, searchProfile } from './searchIntent'

const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
const ingredients = new Map(catalog.ingredients.map(item => [item.id, item]))
const parse = async (query: string) => intentFilters((await parseSearchIntent(query))!)
function find(filters: SearchFilters, saved = profile) {
  const checked = checkEligibility(searchProfile(saved, filters.interpreted), { data: catalog })
  return searchCatalog(checked, ingredients, 'the visible sentence never matches', filters)
}

describe('Interpreted catalog search', () => {
  it('uses the extracted mango keyword, category and real dietary statuses', async () => {
    const filters = await parse('I want a mango dessert.')
    const hits = find(filters)
    expect(hits.dishes.matches.map(hit => hit.dishId)).toEqual(['saffron-sago'])
    expect(hits.dishes.pending.map(hit => hit.dishId)).toEqual(['mango'])
    const categoryOnly = find({ ...filters, interpreted: {} })
    expect(categoryOnly.dishes.matches.map(hit => hit.dishId)).toContain('douhua')
    expect(categoryOnly.dishes.matches.map(hit => hit.dishId)).not.toContain('rolls')
  })

  it('uses a venue classification for nearby vegetarian discovery and removes only distance', async () => {
    const filters = await parse('帮我找附近的素食餐厅。')
    const nearby = find(filters).restaurants.matches
    expect(nearby.map(hit => hit.restaurantId)).toEqual(['saffron'])
    expect(nearby[0].matchedRules.some(rule => rule.ruleType === 'certification')).toBe(false)
    expect(find({ ...filters, interpreted: {} }).restaurants.matches.map(hit => hit.restaurantId).sort())
      .toEqual(['marigold', 'saffron', 'willow'])
  })

  it('combines saved and temporary checks without modifying or weakening the profile', async () => {
    const saved = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['花生'], avoid: ['不吃牛肉'] }))
    const original = structuredClone(saved)
    const filters = await parse('I want light Cantonese food without pork within 3 km.')
    const combined = checkEligibility(searchProfile(saved, filters.interpreted))
    expect(combined.criteria).toMatchObject({
      allergens: ['peanut'], excludedIngredients: ['beef'], excludedIngredientGroups: ['pork_origin'],
    })
    const all = [...combined.matchedRestaurants, ...combined.pendingRestaurants, ...combined.excludedRestaurants]
    const conflicts = all.flatMap(venue => venue.excludedDishIds)
    expect(conflicts).toEqual(expect.arrayContaining(['pork-buns', 'har-gow', 'chow-fun', 'chicken']))
    const repeated = searchProfile(saved, { additionalAllergens: ['花生'], extras: ['beef'] })
    expect(checkEligibility(repeated).criteria).toEqual(checkEligibility(saved).criteria)
    expect(searchProfile(saved, {})).toBe(saved)
    expect(saved).toEqual(original)
  })

  it('preserves stricter venue rules, vegetarian details and unresolved allergy checks', async () => {
    const saved = buildProfile(fallbackInfo, normalizeAnswers({
      avoid: ['餐厅须有清真认证'], veg: '纯素', vegExtra: ['避开葱蒜等五辛'], allergyUncertain: true,
    }))
    const filters = await parse("I want something sweet and not spicy, but I'm allergic to peanuts.")
    const result = checkEligibility(searchProfile(saved, filters.interpreted))
    expect(result.criteria).toMatchObject({ requiredCertifications: ['halal'], requiredVenueType: 'vegan',
      allergens: ['peanut'], uncertainAllergens: true })
    expect(result.criteria.excludedIngredientGroups).toContain('allium')
    expect(result.matchedRestaurants).toHaveLength(0)
    expect(result.excludedRestaurants.map(hit => hit.restaurantId)).toContain('tide')
  })

  it('keeps conditions active on an empty residual keyword and narrows by distance and cuisine', async () => {
    const filters = await parse('我想吃三公里以内清淡的广东菜，不吃猪肉。')
    const nearby = find(filters).dishes
    expect(nearby.matches.map(hit => hit.dishId)).toContain('douhua')
    expect(nearby.matches.map(hit => hit.dishId)).not.toContain('rolls')
    const distant = find({ ...filters, interpreted: { ...filters.interpreted, radiusKm: undefined } }).dishes
    expect(distant.matches.map(hit => hit.dishId)).toContain('rolls')
    expect(distant.matches.map(hit => hit.dishId)).not.toContain('saffron-sago')
    expect(find(await parse('我想吃广东小吃，不吃牛肉。')).dishes.matches.map(hit => hit.dishId)).toContain('rolls')
  })

  it('filters spice using nested ingredients and never invents missing cuisine listings', async () => {
    const filters = await parse('Find me a spicy Sichuan restaurant.')
    expect(find(filters).restaurants.matches).toEqual([])
    const spicy = find({ ...filters, cuisines: [] })
    expect(spicy.dishes.matches.map(hit => hit.dishId)).toContain('tide-fish')
    expect(spicy.restaurants.matches.map(hit => hit.restaurantId)).toContain('tide')
    expect(find(await parse('I want Japanese food within 5 km.')).restaurants.matches).toEqual([])
    const sweet = find(await parse('Something sweet and not spicy.'))
    expect(sweet.dishes.matches.map(hit => hit.dishId)).toContain('douhua')
  })
})
