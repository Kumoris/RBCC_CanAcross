import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../../data/mock'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { matchDish, normalizeProfile, type Dish, type Ingredient, type Restaurant } from '..'

const { ingredients, restaurants, dishes } = mockCatalog
const index = new Map(ingredients.map(item => [item.id, item]))
const criteria = (a: Partial<ReturnType<typeof normalizeAnswers>>) =>
  normalizeProfile(buildProfile(fallbackInfo, normalizeAnswers(a)), ingredients)
const peanut = criteria({ allergy: ['花生'] })
const venue = restaurants.find(r => r.id === 'saffron')!
const rice: Dish = {
  mock: true, id: 'plain', restaurantId: venue.id, nameEn: 'Rice', nameZh: '米饭',
  ingredients: ['rice'], ingredientStatus: 'complete', ingredientEvidence: '[Mock] menu',
}

function check(c: ReturnType<typeof criteria>, changes: Partial<Dish> = {}, restaurant: Restaurant = venue) {
  return matchDish({ ...rice, ...changes }, c, index, restaurant)
}

describe('Dish-level checks', () => {
  it('14 excludes peanuts with the listed path and evidence, even if a kitchen check is missing', () => {
    const result = check(peanut, { ingredients: [{ ingredientId: 'peanut', source: 'merchant_confirmed' }],
      crossContact: { utensils: 'unknown' } })
    expect(result.status).toBe('EXCLUDED')
    expect(result.conflicts[0]).toMatchObject({ ruleType: 'allergen', ingredientPath: ['peanut'],
      evidenceSource: 'merchant_confirmed', possible: false })
    expect(result.pendingChecks[0].ruleId).toBe('CROSS_CONTACT_UTENSILS')
  })

  it('15 detects peanut oil in a separately recorded cooking oil', () => {
    const result = check(peanut, { cookingOil: ['peanut_oil'] })
    expect(result.conflicts[0]).toMatchObject({ ruleId: 'ALLERGEN_PEANUT', ingredientId: 'peanut_oil' })
    expect(result.conflicts[0].messageZh).toContain('花生油')
    expect(result.conflicts[0].messageEn).toContain('peanut oil')
  })

  it('16 milk allergy still excludes dairy for a lacto-ovo vegetarian', () => {
    const c = criteria({ veg: '蛋奶素', allergy: ['牛奶'] })
    for (const food of ['milk', 'butter']) {
      expect(check(c, { ingredients: [food] }).status).toBe('EXCLUDED')
    }
    expect(check(c, { ingredients: ['egg', 'coconut_milk'] }).status).toBe('MATCHED')
  })

  it('17 finds a mollusc in a compound chicken sauce', () => {
    const c = criteria({ allergy: ['贝类等软体动物'] })
    const result = check(c, { compoundIngredients: ['maodou_chicken_sauce'] })
    expect(result.conflicts).toContainEqual(expect.objectContaining({ ruleId: 'ALLERGEN_MOLLUSC',
      ingredientPath: ['maodou_chicken_sauce', 'oyster_sauce'] }))
  })

  it('18 applies only the selected pork derivatives', () => {
    const c = criteria({ avoid: ['不吃猪肉'], porkDetails: ['猪油', '猪骨汤'] })
    expect(check(c, { cookingOil: ['lard'] }).status).toBe('EXCLUDED')
    expect(check(c, { broth: ['pork_bone_broth'] }).status).toBe('EXCLUDED')
    expect(check(c, { ingredients: ['pork_gelatin'] }).status).toBe('MATCHED')
  })

  it('19 distinguishes pork meat from pork origin despite legacy broad tags', () => {
    const meat = criteria({ avoid: ['不吃猪肉'], porkDetails: ['只避开猪肉本身'] })
    const all = criteria({ avoid: ['不吃猪肉'], porkDetails: ['全部猪来源成分'] })
    expect(check(meat, { ingredients: ['pork'] }).status).toBe('EXCLUDED')
    for (const food of ['lard', 'pork_bone_broth', 'pork_skin_jelly', 'pork_gelatin']) {
      expect(check(meat, { ingredients: [food] }).status).toBe('MATCHED')
      expect(check(all, { ingredients: [food] }).status).toBe('EXCLUDED')
    }
  })

  it('20 checks alcohol and cooking wine even in seasonings', () => {
    const result = check(criteria({ avoid: ['不含酒精或料酒'] }), { sauces: ['shaoxing_wine'] })
    expect(result.conflicts.map(r => r.ruleId)).toEqual(['EXCLUDE_ALCOHOL', 'EXCLUDE_COOKING_WINE'])
  })

  it('21 reports the full nested path to dried shrimp', () => {
    const c = criteria({ allergy: ['虾蟹等甲壳类'] })
    const dish = dishes.find(d => d.id === 'tide-fish')!
    const result = matchDish(dish, c, index, restaurants.find(r => r.id === dish.restaurantId)!)
    expect(result.conflicts).toContainEqual(expect.objectContaining({ ruleId: 'ALLERGEN_CRUSTACEAN',
      ingredientPath: ['house_xo', 'xo_sauce', 'dried_shrimp'] }))
  })

  it('22 reports cycles and missing records without suppressing other branches', () => {
    const catalog = new Map<string, Ingredient>(index)
    catalog.set('a', { id: 'a', nameEn: 'A', nameZh: '甲', tags: [], components: ['b', 'missing'] })
    catalog.set('b', { id: 'b', nameEn: 'B', nameZh: '乙', tags: [], components: ['a'] })
    const dish = { ...rice, sauces: ['a'] }
    const result = matchDish(dish, peanut, catalog, venue)
    expect(result.status).toBe('NEEDS_CONFIRMATION')
    expect(result.pendingChecks.map(r => [r.ruleId, r.ingredientPath])).toEqual([
      ['INGREDIENT_CYCLE', ['a', 'b', 'a']], ['INGREDIENT_MISSING', ['a', 'missing']],
    ])
    expect(matchDish({ ...dish, cookingOil: ['peanut_oil'] }, peanut, catalog, venue).status).toBe('EXCLUDED')
  })

  it('23 conservatively excludes mayContain including nested sauce components', () => {
    const c = criteria({ allergy: ['crustaceans'] })
    const result = check(c, { mayContain: ['xo_sauce'] })
    expect(result.status).toBe('EXCLUDED')
    expect(result.conflicts[0]).toMatchObject({ possible: true, ingredientPath: ['xo_sauce', 'dried_shrimp'] })
    expect(result.conflicts[0].messageEn).toContain('May contain')
  })

  it('24 requires cross-contact evidence for fryer, utensils and preparation', () => {
    const unknown = check(peanut, {}, { ...venue, kitchenPractices: undefined })
    expect(unknown.status).toBe('NEEDS_CONFIRMATION')
    expect(unknown.pendingChecks).toHaveLength(3)
    expect(check(peanut, { crossContact: { preparation: 'unknown' } }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(peanut, { crossContact: { fryer: 'risk' } }).status).toBe('EXCLUDED')
    expect(check(peanut).status).toBe('MATCHED')
  })

  it('25 resolves custom mango allergy and bilingual aliases to catalog IDs', () => {
    for (const name of ['芒果过敏', 'Mango', 'mango']) {
      const c = criteria({ allergy: [name] })
      expect(c.allergens).toEqual(['mango'])
      expect(check(c, { ingredients: ['mango'] }).status).toBe('EXCLUDED')
    }
    expect(criteria({ other: 'avoid jeera' }).excludedIngredients).toEqual(['cumin'])
  })

  it('interprets standard group labels without a record, keeping unknown IDs pending', () => {
    expect(check(criteria({ allergy: ['树坚果'] }), { allergens: ['Tree Nuts'] }).status).toBe('EXCLUDED')
    expect(check(criteria({ allergy: ['贝类等软体动物'] }), { allergens: ['mollusks'] }).status).toBe('EXCLUDED')
    expect(check(peanut, { allergens: ['unknown-label'] }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(peanut, { allergens: ['peanut'], ingredients: ['peanut'] }).conflicts).toHaveLength(1)
  })

  it('requests clarification when only a broader allergen is listed, without conflating siblings', () => {
    const almond = criteria({ allergy: ['杏仁'] })
    const shrimp = criteria({ allergy: ['虾'] })
    const possible = check(almond, { mayContain: ['tree_nut'] })
    expect(possible.status).toBe('NEEDS_CONFIRMATION')
    expect(possible.pendingChecks[0]).toMatchObject({ ingredientId: 'tree_nut', possible: true })
    expect(check(shrimp, { allergens: ['crustacean'] }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(shrimp, { allergens: ['shellfish'] }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(shrimp, { ingredients: ['crab'] }).status).toBe('MATCHED')
    expect(check(shrimp, { ingredients: ['dried_shrimp'] }).status).toBe('EXCLUDED')
    const catalog = new Map(index)
    catalog.set('cashew', { id: 'cashew', nameZh: '腰果', nameEn: 'Cashew', tags: ['tree_nut'] })
    const dish = { ...rice, ingredients: ['cashew'] }
    expect(matchDish(dish, almond, catalog, venue).status).toBe('MATCHED')
    expect(matchDish({ ...dish, mayContain: ['tree_nut'] }, almond, catalog, venue).status).toBe('NEEDS_CONFIRMATION')
  })

  it('includes recognized catalog aliases in ingredient checks', () => {
    const catalog = new Map(index)
    catalog.set('i1', { id: 'i1', nameZh: '落花生', nameEn: 'Arachis hypogaea', tags: ['legume'], aliases: ['peanut'] })
    const result = matchDish({ ...rice, ingredients: ['i1'] }, peanut, catalog, venue)
    expect(result.status).toBe('EXCLUDED')
    expect(result.conflicts[0]).toMatchObject({ ruleId: 'ALLERGEN_PEANUT', ingredientId: 'i1' })
  })

  it('retains the pork tag on mixed ingredients containing both pork meat and lard', () => {
    const catalog = new Map(index)
    catalog.set('mixed', { id: 'mixed', nameZh: '猪肉拌猪油', nameEn: 'Pork with lard', tags: ['pork', 'lard'] })
    const meat = criteria({ avoid: ['不吃猪肉'], porkDetails: ['只避开猪肉本身'] })
    expect(matchDish({ ...rice, ingredients: ['mixed'] }, meat, catalog, venue).status).toBe('EXCLUDED')
    expect(matchDish({ ...rice, ingredients: ['lard'] }, meat, catalog, venue).status).toBe('MATCHED')
  })

  it('checks all standard allergen families and derivative tags', () => {
    const cases = [
      ['鸡蛋', 'egg'], ['鱼', 'fish_sauce'], ['大豆', 'tofu'], ['小麦 / 麸质', 'soy_sauce'],
      ['芝麻', 'sesame'], ['树坚果', 'almond'], ['花生', 'peanut_oil'], ['牛奶', 'butter'],
      ['虾蟹等甲壳类', 'crab'], ['贝类等软体动物', 'oyster_sauce'],
    ]
    for (const [allergen, ingredient] of cases) {
      const result = check(criteria({ allergy: [allergen] }), { ingredients: [ingredient] })
      expect(result.status, allergen).toBe('EXCLUDED')
      expect(result.conflicts[0].ruleType).toBe('allergen')
    }
  })

  it('distinguishes ovo, lacto, custom, vegan and extra exclusions', () => {
    for (const [veg, allow, exclude] of [['蛋素', 'egg', 'milk'], ['奶素', 'milk', 'egg'], ['纯素', 'rice', 'honey']]) {
      expect(check(criteria({ veg }), { ingredients: [allow] }).status).toBe('MATCHED')
      expect(check(criteria({ veg }), { ingredients: [exclude] }).status).toBe('EXCLUDED')
    }
    const custom = criteria({ veg: '自定义', vegAvoid: ['鱼露、蚝油等'], vegExtra: ['避开葱蒜等五辛'] })
    for (const food of ['fish_sauce', 'shrimp_paste', 'oyster_sauce', 'garlic', 'scallion']) {
      expect(check(custom, { ingredients: [food] }).status).toBe('EXCLUDED')
    }
  })

  it('explains checks without ingredient exclusions and treats prototype names as plain data', () => {
    expect(check(criteria({ avoid: ['餐厅须有清真认证'] })).matchedRules[0].ruleId).toBe('NO_INGREDIENT_RULES')
    for (const id of ['constructor', '__proto__', 'toString']) {
      const c = criteria({ other: id })
      expect(c.unresolvedRestrictions).toEqual([id])
      expect(check(peanut, { ingredients: [id] }).status).toBe('NEEDS_CONFIRMATION')
    }
  })

  it('does not turn missing, incomplete or inferred recipes into matches', () => {
    const partial = new Map(index)
    partial.delete('xo_sauce')
    const result = matchDish({ ...rice, mayContain: ['xo_sauce'] }, peanut, partial, venue)
    expect(result.pendingChecks[0]).toMatchObject({ ruleId: 'INGREDIENT_MISSING', ingredientId: 'xo_sauce', possible: true })
    expect(check(peanut, { ingredients: [] }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(peanut, { ingredientStatus: undefined }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(peanut, { ingredientStatus: 'incomplete' }).status).toBe('NEEDS_CONFIRMATION')
    expect(check(peanut, { ingredients: [{ ingredientId: 'rice', source: 'ai_inferred' }] }).status).toBe('NEEDS_CONFIRMATION')
  })
})
