import type { Dish, MatchingCriteria, MatchingResult, MatchReason } from './types'

export type Candidate = {
  restaurantId: string
  dishId: string
  dish: Pick<Dish, 'nameZh' | 'nameEn' | 'image' | 'mock' | 'isGuangzhouClassic' | 'familiarComparisons' | 'cookingMethods'>
  status: 'MATCHED'
  matchedRules: MatchReason[]
}
export type RecommendationInput = {
  preferences: MatchingCriteria['preferences']
  candidates: Candidate[]
}
export type DishScore = Pick<Candidate, 'restaurantId' | 'dishId'> & { score: number }

// Pass a detached payload. Ranking receives no identity, raw questionnaire,
// excluded items or pending checks, and cannot mutate the matching snapshot.
export function recommendationInput(result: MatchingResult): RecommendationInput {
  const candidates: Candidate[] = []
  for (const venue of result.matchedRestaurants) {
    if (venue.status !== 'MATCHED') continue
    for (const item of venue.dishes) {
      if (item.status !== 'MATCHED') continue
      const { nameZh, nameEn, image, mock, isGuangzhouClassic, familiarComparisons, cookingMethods } = item.dish
      candidates.push({
        restaurantId: venue.restaurantId, dishId: item.dishId, status: item.status, matchedRules: item.matchedRules,
        dish: { nameZh, nameEn, image, mock, isGuangzhouClassic, familiarComparisons, cookingMethods },
      })
    }
  }
  return structuredClone({ preferences: result.criteria.preferences, candidates })
}

// Only scores cross the return boundary. Always join against the latest
// matching run, even if a response was computed for an earlier profile.
export function applyScores(result: MatchingResult, scores: readonly DishScore[]): Candidate[] {
  const key = (v: Pick<DishScore, 'restaurantId' | 'dishId'>) => JSON.stringify([v.restaurantId, v.dishId])
  const weights = new Map(scores.filter(s => Number.isFinite(s.score)).map(s => [key(s), s.score]))
  const weight = (v: Candidate) => weights.get(key(v)) ?? -Infinity
  return recommendationInput(result).candidates.sort((a, b) => weight(b) - weight(a))
}
