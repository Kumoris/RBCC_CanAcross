import type { BilingualTag, DishDetailRecord } from '../api/catalogApi'
import type { MatchReason, MatchStatus } from '../matching/types'
import type { Profile } from '../profile/guide'

export type ScannedDish = {
  nameZh: string | null
  nameEn: string | null
  price?: number | null
  currency?: string | null
  priceOptions?: string | null
  category?: string | null
  description?: string | null
  cuisine?: string | null
  flavor?: string | null
  visibleIngredients?: string[]
  explicitIngredients?: string[]
  potentialHiddenIngredients?: string[]
  unknownFactors?: string[]
  cookingMethods?: string[]
  bbox?: [number, number, number, number] | null
  needsReview: boolean
  corrected?: boolean
}
export type ScanData = {
  imageType: 'menu' | 'food' | 'unsupported'
  sourceLanguage: string | null
  dishes: ScannedDish[]
}
export type Match = {
  recipe: DishDetailRecord | null
  status: MatchStatus | 'UNRECOGNIZED'
  pending: MatchReason[]
  conflicts: MatchReason[]
  risks: BilingualTag[]
  method?: string
}
export type ScanProps = { profile: Profile; zh: boolean; userId: string }
export type DishProps = { dish: ScannedDish; match: Match; zh: boolean; sample: boolean }

export function localized(value: string | null | undefined, zh: boolean) {
  const [en, cn] = (value ?? '').split('|').map(t => t.trim())
  return zh && cn ? cn : en
}

export function dishTitle({ dish, match }: DishProps) {
  return [dish.nameEn || match.recipe?.nameEn, dish.nameZh || match.recipe?.nameZh].filter(Boolean).join(' · ')
}
