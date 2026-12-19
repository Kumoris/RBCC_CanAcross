import type { Decision, DishResult, MatchingResult, MatchReason, RestaurantResult } from '../matching/types'
import { reason } from '../matching/reasons'
import { listingFor, menuEvidenceFor, recipeSource } from './dining'

// Taste of Home only. Standard recipes support a preliminary ingredient match.
// Keep the original branch checks for staff questions, separate from the
// display status. Never change the catalog or the shared engine's decisions.
type Preview = { branchChecks: MatchReason[] }

export function isRecipeMatch<T extends Decision>(row: T): row is T & Preview {
  return row.status === 'MATCHED' && 'branchChecks' in row
}

export function forStaff<T extends Decision>(row: T): T {
  return isRecipeMatch(row) ? { ...row, status: 'NEEDS_CONFIRMATION', pendingChecks: row.branchChecks } : row
}

function branchOnly(check: MatchReason) {
  if (check.status !== 'NEEDS_CONFIRMATION') return false
  return (check.ruleId === 'INGREDIENTS_INCOMPLETE' &&
    (check.evidenceSource === 'gz_standard_recipe' || check.evidenceSource === recipeSource)) ||
    (check.ruleType === 'cross_contact' && ['CROSS_CONTACT_FRYER', 'CROSS_CONTACT_UTENSILS',
      'CROSS_CONTACT_PREPARATION'].includes(check.ruleId))
}

function previewDish(row: DishResult, catalogVenue: boolean): DishResult {
  const { dish, pendingChecks } = row
  const evidence = menuEvidenceFor(dish)
  const standard = dish.ingredientEvidence === 'gz_standard_recipe' && (catalogVenue || evidence?.catalogId)
  const referenced = evidence?.recipeUrl && dish.ingredientEvidence === recipeSource
  if (row.status !== 'NEEDS_CONFIRMATION' || row.conflicts.length ||
      (!standard && !referenced) || !dish.ingredients?.length ||
      !pendingChecks.length || !pendingChecks.every(branchOnly)) return row
  const preview: DishResult & Preview = {
    ...row, status: 'MATCHED', pendingChecks: [], branchChecks: pendingChecks,
  }
  return preview
}

function previewVenue(row: RestaurantResult): RestaurantResult {
  const catalogVenue = row.restaurant.evidence === 'gz_venue'
  if (row.status === 'EXCLUDED' || row.conflicts.length || (!catalogVenue && !listingFor(row.restaurant))) return row
  // Each dish inherits the engine's branch requirements. An unknown required
  // certificate or a missing kitchen requirement still blocks every dish.
  const dishes = row.dishes.map(dish => previewDish(dish, catalogVenue))
  const promoted = dishes.filter(isRecipeMatch)
  if (!promoted.length) return row
  const matchedDishIds = dishes.filter(d => d.status === 'MATCHED').map(d => d.dishId)
  const pendingDishIds = dishes.filter(d => d.status === 'NEEDS_CONFIRMATION').map(d => d.dishId)
  const count = matchedDishIds.length
  const menu = reason('MENU_MATCH', 'menu', 'MATCHED', count + ' 道菜符合条件。',
    count + ' matching dishes', catalogVenue ? { evidenceSource: 'gz_standard_recipe' } : {})
  // A missing or ambiguous ingredient in another dish stays with that dish.
  const checks = new Map<string, MatchReason>()
  for (const item of promoted) {
    for (const check of item.branchChecks) checks.set(check.ruleId, check)
  }
  const preview: RestaurantResult & Preview = {
    ...row, dishes, status: 'MATCHED', matchedDishIds, pendingDishIds,
    matchedDishCount: count, pendingDishCount: pendingDishIds.length,
    matchedRules: [...row.matchedRules.filter(r => r.ruleId !== 'MENU_MATCH'), menu],
    pendingChecks: [], branchChecks: [...checks.values()],
  }
  return preview
}

export function recipePreview(result: MatchingResult): MatchingResult {
  if (result.criteria.mode === 'browse') return result
  const matchedRestaurants = result.matchedRestaurants.map(previewVenue)
  const pendingRestaurants: RestaurantResult[] = []
  for (const restaurant of result.pendingRestaurants) {
    const row = previewVenue(restaurant)
    if (row.status === 'MATCHED') matchedRestaurants.push(row)
    else pendingRestaurants.push(row)
  }
  return {
    ...result, matchedRestaurants, pendingRestaurants,
    summary: { ...result.summary, matched: matchedRestaurants.length, pending: pendingRestaurants.length },
  }
}
