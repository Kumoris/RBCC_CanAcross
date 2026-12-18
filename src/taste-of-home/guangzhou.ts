import rules from '../data/religionFilters.json'
import type { Catalog, Dish, Ingredient, MatchingProfile, MatchingResult, Restaurant } from '../matching/types'

export type GuangzhouSource = {
  restaurants: (Restaurant & { menuIds: string[] })[]
  recipes: Omit<Dish, 'restaurantId'>[]
  ingredients: Ingredient[]
}

export function branchCatalog(source: GuangzhouSource): Catalog {
  // Dish IDs are global in the matching engine, while a standard recipe
  // can appear on many menus. Never mix one branch's checks into another.
  const recipes = new Map(source.recipes.map(recipe => [recipe.id, recipe]))
  const dishes: Dish[] = []
  const restaurants = source.restaurants.map(({ menuIds, ...restaurant }) => {
    for (const id of new Set(menuIds)) {
      const recipe = recipes.get(id)
      if (!recipe) throw new Error('Incomplete Guangzhou catalog')
      dishes.push({ ...recipe, id: restaurant.id + '::' + id, restaurantId: restaurant.id })
    }
    return restaurant
  })
  if (!restaurants.length) throw new Error('Empty Guangzhou catalog')
  return { restaurants, dishes, ingredients: source.ingredients }
}

const taboos = new Map(rules.religions.flatMap(r => r.taboos).map(t => [t.id, t]))
// Only project selected rules. No inferred requirements from identity, cuisine,
// or home country. Keep compound/conditional checks pending when the original
// engine has no equivalent, instead of applying a blanket exclusion.
export function tasteProfile(profile: MatchingProfile): MatchingProfile {
  const r = profile.restaurantMatching
  if (!r.religionTaboos?.length) return profile
  const restrictions = new Set(r.restrictions)
  for (const id of r.religionTaboos) {
    const rule = taboos.get(id)
    if (rule?.ruleType === 'ingredient_exclude' && rule.excludeTags) {
      for (const tag of rule.excludeTags) restrictions.add(tag)
    } else if (id === 'judaism_meat_dairy_separation') {
      restrictions.add('肉类与乳制品分开')
    } else {
      restrictions.add(rule ? rule.nameZh + ' / ' + rule.nameEn : '其他饮食要求 / Other dietary requirement')
    }
  }
  return { ...profile, restaurantMatching: { ...r, restrictions: [...restrictions] } }
}

export type TasteResult = { result: MatchingResult; ingredients: Ingredient[]; day: string }
export type TasteRequest = Pick<MatchingProfile, 'restaurantMatching' | 'crossCulturalRecommendation'> & {
  completed: string[]
  day: string
}
