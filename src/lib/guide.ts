// Compatibility for the original single-dish API and the recommendation
// branch. Live Discover uses only candidates from the shared check.
import type { Persona } from '../profile/persona'
import dishData from '../data/dishes.json'
import restaurantData from '../data/restaurants.json'
import userData from '../data/users.json'
import { matchDish, sourceRank, type Dish, type User } from './matching'

export const users = userData as Persona[]
export const dishes = dishData as (Dish & { image: string })[]
export const restaurants = restaurantData

export function discover(user: User) {
  return dishes.flatMap(dish => {
    const restaurant = restaurants.find(place => place.id === dish.restaurantId)
    if (!restaurant || !dish.ingredients.length) return []
    const { status, confidence } = matchDish(dish, user, restaurant)
    if (status !== 'no_conflict_found') return []
    const comparison = dish.familiarComparisons?.find(item => item.country === user.homeCountry)
    return [{ dish, restaurant, confidence, comparison: comparison?.text }]
  }).sort((a, b) =>
    sourceRank[a.confidence] - sourceRank[b.confidence] ||
    Number(b.dish.isGuangzhouClassic) - Number(a.dish.isGuangzhouClassic)
  )
}
