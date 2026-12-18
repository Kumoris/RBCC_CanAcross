import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { discoveryCuisines, matchesTaste, searchDimensions, type Interpretation } from './searchIntent'
import { dishKey } from '../discover/adapter'
import { emptyFilters, filterDishes, type Filters } from '../discover/discoverFilters'
import { dishTags, tagLabel } from '../discover/dishPresentation'
import { cuisineName, normalizeKey } from '../matching/catalog'
import { ingredientPaths } from '../matching/ingredientRules'
import type { Dish, DishResult, Ingredient, MatchingResult, Restaurant, RestaurantResult } from '../matching/types'
import { districtName, restaurantName } from '../restaurant/presentation'

export type Tab = 'all' | 'dishes' | 'restaurants'
export type SearchFilters = { dishes: Filters; cuisines: string[]; districts: string[]; interpreted?: Interpretation }
export const noFilters: SearchFilters = { dishes: emptyFilters, cuisines: [], districts: [] }

export function normalize(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

// Each record gets just its strongest match. Ties retain the input order.
function relevance(keyword: string, names: (string | undefined)[], metadata: (string | undefined)[]) {
  const values = names.map(name => normalize(name ?? ''))
  if (values.includes(keyword)) return 4
  if (values.some(name => name.startsWith(keyword))) return 3
  if (values.some(name => name.includes(keyword))) return 2
  return metadata.some(field => field && normalize(field).includes(keyword)) ? 1 : 0
}

function dishFields(dish: Dish, ingredients: ReadonlyMap<string, Ingredient>) {
  const fields = dishTags(dish, true).flatMap(tag => [tag, tagLabel(tag, true)])
  for (const { item } of ingredientPaths(dish, ingredients)) {
    if (item) fields.push(item.nameEn, item.nameZh, ...(item.aliases ?? []))
  }
  return fields
}

// Some listings supply just a cuisine display name, with no structured tags.
export function searchCuisines(r: Restaurant) {
  if (r.cuisineTags?.length) return r.cuisineTags.map(normalizeKey)
  return r.cuisine ? [normalizeKey(r.cuisine)] : []
}

function venueMatch(r: Restaurant, keyword: string) {
  const score = relevance(keyword, [r.nameEn, r.nameZh, r.displayName, restaurantName(r, false)], [
    r.cuisine, r.district, districtName(r, true), r.businessArea,
    ...searchCuisines(r).flatMap(tag => [cuisineName(tag, false), cuisineName(tag, true)]),
  ])
  if (score) return { score, signatureOnly: false }
  const raw = r.signatureDishesRaw
  const signatures = [...(r.signatureDishes ?? []), ...(Array.isArray(raw) ? raw : [raw])]
  return { score: relevance(keyword, [], signatures), signatureOnly: true }
}

export type DishHit = DishResult & { restaurant: Restaurant; restaurantId: string; score: number }
type VenueHit = RestaurantResult & { score: number; signatureOnly: boolean }

function group<T extends { score: number; status: DishResult['status']; restaurantId: string }>(hits: T[], filtered: T[], nearest?: boolean) {
  const ranked = filtered.filter(row => row.status !== 'EXCLUDED').sort((a, b) => b.score - a.score)
  if (nearest) ranked.sort((a, b) =>
    (previewDistanceMeters[a.restaurantId] ?? Infinity) - (previewDistanceMeters[b.restaurantId] ?? Infinity))
  return {
    matches: ranked.filter(row => row.status === 'MATCHED'),
    pending: ranked.filter(row => row.status === 'NEEDS_CONFIRMATION'),
    found: hits.length,
    available: hits.filter(row => row.status !== 'EXCLUDED').length,
  }
}

export function searchCatalog(result: MatchingResult, ingredients: ReadonlyMap<string, Ingredient>,
  query: string, filters: SearchFilters = noFilters, options?: { radiusKm: number | null; nearest: boolean }) {
  const { interpreted, cuisines, districts } = filters
  const keyword = normalize(interpreted ? interpreted.search ?? '' : query)
  const dishes = new Map<string, DishHit>()
  const restaurants = new Map<string, VenueHit>()
  // Excluded hits are used only to distinguish a dietary conflict from no keyword matches.
  for (const venue of [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]) {
    const { restaurant, restaurantId } = venue
    const match = keyword ? venueMatch(restaurant, keyword) : { score: 1, signatureOnly: false }
    if (match.score) restaurants.set(restaurantId, { ...venue, ...match })
    for (const item of venue.dishes) {
      const { dish } = item
      const score = keyword ? relevance(keyword, [dish.nameEn, dish.nameZh], dishFields(dish, ingredients)) : 1
      if (score) {
        const hit = { ...item, restaurant, restaurantId, score }
        dishes.set(dishKey(hit), hit)
      }
    }
  }
  const food = [...dishes.values()]
  const places = [...restaurants.values()]
  function withinRadius(restaurant: Restaurant) {
    const radius = interpreted?.radiusKm ?? options?.radiusKm
    if (radius == null) return true
    const meters = restaurant.mock ? previewDistanceMeters[restaurant.id] : undefined
    return meters != null && meters <= radius * 1000
  }
  function matchesPlace(restaurant: Restaurant, dish?: Dish) {
    if (districts.length && !districts.includes(restaurant.district ?? '')) return false
    if (!withinRadius(restaurant)) return false
    if (!cuisines.length) return true
    const tags = searchCuisines(restaurant)
    if (!interpreted) return tags.some(id => cuisines.includes(id))
    return (dish?.isGuangzhouClassic && cuisines.includes('cantonese')) ||
      discoveryCuisines(restaurant, tags).some(id => cuisines.includes(id))
  }

  // Ordinary keyword search keeps its independent dish and venue controls.
  // For interpreted requests, a menu preference must match an eligible
  // dish at the venue, never an excluded dish or a signature listing.
  const filtered = filterDishes(food, filters.dishes, searchDimensions).filter(({ dish, restaurant }) =>
    !interpreted ? withinRadius(restaurant) : matchesPlace(restaurant, dish) && matchesTaste(dish, ingredients, interpreted))
  const needsMenu = interpreted && (interpreted.intensity || interpreted.spiciness ||
    Object.values(filters.dishes).some(values => values.length))
  const menuMatches = new Set<string>()
  if (needsMenu) {
    for (const row of filtered) {
      if (row.status === restaurants.get(row.restaurantId)?.status) menuMatches.add(row.restaurantId)
    }
  }
  const venues = places.filter(venue => matchesPlace(venue.restaurant) && (!needsMenu || menuMatches.has(venue.restaurantId)))
  return {
    hasKeyword: !!keyword,
    dishes: group(food, filtered, options?.nearest),
    restaurants: group(places, venues, options?.nearest),
  }
}

export function summary(results: ReturnType<typeof searchCatalog>, tab: Tab) {
  const { dishes, restaurants } = results
  const groups = tab === 'all' ? [dishes, restaurants] : [results[tab]]
  const counts = { dishes: dishes.matches.length, restaurants: restaurants.matches.length,
    all: dishes.matches.length + restaurants.matches.length }
  const pending = groups.reduce((n, group) => n + group.pending.length, 0)
  const empty = counts[tab] ? undefined : pending ? 'pending' : groups.some(g => g.available) ? 'filters'
    : groups.some(g => g.found) ? 'diet' : 'keyword'
  return { counts, pending, empty }
}

export function clearFilters(filters: SearchFilters, tab: Tab): SearchFilters {
  if (tab === 'dishes') return { ...filters, dishes: emptyFilters }
  if (tab === 'restaurants') return { ...noFilters, dishes: filters.dishes }
  return noFilters
}
