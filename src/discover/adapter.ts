import { sourceRank, type Source, type User } from '../lib/matching'
import { normalizeKey } from '../matching/catalog'
import { byMenuCounts } from '../matching/matchingEngine'
import { recommendationInput, type Candidate } from '../matching/recommendation'
import type { Catalog, Dish, IngredientRef, MatchingResult } from '../matching/types'

export type DishKey = Pick<Candidate, 'restaurantId' | 'dishId'>
export const dishKey = (item: DishKey) => JSON.stringify([item.restaurantId, item.dishId])

function dishConfidence(dish: Dish) {
  let weakest: Source | undefined
  for (const ref of dish.ingredients ?? []) {
    if (typeof ref !== 'string' && ref.source && (!weakest || sourceRank[ref.source] > sourceRank[weakest])) {
      weakest = ref.source
    }
  }
  return weakest
}

function basicOrder(a: { confidence?: Source; dish: Candidate['dish'] }, b: typeof a) {
  return (a.confidence ? sourceRank[a.confidence] : 3) - (b.confidence ? sourceRank[b.confidence] : 3)
    || Number(!!b.dish.isGuangzhouClassic) - Number(!!a.dish.isGuangzhouClassic)
}

const refs = (items?: IngredientRef[]) => (items ?? []).map(ref =>
  typeof ref === 'string' ? { ingredientId: ref } : { ...ref })

// Join only eligible pairs. Keep evidence from the shared decision and provide
// the fields used by the other branch's dish filters without inventing sources.
function enrich(candidate: Candidate, dish: Dish, restaurant: Catalog['restaurants'][number]) {
  return {
    ...candidate,
    restaurant: { id: restaurant.id, nameZh: restaurant.nameZh, nameEn: restaurant.nameEn, district: restaurant.district,
      cuisineTags: (restaurant.cuisineTags ?? []).map(normalizeKey) },
    confidence: dishConfidence(dish),
    dish: {
      ...candidate.dish, id: candidate.dishId, restaurantId: candidate.restaurantId, price: dish.price,
      ingredients: refs(dish.ingredients), mayContain: refs(dish.mayContain),
      cookingOil: refs(dish.cookingOil), broth: refs(dish.broth), sauces: refs(dish.sauces),
      compoundIngredients: refs(dish.compoundIngredients), allergens: refs(dish.allergens),
    },
  }
}

export type DiscoverCandidate = ReturnType<typeof enrich>
export type DiscoverInput = {
  preferences: MatchingResult['criteria']['preferences']
  candidates: DiscoverCandidate[]
}

// Only for the saved-needs display next to the teammate's profileNeeds().
// Changes to saved needs belong in Settings. Session controls can narrow
// these candidates but cannot turn a paused check into a new candidate.
export function savedNeeds(result: MatchingResult, templates: User['templates'] = []) {
  const c = result.criteria
  return {
    templates: [...templates], allergens: [...c.allergens],
    customExclusions: [...c.excludedIngredients, ...c.excludedIngredientGroups],
    requireHalalMeat: c.requiredCertifications.includes('halal'),
    certifications: [...c.requiredCertifications], venue: c.requiredVenueType,
    kitchen: [...c.requiredChecks], unresolved: [...c.unresolvedRestrictions],
    uncertainAllergens: c.uncertainAllergens,
  }
}

export function discoverInput(result: MatchingResult, data: Catalog): DiscoverInput {
  // Keep the original tie order for equal source/classic dishes without
  // depending on another page's region, selection or display order.
  const { preferences, candidates } = recommendationInput({
    ...result, matchedRestaurants: [...result.matchedRestaurants].sort(byMenuCounts),
  })
  if (result.criteria.mode === 'browse' || !candidates.length) return { preferences, candidates: [] }
  const dishes = new Map(data.dishes.map(d => [dishKey({ restaurantId: d.restaurantId, dishId: d.id }), d]))
  const places = new Map(data.restaurants.map(r => [r.id, r]))
  return {
    preferences,
    candidates: candidates.flatMap(candidate => {
      const dish = dishes.get(dishKey(candidate))
      const restaurant = places.get(candidate.restaurantId)
      return dish && restaurant ? [enrich(candidate, dish, restaurant)] : []
    }).sort(basicOrder),
  }
}

// This separate review list is never supplied to a filter or ranker as eligible.
export function pendingDishes(result: MatchingResult) {
  return [...result.pendingRestaurants, ...result.matchedRestaurants].flatMap(venue =>
    venue.dishes.filter(item => item.status === 'NEEDS_CONFIRMATION')
      .map(item => ({ ...item, restaurantId: venue.restaurantId, restaurant: venue.restaurant,
        confidence: dishConfidence(item.dish) }))).sort(basicOrder)
}

export type DiscoverFilter = (candidates: DiscoverCandidate[]) => readonly DishKey[]

export function visibleInput(input: DiscoverInput, cuisines: string[], filter?: DiscoverFilter): DiscoverInput {
  let candidates = input.candidates.filter(item =>
    !cuisines.length || item.restaurant.cuisineTags.some(id => cuisines.includes(id)))
  if (filter && candidates.length) {
    const keep = new Set(filter(structuredClone(candidates)).map(dishKey))
    candidates = candidates.filter(item => keep.has(dishKey(item)))
  }
  return { preferences: input.preferences, candidates }
}
