import { Info } from 'lucide-react'
import type { Decision } from '../matching/types'
import { isRecipeMatch } from './recipePreview'

export function RecipeMatchNotice({ item, zh }: { item: Decision; zh: boolean }) {
  if (!isRecipeMatch(item)) return null
  const contact = item.branchChecks.some(check => check.ruleType === 'cross_contact')
  return <div className="taste-recipe-note">
    <Info size={16} aria-hidden="true" />
    <span>{zh ? '按标准菜谱匹配，未经门店核实。' : 'Based on the standard recipe. Not verified by the restaurant.'}
      {contact && <strong>{zh ? '请向门店核实过敏原及厨房交叉接触风险。'
        : 'Confirm allergens and kitchen cross-contact with staff.'}</strong>}
    </span>
  </div>
}
