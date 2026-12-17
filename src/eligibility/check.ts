import { catalog } from '../data/catalog'
import { matchRestaurants } from '../matching/matchingEngine'
import type { Catalog, MatchingProfile } from '../matching/types'

type Options = { data?: Catalog; asOf?: string }

// Only saved requirements (or explicit contract fields) enter the engine.
// Region, page filters and ranking never change a venue or dish decision.
export function checkEligibility(profile: MatchingProfile, { data = catalog, asOf }: Options = {}) {
  return matchRestaurants(profile, data.restaurants, data.dishes, data.ingredients, { asOf, order: 'catalog' })
}
