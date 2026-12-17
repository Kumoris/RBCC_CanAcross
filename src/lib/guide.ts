import dishData from '../data/dishes.json'
import restaurantData from '../data/restaurants.json'
import userData from '../data/users.json'
import { matchDish, sourceRank, type Dish, type MatchingUser, type User } from './matching'

type Persona = User & { country: string; profile: string; avatar: string }
export const users = userData as Persona[]
export const dishes = dishData as (Dish & { image: string })[]
export const restaurants = restaurantData

export function discover(user: MatchingUser) {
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

export function tasteOfHome(user: User, recommendations = discover(user)) {
  const places = restaurants.filter(place => place.cuisineCountries.includes(user.homeCountry))
  if (user.templates.includes('halal')) {
    places.sort((a, b) => Number(b.halalCertified) - Number(a.halalCertified))
  }
  return places.map(restaurant => ({
    restaurant,
    count: recommendations.filter(item => item.restaurant.id === restaurant.id).length,
  }))
}
