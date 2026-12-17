import { indexCatalog } from './catalog'
import { matchDish } from './dishMatcher'
import { normalizeProfile } from './normalizeProfile'
import { decide, reason } from './reasons'
import { checkVenue } from './venueRules'
import type {
  Dish, DishResult, Ingredient, MatchingProfile, MatchingResult, MatchStatus, Restaurant, RestaurantResult,
} from './types'

export function byMenuCounts(a: RestaurantResult, b: RestaurantResult) {
  return b.matchedDishCount - a.matchedDishCount || a.pendingDishCount - b.pendingDishCount
}

export function matchRestaurants(profile: MatchingProfile, restaurants: readonly Restaurant[], dishes: readonly Dish[],
  ingredients: readonly Ingredient[], options: { asOf?: string; order?: 'counts' | 'catalog' } = {}): MatchingResult {
  const catalog = indexCatalog(restaurants, dishes, ingredients)
  const criteria = normalizeProfile(profile, ingredients)
  const groups: Record<MatchStatus, RestaurantResult[]> = { MATCHED: [], NEEDS_CONFIRMATION: [], EXCLUDED: [] }

  for (const restaurant of catalog.restaurants) {
    const venue = checkVenue(restaurant, criteria, options.asOf)
    const checks = [...venue.conflicts, ...venue.pendingChecks, ...venue.matchedRules]
    const menu = catalog.menus.get(restaurant.id) ?? []
    const byStatus: Record<MatchStatus, string[]> = { MATCHED: [], NEEDS_CONFIRMATION: [], EXCLUDED: [] }
    const results = menu.map((dish): DishResult => {
      // Use the effective status everywhere, including individual dish IDs.
      // When the entire branch is excluded there is no dish-level override.
      let decision = venue
      if (venue.status !== 'EXCLUDED') {
        const item = matchDish(dish, criteria, catalog.ingredients, restaurant)
        decision = decide([...checks, ...item.conflicts, ...item.pendingChecks, ...item.matchedRules])
      }
      byStatus[decision.status].push(dish.id)
      return { dish, dishId: dish.id, ...decision }
    })

    const { MATCHED: matched, NEEDS_CONFIRMATION: pending, EXCLUDED: excluded } = byStatus
    if (!menu.length) checks.push(reason('MENU_MISSING', 'menu', 'NEEDS_CONFIRMATION',
      '尚未收录该店菜单。', 'No menu has been recorded for this branch.'))
    else if (matched.length) checks.push(reason('MENU_MATCH', 'menu', 'MATCHED',
      '已收录菜单中有 ' + matched.length + ' 道菜符合条件。', 'Matching dishes on this menu · ' + matched.length))
    else if (excluded.length === menu.length && venue.status !== 'EXCLUDED') checks.push(reason(
      'MENU_CONFLICT', 'menu', 'EXCLUDED', '已收录的菜品均有冲突。', 'Every recorded dish conflicts with a requirement.'))
    else if (venue.status === 'MATCHED') {
      // Expose the actual missing information, without promoting one dish's
      // exclusion to a conflict for the entire restaurant.
      const seen = new Set<string>()
      for (const item of results) {
        if (item.status !== 'NEEDS_CONFIRMATION') continue
        for (const check of item.pendingChecks) {
          if (seen.has(check.messageEn)) continue
          checks.push(check)
          seen.add(check.messageEn)
        }
      }
    }
    const decision = decide(checks)
    groups[decision.status].push({
      restaurantId: restaurant.id, restaurant, ...decision, dishes: results,
      matchedDishIds: matched, pendingDishIds: pending, excludedDishIds: excluded,
      matchedDishCount: matched.length, pendingDishCount: pending.length, excludedDishCount: excluded.length,
    })
  }
  const { MATCHED: matchedRestaurants, NEEDS_CONFIRMATION: pendingRestaurants, EXCLUDED: excludedRestaurants } = groups
  // Preserve the standalone API's default order. The shared UI requests raw groups.
  if (options.order !== 'catalog') matchedRestaurants.sort(byMenuCounts)
  return {
    criteria, matchedRestaurants, pendingRestaurants, excludedRestaurants,
    summary: {
      total: catalog.restaurants.length, matched: matchedRestaurants.length,
      pending: pendingRestaurants.length, excluded: excludedRestaurants.length,
    },
  }
}
