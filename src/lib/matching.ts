import templates from '../data/dietTemplates.json'
import ingredients from '../data/ingredients.json'

export type IngredientTag = string
export type DietTemplateId = keyof typeof templates
export type Source = 'merchant_confirmed' | 'brand_disclosed' | 'ai_inferred'

export type User = {
  id: string
  name: string
  homeCountry: string
  templates: DietTemplateId[]
  allergens: IngredientTag[]
  customExclusions: IngredientTag[]
  language: string
  likes?: string[]
}

export type Restaurant = {
  id: string
  nameEn: string
  nameZh: string
  cuisine: string
  cuisineCountries: string[]
  district: string
  priceLevel: string
  halalCertified: boolean
}

export type Ingredient = {
  id: string
  nameEn: string
  nameZh: string
  tags: IngredientTag[]
  components?: string[]
}

export type Dish = {
  id: string
  restaurantId: string
  nameEn: string
  nameZh: string
  ingredients: { ingredientId: string; source: Source }[]
  mayContain: { ingredientId: string; reason: string }[]
  isGuangzhouClassic: boolean
  familiarComparisons?: { country: string; text: string }[]
}

export type MatchStatus = 'conflict' | 'may_contain_conflict' | 'no_conflict_found'
export type MatchResult = {
  status: MatchStatus
  reasons: { ingredientId: string; tag: IngredientTag; rule: string; source: Source | 'may_contain' }[]
  confidence: Source
}

export const sourceRank: Record<Source, number> = {
  merchant_confirmed: 0,
  brand_disclosed: 1,
  ai_inferred: 2,
}

const byId = new Map<string, Ingredient>(ingredients.map(item => [item.id, item]))

function expand(id: string, path: string[] = []): Ingredient[] {
  const ingredient = byId.get(id)
  if (!ingredient || path.includes(id)) throw new Error('Invalid ingredient path: ' + [...path, id].join(' > '))
  const children = ingredient.components ?? []
  return [ingredient, ...children.flatMap(child => expand(child, [...path, id]))]
}

// Discover can override certification for the session without updating the saved profile.
export type MatchingUser = User & { requireHalalMeat?: boolean }

export function matchDish(dish: Dish, user: MatchingUser, restaurant: Restaurant): MatchResult {
  const forbidden = new Set([
    ...user.templates.flatMap(id => templates[id]),
    ...user.allergens,
    ...user.customExclusions,
  ])
  const requireHalalMeat = user.requireHalalMeat ?? user.templates.includes('halal')
  const checkMeat = requireHalalMeat && !restaurant.halalCertified
  const reasons: MatchResult['reasons'] = []
  let confidence: Source = dish.ingredients.length ? 'merchant_confirmed' : 'ai_inferred'

  function inspect(id: string, source: Source | 'may_contain') {
    const prefix = source === 'may_contain' ? 'May contain' : 'Contains'
    for (const { id: ingredientId, nameEn, tags } of expand(id)) {
      for (const tag of tags) {
        if (!forbidden.has(tag)) continue
        const rule = `${prefix} ${nameEn} (${tag.replaceAll('_', ' ')})`
        reasons.push({ ingredientId, tag, rule, source })
      }
      if (checkMeat && tags.includes('meat') && !tags.includes('seafood')) {
        reasons.push({ ingredientId, tag: 'meat', rule: 'meat not from a halal-certified source', source })
      }
    }
  }

  for (const { ingredientId, source } of dish.ingredients) {
    if (sourceRank[source] > sourceRank[confidence]) confidence = source
    inspect(ingredientId, source)
  }
  const listedConflict = reasons.length > 0
  for (const { ingredientId } of dish.mayContain) inspect(ingredientId, 'may_contain')
  const status = listedConflict ? 'conflict' : reasons.length ? 'may_contain_conflict' : 'no_conflict_found'
  return { status, reasons, confidence }
}
