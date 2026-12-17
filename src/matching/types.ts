import type { Profile } from '../profile/guide'
import type { Source } from '../lib/matching'

/** Optional constraints supplied by callers, independent of the v2 storage API. */
export type MatchingProfile = Omit<Profile, 'restaurantMatching'> & {
  restaurantMatching: Profile['restaurantMatching'] & {
    requiredCuisines?: string[]
    requiredChecks?: string[]
  }
}

export type CertificationId = 'halal' | 'kosher'
export type VenueDietType = 'regular' | 'vegetarian' | 'vegan' | 'unknown'
export type MatchingCriteria = {
  mode: 'browse' | 'unrestricted' | 'restricted'
  requiredCertifications: CertificationId[]
  requiredCuisines: string[]
  requiredVenueType?: 'vegetarian' | 'vegan'
  excludedIngredients: string[]
  excludedIngredientGroups: string[]
  allergens: string[]
  uncertainAllergens: boolean
  customRestrictions: string[]
  requiredChecks: string[]
  unresolvedRestrictions: string[]
  sources: Record<string, string[]>
  preferences: Profile['crossCulturalRecommendation']
}

export type CrossContact = Partial<Record<'fryer' | 'utensils' | 'preparation', 'clear' | 'risk' | 'unknown'>>
export type Certification = {
  status: 'verified' | 'not_certified' | 'unknown'
  source?: string
  restaurantId?: string
  validFrom?: string
  validUntil?: string
}
type Named = { id: string; nameEn: string; nameZh: string; mock?: boolean }
export type Restaurant = Named & {
  displayName?: string
  // Search metadata only. These names do not establish a menu or a recipe.
  signatureDishes?: string[]
  signatureDishesRaw?: string | string[]
  cuisineTags?: string[]
  cuisineCountries?: string[]
  cuisine?: string
  district?: string
  businessArea?: string
  address?: string
  addressVerified?: boolean
  latWgs84?: number
  lonWgs84?: number
  latGcj02?: number
  lonGcj02?: number
  distanceMeters?: number
  rating?: number
  priceRmb?: number
  openingHours?: string
  phone?: string
  priceLevel?: string
  image?: string
  photoUrls?: string[]
  badges?: string[]
  halalCertified?: boolean
  certifications?: Partial<Record<CertificationId, Certification>>
  venueDietType?: VenueDietType
  kitchenPractices?: {
    checks?: Record<string, 'verified' | 'not_met' | 'unknown'>
    crossContact?: CrossContact
  }
  evidence?: string
}
export type Ingredient = Named & { tags: string[]; components?: string[]; aliases?: string[] }
export type IngredientRef = string | { ingredientId: string; source?: Source; reason?: string }
export type Dish = Named & {
  descriptionEn?: string
  descriptionZh?: string
  restaurantId: string
  price?: number | string // RMB amount or an existing ¥-prefixed menu price
  servingUnit?: string
  image?: string
  ingredients?: IngredientRef[]
  compoundIngredients?: IngredientRef[]
  allergens?: IngredientRef[]
  mayContain?: IngredientRef[]
  cookingOil?: IngredientRef[]
  broth?: IngredientRef[]
  sauces?: IngredientRef[]
  cookingMethods?: string[]
  crossContact?: CrossContact
  ingredientEvidence?: string
  ingredientStatus?: 'complete' | 'incomplete' | 'unknown'
  isGuangzhouClassic?: boolean
  familiarComparisons?: { country: string; text: string }[]
}
export type Catalog = { restaurants: Restaurant[]; dishes: Dish[]; ingredients: Ingredient[] }

export type MatchStatus = 'MATCHED' | 'NEEDS_CONFIRMATION' | 'EXCLUDED'
export type RuleType = 'profile' | 'certification' | 'cuisine' | 'venue' | 'kitchen' |
  'ingredient' | 'allergen' | 'cross_contact' | 'evidence' | 'menu'
export type MatchReason = {
  ruleId: string
  ruleType: RuleType
  status: MatchStatus
  ingredientId?: string
  ingredientPath?: string[]
  evidenceSource?: string
  possible?: boolean
  messageZh: string
  messageEn: string
}
export type Decision = {
  status: MatchStatus
  matchedRules: MatchReason[]
  conflicts: MatchReason[]
  pendingChecks: MatchReason[]
}
export type DishResult = Decision & { dishId: string; dish: Dish }
export type RestaurantResult = Decision & {
  restaurantId: string
  restaurant: Restaurant
  dishes: DishResult[]
  matchedDishIds: string[]
  pendingDishIds: string[]
  excludedDishIds: string[]
  matchedDishCount: number
  pendingDishCount: number
  excludedDishCount: number
}
export type MatchingResult = {
  criteria: MatchingCriteria
  matchedRestaurants: RestaurantResult[]
  pendingRestaurants: RestaurantResult[]
  excludedRestaurants: RestaurantResult[]
  summary: { total: number; matched: number; pending: number; excluded: number }
}
