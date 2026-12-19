import type { MatchReason, RestaurantResult } from '../matching/types'
import { reasonText } from '../restaurant/presentation'
import { isRecipeMatch } from './recipePreview'

export function matchedExamples(row: RestaurantResult, zh: boolean) {
  if (row.status !== 'MATCHED') return ''
  const names = new Set<string>()
  for (const { dish, status } of row.dishes) {
    if (status !== 'MATCHED') continue
    const name = zh ? dish.nameZh || dish.nameEn : dish.nameEn || dish.nameZh
    if (name) names.add(name)
    if (names.size === 2) break
  }
  return [...names].join(zh ? '、' : ', ')
}

export function menuCount(row: RestaurantResult, zh: boolean) {
  const n = row.matchedDishCount, total = row.dishes.length
  const count = zh ? n + ' / ' + total + ' 道菜' : n + ' of ' + total + (total === 1 ? ' dish' : ' dishes')
  if (isRecipeMatch(row)) return count + (zh ? '通过菜谱初筛' : ' passed recipe screening')
  return count + (zh ? '符合条件' : (n === 1 ? ' matches' : ' match') + ' your requirements')
}

// Prefer a specific check (e.g. meat sourcing) over the generic reminder
// attached to every incomplete ingredient list. The sheet still shows all.
export function specificCheck(checks: MatchReason[]) {
  return checks.find(r => r.ruleId !== 'INGREDIENTS_INCOMPLETE' && r.ruleType !== 'cross_contact')
}

export function pendingReason(row: RestaurantResult, zh: boolean) {
  const check = specificCheck(row.pendingChecks) ?? row.pendingChecks[0]
  return check ? reasonText(check, zh) : zh ? '待核实' : 'To confirm'
}
