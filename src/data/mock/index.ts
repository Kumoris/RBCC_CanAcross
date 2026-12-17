import restaurants from '../restaurants.json'
import dishes from '../dishes.json'
import ingredients from '../ingredients.json'
import type { Catalog, Dish, Restaurant } from '../../matching/types'
import { additions, clearContact, notCertified } from './additions'

// Only this demo catalog augments the original fixtures. These statements must
// never become fallback values for incoming restaurant or kitchen records.
const venues: Record<string, Partial<Restaurant>> = {
  jade: { cuisineTags: ['malaysian'], venueDietType: 'regular', certifications: notCertified },
  palm: { cuisineTags: ['malaysian'], venueDietType: 'regular' },
  oak: { cuisineTags: ['british'], venueDietType: 'regular' },
  willow: { cuisineTags: ['british'], venueDietType: 'vegetarian', certifications: notCertified },
  lotus: { cuisineTags: ['vietnamese'], venueDietType: 'regular' },
  lantern: { cuisineTags: ['vietnamese'], venueDietType: 'regular' },
  diner: { cuisineTags: ['american'], venueDietType: 'regular' },
  hearth: { cuisineTags: ['american'], venueDietType: 'regular' },
}

const legacyDishes = dishes.map((dish): Dish => ({
  ...dish,
  mock: true,
  ingredients: dish.ingredients as Dish['ingredients'],
  ingredientStatus: dish.ingredients.length && dish.ingredients.every(i =>
    i.source === 'merchant_confirmed' || i.source === 'brand_disclosed') ? 'complete' : 'incomplete',
  ingredientEvidence: '[Mock] Original demo menu / ' + dish.id,
  crossContact: ['douhua', 'bok-choy'].includes(dish.id) ? clearContact : undefined,
}))

export const mockCatalog: Catalog = {
  restaurants: [
    ...restaurants.map(r => ({ ...r, ...venues[r.id], mock: true, evidence: '[Mock] Venue sheet / ' + r.id })),
    ...additions.restaurants,
  ],
  dishes: [...legacyDishes, ...additions.dishes],
  ingredients: [...ingredients.map(i => ({ ...i, mock: true })), ...additions.ingredients],
}
