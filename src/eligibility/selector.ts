import type { Catalog, MatchingProfile, MatchingResult } from '../matching/types'
import { checkEligibility } from './check'

export type SessionInput = {
  userId: string
  profile: MatchingProfile
  data: Catalog
  asOf: string
  dataVersion?: string | number
}

// One recent result per app instance, shared across the list, detail and
// Discover routes. No identity fields from basicInfo are cached or serialized.
export function createEligibilitySelector() {
  let last: { key: string; data: Catalog; preferences: string; result: MatchingResult } | undefined
  return ({ userId, profile, data, dataVersion, asOf }: SessionInput) => {
    const key = JSON.stringify([userId, dataVersion, asOf, profile.restaurantMatching,
      profile.answers.completed.filter(section => section !== 'taste')])
    const preferences = JSON.stringify(profile.crossCulturalRecommendation)
    if (!last || last.key !== key || last.data !== data) {
      last = { key, data, preferences, result: checkEligibility(profile, { data, asOf }) }
    } else if (last.preferences !== preferences) {
      // Flavour edits invalidate any outstanding ordering, not the hard checks.
      const criteria = { ...last.result.criteria, preferences: profile.crossCulturalRecommendation }
      last = { ...last, preferences, result: { ...last.result, criteria } }
    }
    return last.result
  }
}
