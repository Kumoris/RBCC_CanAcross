import type { Certification, Dish, Ingredient, Restaurant } from './types'

export const normalizeKey = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, '_')

const cuisineNames: Record<string, [string, string]> = {
  indian: ['印度菜', 'Indian'],
  indian_cuisine: ['印度菜', 'Indian'],
  malaysian: ['马来西亚菜', 'Malaysian'],
  cantonese: ['粤菜', 'Cantonese'],
  cantonese_cuisine: ['粤菜', 'Cantonese'],
  cantonese_dessert_tong_sui: ['广式糖水甜品', 'Cantonese Dessert'],
  chaoshan_cuisine: ['潮汕菜', 'Chaoshan'],
  sichuan_hunan_hotpot: ['川湘/火锅', 'Sichuan, Hunan & Hotpot'],
  chinese_general: ['中餐/地方菜', 'Chinese'],
  halal_mideast_northwest: ['清真/西北/中东', 'Halal & Middle Eastern'],
  pure_vegetarian_venue: ['素食馆', 'Vegetarian'],
  southeast_asian: ['东南亚菜', 'Southeast Asian'],
  japanese_cuisine: ['日料', 'Japanese'],
  korean_cuisine: ['韩餐', 'Korean'],
  western_fast_food: ['西餐/快餐', 'Western & Fast Food'],
  cafe_tea_beverage: ['咖啡/茶饮', 'Cafe & Tea'],
  other_dining: ['其他特色餐饮', 'Other Dining'],
  seafood: ['海鲜', 'Seafood'],
  vietnamese: ['越南菜', 'Vietnamese'],
  american: ['美国菜', 'American'],
  british: ['英国菜', 'British'],
}
export function cuisineName(id: string, zh: boolean) {
  if (Object.hasOwn(cuisineNames, id)) return cuisineNames[id][zh ? 0 : 1]
  return id.charAt(0).toUpperCase() + id.slice(1).replaceAll('_', ' ')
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
