import { beforeAll, describe, expect, it, vi } from 'vitest'
import catalogAPI from '../../../backend/catalogStore.cjs'
import projection from '../../../backend/tasteCatalog.cjs'
import { checkEligibility } from '../../eligibility/check'
import { users } from '../../lib/guide'
import { normalizeProfile, type Catalog } from '../../matching'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { demoProfile } from '../../profile/persona'
import { findRestaurant } from '../../restaurant/presentation'
import { communicationData } from '../../restaurant/communication'
import { branchCatalog, tasteProfile, type GuangzhouSource } from '../guangzhou'
import { forStaff, isRecipeMatch, recipePreview } from '../recipePreview'
import { groupBranches, tasteOfHome, tasteSections } from '../restaurantResults'

const store = new catalogAPI.CatalogStore()
let source: GuangzhouSource
let data: Catalog
const profile = (answers: Record<string, unknown>) => buildProfile(fallbackInfo, normalizeAnswers(answers))
beforeAll(async () => {
  await store.ensureLoaded()
  const venues = vi.spyOn(store, 'queryVenues')
  const dishes = vi.spyOn(store, 'queryDishes')
  source = JSON.parse(JSON.stringify(projection.buildTasteCatalog(store)))
  data = branchCatalog(source)
  expect(venues).not.toHaveBeenCalled()
  expect(dishes).not.toHaveBeenCalled()
})

describe('Taste of Home · Guangzhou catalog', () => {
  it('projects all active menus once without running Discover or requiring photos', () => {
    expect(data.restaurants).toHaveLength(1506)
    expect(source.recipes).toHaveLength(2388)
    expect(data.dishes.length).toBeGreaterThan(15000)
    expect(new Set(data.dishes.map(d => d.id)).size).toBe(data.dishes.length)
    expect(data.restaurants.every(r => r.id.startsWith('GZ_') && !r.mock)).toBe(true)
    expect(source.recipes.some(d => !d.image)).toBe(true)
    expect(data.dishes.every(d => d.ingredientStatus !== 'complete')).toBe(true)
    const keys = new Set(data.ingredients.map(i => i.id))
    const refs = source.recipes.flatMap(d => [...d.ingredients!, ...d.mayContain!, ...d.allergens!])
    expect([...new Set(refs)].filter(id => typeof id !== 'string' || !keys.has(id))).toEqual([])
    expect(() => branchCatalog({ ...source, recipes: [] })).toThrow('Incomplete')
  })

  it('collapses chains before pagination without dropping branches or changing their rank', () => {
    const result = recipePreview(checkEligibility(profile({ completed: ['diet'] }), { data }))
    const ranked = tasteOfHome(result, '')
    const groups = groupBranches(ranked)
    const firstByBrand = groups.map(group => ranked.indexOf(group.branches[0]))
    expect(firstByBrand).toEqual([...firstByBrand].sort((a, b) => a - b))
    expect(groups.flatMap(g => g.branches.map(b => b.restaurantId)).sort()).toEqual(ranked.map(b => b.restaurantId).sort())
    for (const brand of ['达美乐比萨', '肯德基', '尊宝比萨', '遇见小面']) {
      const original = ranked.filter(b => b.restaurant.nameZh.startsWith(brand))
      expect(original.length).toBeGreaterThan(24)
      const cards = groups.filter(g => g.nameZh === brand)
      expect(cards).toHaveLength(1)
      expect(cards[0].branches.map(b => b.restaurantId)).toEqual(original.map(b => b.restaurantId))
    }
    const pizza = groups.find(g => g.nameZh === '达美乐比萨')!
    expect(pizza.branches).toHaveLength(46)
    expect(pizza.branches[0]).toBe(ranked.find(b => b.restaurant.nameZh.startsWith('达美乐比萨')))
  })

  it('keeps real recipe evidence separate from branch verification and sign clues', () => {
    const result = checkEligibility(profile({ avoid: ['餐厅须有清真认证'] }), { data })
    expect(result.summary).toEqual({ total: 1506, matched: 0, pending: 972, excluded: 534 })
    expect(result.excludedRestaurants.every(v => v.restaurant.certifications?.halal?.status === 'not_certified')).toBe(true)
    const sign = result.pendingRestaurants.find(item => item.restaurant.certifications?.halal?.source === 'gz_signage')!
    expect(sign.pendingChecks.some(r => r.ruleId === 'HALAL_CERTIFICATION')).toBe(true)
    const excluded = findRestaurant(result, 'GZ_00143')!
    expect(excluded.status).toBe('EXCLUDED')
    expect(excluded.excludedDishCount).toBe(excluded.dishes.length)
    expect(sign.dishes.every(d => d.status === 'NEEDS_CONFIRMATION')).toBe(true)
    expect(sign.dishes[0].pendingChecks.some(r => r.ruleId === 'INGREDIENTS_INCOMPLETE')).toBe(true)
    expect(recipePreview(result).summary).toEqual(result.summary)
  })

  it('uses only explicit profile options and keeps conditional requirements pending', () => {
    const personal = profile({ religionTaboos: ['islam_no_pork', 'islam_zabiha_certified', 'hindu_no_beef'],
      allergy: ['花生'], avoid: ['餐厅须有犹太洁食认证'] })
    const original = structuredClone(personal)
    const criteria = normalizeProfile(tasteProfile(personal), data.ingredients)
    expect(criteria.excludedIngredients).toEqual(expect.arrayContaining(['pork', 'lard', 'pork_bone_broth', 'beef', 'beef_fat']))
    expect(criteria.requiredCertifications).toEqual(['kosher'])
    expect(criteria.unresolvedRestrictions).toHaveLength(1)
    expect(criteria.allergens).toEqual(['peanut'])
    expect(personal).toEqual(original)
  })

  it('preserves ingredient-specific evidence, possible ingredients and cross-contact checks', () => {
    const result = checkEligibility(profile({ allergy: ['花生'], other: 'shrimp' }), { data })
    expect(result.summary.excluded).toBeGreaterThan(0)
    const items = [...result.pendingRestaurants, ...result.excludedRestaurants].flatMap(v => v.dishes)
    expect(items.some(d => d.conflicts.some(c => c.ruleId === 'ALLERGEN_PEANUT' && c.possible))).toBe(true)
    expect(items.some(d => d.conflicts.some(c => c.ruleId === 'EXCLUDE_SHRIMP' && !c.possible))).toBe(true)
    expect(items.some(d => d.status === 'NEEDS_CONFIRMATION' && d.pendingChecks.some(c => c.ruleId === 'CROSS_CONTACT_FRYER'))).toBe(true)
    expect(items.some(d => d.status === 'MATCHED')).toBe(false)
  })

  it('retains every eligible vegetarian venue regardless of home region and respects manual cuisine filters', () => {
    const user = users.find(u => u.id === 'maya')!
    const result = checkEligibility(demoProfile(user), { data })
    expect(tasteSections(result, user.homeCountry, []).pending).toHaveLength(result.summary.pending)
    const alternatives = tasteSections(result, user.homeCountry, ['pure_vegetarian_venue']).pending
    expect(alternatives.length).toBeGreaterThan(0)
    expect(alternatives.every(r => r.restaurant.venueDietType === 'vegetarian')).toBe(true)
    expect(result.criteria.requiredVenueType).toBe('vegetarian')
    const preview = recipePreview(result)
    expect(preview.summary).toEqual({ total: 1506, matched: 8, pending: 1, excluded: 1497 })
    expect(tasteSections(preview, user.homeCountry, []).matches).toHaveLength(8)
    expect(tasteSections(preview, user.homeCountry, ['pure_vegetarian_venue']).matches).toHaveLength(8)
  })

  it('groups only recipes with evidence, keeps the raw results intact and counts menus consistently', () => {
    const strict = checkEligibility(profile({ completed: ['diet'] }), { data })
    const preview = recipePreview(strict)
    expect(strict.summary).toEqual({ total: 1506, matched: 0, pending: 1506, excluded: 0 })
    expect(preview.summary.total).toBe(1506)
    expect(preview.summary.excluded).toBe(0)
    expect(preview.summary.matched + preview.summary.pending).toBe(1506)
    expect(preview.pendingRestaurants.every(v => v.dishes.every(d => !d.dish.ingredients?.length))).toBe(true)
    expect(preview.matchedRestaurants.every(v => v.matchedDishCount > 0 && isRecipeMatch(v) &&
      v.matchedDishCount + v.pendingDishCount + v.excludedDishCount === v.dishes.length)).toBe(true)
    const sample = findRestaurant(preview, 'GZ_00143')!
    expect(sample.matchedDishIds).toEqual(sample.dishes.filter(d => d.status === 'MATCHED').map(d => d.dishId))
    expect(sample.pendingDishIds).toEqual(sample.dishes.filter(d => d.status === 'NEEDS_CONFIRMATION').map(d => d.dishId))
    expect(sample.dishes.every(d => d.dish.ingredientStatus === 'unknown')).toBe(true)
    expect(findRestaurant(strict, sample.restaurantId)?.matchedDishCount).toBe(0)
  })

  it('keeps recorded allergen conflicts excluded and carries kitchen checks to both staff cards', () => {
    const strict = checkEligibility(profile({ allergy: ['花生'] }), { data })
    const preview = recipePreview(strict)
    expect(preview.summary).toEqual({ total: 1506, matched: 972, pending: 52, excluded: 482 })
    expect(preview.excludedRestaurants).toBe(strict.excludedRestaurants)
    const venue = preview.matchedRestaurants.find(v => v.excludedDishCount > 0)!
    const original = findRestaurant(strict, venue.restaurantId)!
    expect(venue.excludedDishIds).toEqual(original.excludedDishIds)
    const dish = venue.dishes.find(isRecipeMatch)!
    expect(dish.conflicts).toEqual([])
    expect(dish.pendingChecks).toEqual([])
    expect(forStaff(dish).pendingChecks).toEqual(original.dishes.find(d => d.dishId === dish.dishId)?.pendingChecks)
    for (const context of [communicationData(forStaff(venue), preview.criteria),
      communicationData(forStaff(venue), preview.criteria, forStaff(dish))]) {
      expect(context.questions.map(q => q.ruleId)).toEqual(expect.arrayContaining([
        'INGREDIENTS_INCOMPLETE', 'CROSS_CONTACT_FRYER', 'CROSS_CONTACT_UTENSILS', 'CROSS_CONTACT_PREPARATION',
      ]))
    }
  })

  it('leaves missing menus, uncertain requirements, known cross-contact, and nonstandard recipes out of matches', () => {
    const restaurant = data.restaurants[0]
    const dish = data.dishes.find(d => d.restaurantId === restaurant.id && d.ingredients?.length)!
    const sample = { ingredients: data.ingredients, restaurants: [restaurant], dishes: [dish] }
    const noRestrictions = profile({ completed: ['diet'] })
    const browse = checkEligibility(profile({}), { data: sample })
    expect(recipePreview(browse)).toBe(browse)
    for (const answers of [{ allergyUncertain: true }, { other: 'avoid raw garlic only' }, { avoid: ['餐厅须有犹太洁食认证'] }]) {
      expect(recipePreview(checkEligibility(profile(answers), { data: sample })).summary.pending).toBe(1)
    }
    for (const dishes of [[], [{ ...dish, ingredientEvidence: undefined }], [{ ...dish, ingredients: ['missing_record'] }]]) {
      expect(recipePreview(checkEligibility(noRestrictions, { data: { ...sample, dishes } })).summary.pending).toBe(1)
    }
    const risk = checkEligibility(profile({ allergy: ['花生'] }), { data: {
      ...sample, dishes: [{ ...dish, ingredients: ['carrot'], mayContain: [], allergens: [], crossContact: { fryer: 'risk' } }],
    } })
    expect(recipePreview(risk).summary.excluded).toBe(1)
  })
})
