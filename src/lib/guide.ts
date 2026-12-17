import userData from '../data/users.json'
import { mockCatalog } from '../data/mock'
import { matchRestaurants, type Catalog, type Dish, type MatchingProfile, type MatchingResult } from '../matching'
import { demoProfile, type Persona } from '../profile/persona'
import { sourceRank, type Source } from './matching'

export const users = userData as Persona[]
export const catalog: Catalog = mockCatalog

export function recommendationsFor(user: Persona, personal: MatchingProfile,
  { cuisines = [], asOf, data = catalog }: { cuisines?: string[]; asOf?: string; data?: Catalog } = {}) {
  const profile: MatchingProfile = user.id === 'mine' ? personal : demoProfile(user)
  const input = cuisines.length && !profile.restaurantMatching.requiredCuisines?.length
    ? { ...profile, restaurantMatching: { ...profile.restaurantMatching, requiredCuisines: cuisines } }
    : profile
  return matchRestaurants(input, data.restaurants, data.dishes, data.ingredients, { asOf })
}

function dishConfidence(dish: Dish) {
  let weakest: Source | undefined
  for (const ref of dish.ingredients ?? []) {
    if (typeof ref !== 'string' && ref.source && (!weakest || sourceRank[ref.source] > sourceRank[weakest])) {
      weakest = ref.source
    }
  }
  return weakest
}

export function discover(result: MatchingResult, pending = false) {
  const venues = pending ? [...result.pendingRestaurants, ...result.matchedRestaurants] : result.matchedRestaurants
  const status = pending ? 'NEEDS_CONFIRMATION' : 'MATCHED'
  const familiar = result.criteria.preferences.familiar.map(label => label.split(' · ').at(-1)!.toLowerCase())
  return venues.flatMap(venue => venue.dishes.filter(item => item.status === status).map(item => {
    const { dish } = item
    const comparison = dish.familiarComparisons?.find(c => familiar.some(f => c.text.toLowerCase().includes(f)))
    return { ...item, restaurant: venue.restaurant, confidence: dishConfidence(dish), comparison: comparison?.text }
  })).sort((a, b) =>
    (a.confidence ? sourceRank[a.confidence] : 3) - (b.confidence ? sourceRank[b.confidence] : 3) ||
    Number(!!b.dish.isGuangzhouClassic) - Number(!!a.dish.isGuangzhouClassic)
  )
}

export function tasteOfHome(result: MatchingResult, country: string, pending = false) {
  const places = pending ? result.pendingRestaurants : result.matchedRestaurants
  return places.filter(place => !country || place.restaurant.cuisineCountries?.includes(country))
}
