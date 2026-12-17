import { byMenuCounts } from '../matching/matchingEngine'
import type { MatchingResult } from '../matching/types'

// Sort only this page's selected venues. Preserve catalog order for review.
export function tasteOfHome(result: MatchingResult, country: string, pending = false, cuisines: string[] = []) {
  const places = pending ? result.pendingRestaurants : result.matchedRestaurants
  const selected = places.filter(({ restaurant }) =>
    (!country || restaurant.cuisineCountries?.includes(country)) &&
    (!cuisines.length || restaurant.cuisineTags?.some(tag => cuisines.includes(tag))))
  return pending ? selected : selected.sort(byMenuCounts)
}
