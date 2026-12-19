import type { DishResult } from '../matching/types'
import { dishReason, reasonText, statusName } from '../restaurant/presentation'
import { diningLabel, menuEvidenceFor, type DiningScope } from './dining'
import { specificCheck } from './cardEvidence'
import { isRecipeMatch } from './recipePreview'

export function alternativeNotice(scope: DiningScope, zh: boolean) {
  const label = scope.preferred.map(id => diningLabel(id, zh)).join(zh ? '或' : ' or ')
  return zh ? '仅按参考菜谱初筛，未经门店核实。请确认是否提供' + label + '餐饮，以及实际配料和做法。'
    : 'Recipes only. Confirm ingredients, preparation and whether the restaurant serves ' + label + ' meals.'
}

// A recipe preview is still MATCHED for counting. Use its actual evidence
// for the on-screen label, never a claim about the branch's kitchen.
export function dishEvidence(item: DishResult, zh: boolean) {
  if (isRecipeMatch(item)) return {
    label: zh ? '通过菜谱初筛' : 'Recipe match',
    reason: zh ? '未经门店核实' : 'Unverified by restaurant',
  }
  const check = (item.status === 'NEEDS_CONFIRMATION' && specificCheck(item.pendingChecks)) || dishReason(item)
  const question = check?.ruleId === 'INGREDIENTS_INCOMPLETE' && menuEvidenceFor(item.dish)?.question
  return {
    label: statusName(item.status, zh),
    reason: question ? question[zh ? 'zh' : 'en'] : check && reasonText(check, zh),
  }
}
