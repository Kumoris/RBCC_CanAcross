import type { Catalog, Dish } from '../matching/types'
import { publicMenus } from './branchMenus'
import { listingFor, recipeSource, type ListedDish } from './dining'
import { references } from './referenceRecipes'

type Menu = typeof publicMenus[number]

// Only copy the standard recipe's screening fields. Never copy a branch's
// price, kitchen evidence, image, verification status or other menu items.
function projectDish(restaurantId: string, source: Menu['source'], entry: Menu['entries'][number],
  recipes: Map<string, Dish>, known: Set<string>): ListedDish {
  const base: ListedDish = {
    restaurantId, id: restaurantId + '::public:' + entry.key, nameZh: entry.nameZh, nameEn: entry.nameEn,
    ingredientStatus: 'unknown', ingredientEvidence: '公开菜名 · Menu listing', menuEvidence: { source },
  }
  if (entry.type === 'partial') {
    return { ...base, ingredients: entry.tags.filter(tag => known.has(tag)),
      menuEvidence: { source, question: entry.question } }
  }
  if (entry.type === 'reference') {
    const { ingredients, mayContain, url, note } = references[entry.key]
    const available = (id: string) => known.has(id)
    if (![...ingredients, ...mayContain].every(available)) {
      // Preserve conflicts we can still detect, but withhold recipe promotion.
      return { ...base, ingredients: ingredients.filter(available), mayContain: mayContain.filter(available) }
    }
    return { ...base, ingredients, mayContain, menuEvidence: { source, recipeUrl: url, recipeNote: note },
      ingredientEvidence: recipeSource }
  }
  const template = recipes.get(entry.key)
  if (template?.nameZh !== entry.expectedName || !template.ingredients?.length) return base
  const { ingredientEvidence, ingredients, allergens, mayContain, compoundIngredients, sauces, cookingOil, broth } = template
  return {
    ...base, ingredientEvidence, ingredients, allergens, mayContain, compoundIngredients, sauces, cookingOil, broth,
    menuEvidence: { source, catalogId: entry.key, catalogName: template.nameZh },
  }
}

export function attachMenus(data: Catalog): Catalog {
  const venues = new Map(data.restaurants.map(v => [v.id, v]))
  const existing = new Set<string>()
  const recipes = new Map<string, Dish>()
  for (const dish of data.dishes) {
    existing.add(dish.restaurantId)
    if (dish.ingredientEvidence !== 'gz_standard_recipe' || !dish.id.startsWith(dish.restaurantId + '::') ||
        venues.get(dish.restaurantId)?.evidence !== 'gz_venue') continue
    const code = dish.id.slice(dish.restaurantId.length + 2)
    if (code.startsWith('GZ_DISH_') && !recipes.has(code)) recipes.set(code, dish)
  }
  const known = new Set(data.ingredients.map(i => i.id))
  const additions: ListedDish[] = []
  for (const menu of publicMenus) {
    const id = 'GZ_TOH_' + menu.branch
    const venue = venues.get(id)
    // An incoming branch menu takes precedence. Reapplying is idempotent.
    if (!venue || existing.has(id) || !listingFor(venue) || !venue.address?.includes(menu.street)) continue
    for (const entry of menu.entries) additions.push(projectDish(id, menu.source, entry, recipes, known))
  }
  return additions.length ? { ...data, dishes: [...data.dishes, ...additions] } : data
}
