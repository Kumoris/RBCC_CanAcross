import type { SharedCatalogFilters } from '../discover/filters/model'
import { sessionNeeds } from '../discover/sessionNeeds'
import { dimensions, emptyFilters } from '../discover/discoverFilters'
import { cuisineName } from '../matching/catalog'
import { ingredientPaths } from '../matching/ingredientRules'
import type { Dish, Ingredient, MatchingProfile, Restaurant } from '../matching/types'
import type { ParsedSearchIntent } from './mockIntentParser'
import type { SearchFilters } from './search'

export const searchPlaceholder = (zh: boolean) => zh ? '搜索菜品、餐厅或描述你的需求…' : 'Search dishes, restaurants or describe what you’d like to eat'

export type Interpretation = Omit<ParsedSearchIntent, 'intent' | 'cuisines' | 'menuCategories' | 'flavorPreferences'>

// Convert the demo vocabulary once. The dropdowns and chips then edit the same values.
const cuisineIds: Record<string, string> = {
  cantonese_cuisine: 'cantonese', japanese_cuisine: 'japanese',
  pure_vegetarian_venue: 'vegetarian', sichuan_hunan_hotpot: 'sichuan',
}

export function intentFilters(parsed: ParsedSearchIntent, live = false): SearchFilters {
  const { intent, cuisines, menuCategories, flavorPreferences, ...interpreted } = parsed
  return {
    interpreted, cuisines: cuisines?.map(id => live ? id : cuisineIds[id] ?? id) ?? [], districts: [],
    dishes: { ...emptyFilters, Category: menuCategories ?? [],
      Flavour: flavorPreferences?.map(id => !live && id === 'sweet' ? 'Sweet' : id) ?? [] },
  }
}

export function cuisineLabel(id: string, zh: boolean) {
  if (id === 'vegetarian') return zh ? '素食餐厅' : 'Vegetarian'
  if (id === 'japanese') return zh ? '日本料理' : 'Japanese'
  if (id === 'sichuan') return zh ? '川菜' : 'Sichuan'
  return cuisineName(id, zh)
}

export function discoveryCuisines(r: Restaurant, tags: string[]) {
  const ids = tags.map(tag => cuisineIds[tag] ?? tag)
  if (r.venueDietType === 'vegetarian' || r.venueDietType === 'vegan') ids.push('vegetarian')
  return ids
}

export function searchProfile(profile: MatchingProfile, intent?: Interpretation, needs?: SharedCatalogFilters): MatchingProfile {
  if (!needs && !intent?.extras?.length && !intent?.additionalAllergens?.length) return profile
  const extras = [...(needs?.extras ?? []), ...(intent?.extras ?? [])]
  const saved = sessionNeeds(profile, needs?.pausedNeeds ?? [], false).effective.restaurantMatching
  const allergens = needs?.allergens ?? saved.allergens.map(a => a.name)
  // Match Discover's pork exclusion including derivatives. Keep all saved
  // restrictions and uncertainty flags, even when the same need is repeated.
  return { ...profile, restaurantMatching: {
    ...saved,
    restrictions: [...saved.restrictions, ...extras.map(id => id === 'pork' ? 'pork_origin' : id)],
    vegetarian: needs?.veg ?? saved.vegetarian,
    vegAvoid: needs && needs.veg !== '自定义' ? [] : saved.vegAvoid,
    vegExtra: needs?.vegExtra ?? saved.vegExtra,
    allergens: [...new Set([...allergens, ...(intent?.additionalAllergens ?? [])])].map(name => ({ name, status: 'confirmed' })),
  } }
}

// Like the existing snack/drink categories, use only evidence in the menu.
export const searchDimensions = dimensions.map(group => group.label !== 'Category' ? group : {
  ...group, options: { ...group.options,
    DessertsAndDrinks: (dish: Dish) => group.options.Drinks(dish) ||
      /\b(dessert|pudding|custard|tarts?|sago|sesame balls)\b/i.test(dish.nameEn) || /甜品|甜点|西米露|饮品/.test(dish.nameZh),
  },
})

export function matchesTaste(dish: Dish, ingredients: ReadonlyMap<string, Ingredient>, { intensity, spiciness }: Interpretation) {
  if (!intensity && !spiciness) return true
  if (!dish.ingredients?.length) return false
  const tags = new Set<string>()
  for (const { id, item, possible } of ingredientPaths(dish, ingredients)) {
    if (possible) continue
    tags.add(id)
    item?.tags.forEach(tag => tags.add(tag))
  }
  const chilli = tags.has('chili') || tags.has('chopped_chili')
  if (intensity === 'light' && (chilli || tags.has('spices') || /\bfried\b/i.test(dish.nameEn)
    || dish.cookingMethods?.some(method => method.includes('fry')))) return false
  return !spiciness || (spiciness === 'spicy') === chilli
}
