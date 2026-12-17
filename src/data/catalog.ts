import { mockCatalog } from './mock'
import { normalizeKey } from '../matching/catalog'

// Raw fixtures only. No profile, matching decisions or session filters here.
export const catalog = mockCatalog
export function cuisineOptions(data: typeof catalog) {
  return [...new Set(data.restaurants.flatMap(r => r.cuisineTags ?? []).map(normalizeKey).filter(Boolean))].sort()
}
