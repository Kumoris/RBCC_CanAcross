import { ingredientPaths } from '../matching/ingredientRules'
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

// Map the shared ingredient traversal to the legacy single-dish evidence.
// Unknown ingredients and cycles need confirmation, including in blends.
function* dishIngredients(dish: Dish) {
  for (const { item, possible, id, issue, ref } of ingredientPaths(dish, byId)) {
    const source: Source | 'may_contain' = possible ? 'may_contain' : ref.source ?? 'ai_inferred'
    yield { item, id, issue, source }
  }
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

  for (const { item, id, issue, source } of dishIngredients(dish)) {
    if (source !== 'may_contain' && sourceRank[source] > sourceRank[confidence]) confidence = source
    if (!item) {
      reasons.push({ ingredientId: id, tag: 'unknown', source: 'may_contain', rule: `Check ingredient ${id} (${issue})` })
      continue
    }
    const prefix = source === 'may_contain' ? 'May contain' : 'Contains'
    const { nameEn, tags } = item
    for (const tag of tags) {
      if (!forbidden.has(tag)) continue
      const rule = `${prefix} ${nameEn} (${tag.replaceAll('_', ' ')})`
      reasons.push({ ingredientId: id, tag, rule, source })
    }
    if (checkMeat && tags.includes('meat') && !tags.includes('seafood')) {
      reasons.push({ ingredientId: id, tag: 'meat', rule: 'meat not from a halal-certified source', source })
    }
  }
  const listedConflict = reasons.some(reason => reason.source !== 'may_contain')
  const status = listedConflict ? 'conflict' : reasons.length ? 'may_contain_conflict' : 'no_conflict_found'
  return { status, reasons, confidence }
}
