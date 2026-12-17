import userData from '../data/users.json'
import { mockCatalog } from '../data/mock'
import { matchRestaurants, type Catalog, type MatchingProfile, type MatchingResult } from '../matching'
import { demoProfile, type Persona } from '../profile/persona'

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

export function tasteOfHome(result: MatchingResult, country: string, pending = false) {
  const places = pending ? result.pendingRestaurants : result.matchedRestaurants
  return places.filter(place => !country || place.restaurant.cuisineCountries?.includes(country))
}
