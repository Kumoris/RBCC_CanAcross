import { byMenuCounts } from '../matching/matchingEngine'
import type { MatchingResult, Restaurant, RestaurantResult } from '../matching/types'
import { listingFor, type TasteMatches } from './dining'

// A profile's region is only a tie-breaker within each dietary status.
// Sort a new array so the shared result and the catalog order stay intact.
function rankedVenues(result: MatchingResult, home: string, pending: boolean, cuisines: string[]) {
  const places = pending ? result.pendingRestaurants : result.matchedRestaurants
  const affinity = (row: RestaurantResult) => home && row.restaurant.cuisineCountries?.includes(home) ? 1 : 0
  return places
    .filter(({ restaurant }) => !cuisines.length || restaurant.cuisineTags?.some(tag => cuisines.includes(tag)))
    .sort((a, b) => (pending ? 0 : byMenuCounts(a, b)) || affinity(b) - affinity(a))
}

// Standalone lookup for callers explicitly requesting a country subset.
// The page never passes a user's home country as a filter.
export function tasteOfHome(result: MatchingResult, countryFilter: string, pending = false, cuisines: string[] = []) {
  const rows = rankedVenues(result, '', pending, cuisines)
  return countryFilter ? rows.filter(r => r.restaurant.cuisineCountries?.includes(countryFilter)) : rows
}

// This classifies an existing decision for display. Use the same test on a
// direct detail URL: an unrelated menu match never establishes a venue type.
export function diningTier(row: RestaurantResult, result: TasteMatches) {
  const scope = result.dining
  if (!scope || row.status === 'EXCLUDED') return
  const kind = listingFor(row.restaurant)?.kind
  if (kind && scope.preferred.includes(kind) && scope.required.every(id => id === kind)) return 'listed'
  if (scope.required.length || result.criteria.requiredVenueType || result.criteria.requiredCertifications.length) return
  if (row.status === 'MATCHED' && row.matchedDishCount > 0) return 'alternative'
}

export function tasteSections(result: TasteMatches, home: string, cuisines: string[]) {
  const matches = rankedVenues(result, home, false, cuisines)
  const pending = rankedVenues(result, home, true, cuisines)
  const featured: RestaurantResult[] = []
  const alternatives: RestaurantResult[] = []
  if (!result.dining) return { featured, alternatives, matches, pending }

  // Deduplicate branches before grouping brands. A pending listing counts
  // in the directory but must never be subtracted from the matched total.
  const seen = new Set<string>()
  for (const row of [...matches, ...pending]) {
    const tier = diningTier(row, result)
    if (!tier || seen.has(row.restaurantId)) continue
    seen.add(row.restaurantId)
    if (tier === 'listed') featured.push(row)
    else alternatives.push(row)
  }
  return { featured, alternatives, matches: [], pending: [] }
}

export type BranchGroup = { nameZh: string; nameEn: string; branches: RestaurantResult[] }

// The city catalog has no chain ID. Prefer exact Chinese names over translations
// (e.g. "Domino's" and "Domino's Pizza"). Never group by a photo or cuisine.
function brandNames(r: Restaurant) {
  const zh = r.nameZh.normalize('NFKC').trim()
  const en = r.nameEn.normalize('NFKC').trim()
  // Match a location suffix even if a second note follows it, e.g.
  // “(市桥店)(暂停营业)”. Keep the full original name in the branch picker.
  const location = zh.indexOf('(')
  const isBranch = /(?:店|分店餐厅|广场|中心|大厦|路点?|街|楼|站|城|园|商场|湾|寮)\)/.test(zh)
  const base = location > 0 && isBranch ? zh.slice(0, location).trim() : zh
  // A few Guangzhou chains also list locations without parentheses, or use
  // two different names in the same catalog. Keep these aliases explicit.
  const nameZh = base
    .replace(/^(点都德|广州酒家|滋粥楼|嗨椒小面|炳胜公馆).+店$/, '$1')
    .replace(/^点都德(?:大茶楼|德粤楼)$/, '点都德')
    .replace(/^陶陶居(?:酒家)?(?:.+店)?$/, '陶陶居')
    .replace(/^沪上阿姨(?:·精选茶饮|鲜果茶)$/, '沪上阿姨')
    .replace(/^CHAGEE霸王茶姬$/i, '霸王茶姬')
    .replace(/^McDonald's$/i, '麦当劳')
    .replace(/^银记肠粉店$/, '银记肠粉')
  const nameEn = zh !== nameZh ? en.replace(/\s*\(.*\)$/, '')
    : en.replace(/\s*\([^()]*(?:branch|store|shop)\)$/i, '')
  return { nameZh: nameZh || nameEn, nameEn: nameEn || nameZh }
}

// Group only the already eligible, ordered branches for the current tab.
// The first occurrence determines rank. All menu decisions remain branch-local.
export function groupBranches(items: RestaurantResult[]): BranchGroup[] {
  const groups = new Map<string, BranchGroup>()
  for (const item of items) {
    const names = brandNames(item.restaurant)
    const key = names.nameZh.replace(/\s+/g, '').toLowerCase()
    const id = key && !item.restaurant.mock ? 'brand:' + key : 'venue:' + item.restaurantId
    const group = groups.get(id)
    if (group) group.branches.push(item)
    else groups.set(id, { ...names, branches: [item] })
  }
  return [...groups.values()]
}
