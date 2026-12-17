import type { ReactNode } from 'react'
import type { DishResult, MatchingCriteria, MatchReason, RestaurantResult } from '../matching'

type Name = { nameZh: string; nameEn: string }
export type CommunicationData = {
  restaurant: Name
  dish?: Name
  conflicts?: MatchReason[]
  requirements: Pick<MatchingCriteria, 'requiredCertifications' | 'requiredVenueType' | 'requiredChecks' |
    'excludedIngredients' | 'excludedIngredientGroups' | 'customRestrictions' | 'unresolvedRestrictions'>
  allergens: string[]
  uncertainAllergens: boolean
  pendingChecks: MatchReason[]
  questions: { zh: string; en: string; ruleId?: string }[]
}
export type CommunicationSlot = (data: CommunicationData) => ReactNode

// Questions about the user's own unfinished answers aren't addressed to the kitchen.
const questions = new Map<string, [string, string]>([
  ['HALAL_CERTIFICATION', ['请问这家门店目前有有效的清真认证吗？', 'Does this branch have current halal certification?']],
  ['KOSHER_CERTIFICATION', ['请问这家门店目前有有效的犹太洁食认证吗？', 'Does this branch have current kosher certification?']],
  ['VEGETARIAN_VENUE', ['请问整家店都只提供素食吗？', 'Is the entire restaurant vegetarian?']],
  ['VEGAN_VENUE', ['请问整家店都只提供纯素食物吗？', 'Is the entire restaurant vegan?']],
  ['MEAT_DAIRY_SEPARATION', ['请问肉类与乳制品是否分开处理？', 'Are meat and dairy handled separately?']],
  ['CROSS_CONTACT_FRYER', ['请问是否与其他食物共用油锅？', 'Is the fryer shared with other foods?']],
  ['CROSS_CONTACT_UTENSILS', ['请问是否与其他食物共用器具？', 'Are utensils shared with other foods?']],
  ['CROSS_CONTACT_PREPARATION', ['请问是否使用独立的备餐区？', 'Is there a separate preparation area?']],
  ['MENU_MISSING', ['可以看一下这家店的菜单吗？', 'Could I see the menu for this branch?']],
  ['CUISINE', ['请问店内提供哪些菜系？', 'Which cuisines do you serve?']],
  ['VEGAN_VENUE_RECIPE', ['请帮我核实配方中是否有动物来源的成分。', 'Could you check the recipe for animal-derived ingredients?']],
  ['INFERRED_INGREDIENT', ['请问可以核对实际使用的配料吗？', 'Could you confirm which ingredients are actually used?']],
])

export function communicationData(venue: RestaurantResult, criteria: MatchingCriteria, item?: DishResult): CommunicationData {
  const { restaurant } = venue
  const { requiredCertifications, requiredVenueType, requiredChecks, excludedIngredients, excludedIngredientGroups,
    customRestrictions, unresolvedRestrictions, allergens, uncertainAllergens } = criteria
  const pendingChecks = (item ?? venue).pendingChecks.filter(r => r.ruleId !== 'PROFILE_SKIPPED')
  const prompts = new Map<string, CommunicationData['questions'][number]>()
  for (const check of pendingChecks) {
    if (check.ruleType === 'profile') continue
    if (check.ruleId === 'UNSPECIFIED_ALLERGEN') {
      prompts.set(check.messageZh, { ruleId: check.ruleId, zh: check.messageZh, en: check.messageEn })
      continue
    }
    const [zh, en] = questions.get(check.ruleId) ?? (check.ruleType === 'kitchen'
      ? ['可以说明厨房处理食材的方式吗？', 'Could you explain how the kitchen handles ingredients?']
      : ['可以确认完整配料，包括酱料、用油和汤底吗？', 'Could you confirm all ingredients, including sauces, oils and broth?'])
    prompts.set(zh, { zh, en, ruleId: check.ruleId })
  }
  return structuredClone({
    restaurant: { nameZh: restaurant.nameZh, nameEn: restaurant.nameEn },
    dish: item && { nameZh: item.dish.nameZh, nameEn: item.dish.nameEn },
    conflicts: (item ?? venue).conflicts,
    requirements: { requiredCertifications, requiredVenueType, requiredChecks, excludedIngredients,
      excludedIngredientGroups, customRestrictions, unresolvedRestrictions },
    allergens, uncertainAllergens, pendingChecks, questions: [...prompts.values()],
  })
}
