import type { Certification, Dish, Ingredient, Restaurant } from './types'

export const normalizeKey = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, '_')

const cuisineNames: Record<string, string> = {
  indian: '印度菜', malaysian: '马来西亚菜', cantonese: '粤菜', seafood: '海鲜',
  vietnamese: '越南菜', american: '美国菜', british: '英国菜',
}
export function cuisineName(id: string, zh: boolean) {
  return zh && Object.hasOwn(cuisineNames, id) ? cuisineNames[id] : id.charAt(0).toUpperCase() + id.slice(1).replaceAll('_', ' ')
}

export function normalizeRestaurant(row: Restaurant) {
  // The legacy false flag never established absence of a certificate.
  const legacy: Certification = row.halalCertified === true
    ? { status: 'verified', source: 'halalCertified' } : { status: 'unknown' }
  const missing: Certification = { status: 'unknown' }
  return {
    ...row,
    certifications: {
      halal: row.certifications?.halal ?? legacy,
      kosher: row.certifications?.kosher ?? missing,
    },
    venueDietType: row.venueDietType ?? 'unknown',
    cuisineTags: [...new Set(row.cuisineTags?.map(normalizeKey).filter(Boolean))],
    cuisineCountries: [...new Set(row.cuisineCountries?.map(code => code.trim().toUpperCase()).filter(Boolean))],
  }
}

// Identical rows can occur after a join. Conflicting IDs must be resolved by
// the importer, otherwise the order of the rows could hide a hard conflict.
function indexById<T extends { id: string }>(rows: readonly T[], kind: string) {
  const index = new Map<string, T>()
  for (const row of rows) {
    if (!row.id?.trim()) throw new Error('Missing ' + kind + ' ID')
    const prior = index.get(row.id)
    if (prior && JSON.stringify(prior) !== JSON.stringify(row)) throw new Error('Conflicting ' + kind + ' ID: ' + row.id)
    index.set(row.id, row)
  }
  return index
}

export function indexCatalog(restaurants: readonly Restaurant[], dishes: readonly Dish[], ingredients: readonly Ingredient[]) {
  const venues = indexById(restaurants, 'restaurant')
  const menus = new Map<string, Dish[]>()
  for (const dish of indexById(dishes, 'dish').values()) {
    if (!venues.has(dish.restaurantId)) continue // A caller may pass a subset of venues.
    const menu = menus.get(dish.restaurantId) ?? []
    menu.push(dish)
    menus.set(dish.restaurantId, menu)
  }
  return {
    restaurants: [...venues.values()].map(normalizeRestaurant),
    ingredients: indexById(ingredients, 'ingredient'),
    menus,
  }
}
