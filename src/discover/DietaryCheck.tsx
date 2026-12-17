import { Info } from 'lucide-react'
import { labels } from '../dietary-card/bilingualDictionary'
import { decide } from '../matching/reasons'
import type { DishResult, MatchingCriteria, MatchReason } from '../matching/types'
import { reasons, reasonText, statusIcon, type DisplayStatus } from '../restaurant/presentation'
import type { Extra } from './discoverFilters'

type Props = { item: DishResult; criteria: MatchingCriteria; extras: Extra[]; zh: boolean }

function CheckRow({ status, title, details, zh }: {
  status: DisplayStatus; title: string; details: string[]; zh: boolean
}) {
  const Icon = statusIcon[status]
  const text = {
    MATCHED: zh ? '未发现冲突' : 'No conflict found',
    NEEDS_CONFIRMATION: zh ? '需进一步确认' : 'Needs confirmation',
    EXCLUDED: zh ? '存在冲突' : 'Conflict detected',
    BROWSE: zh ? '暂无信息' : 'Information unavailable',
  }
  return <li data-check={status}>
    <Icon size={18} aria-hidden="true" />
    <div>
      <strong>{title}</strong>
      <p>{text[status]}</p>
      {details.map(detail => <p key={detail}>{detail}</p>)}
    </div>
  </li>
}

export function DietaryCheck({ item, criteria, extras, zh }: Props) {
  if (criteria.mode === 'unrestricted' && !extras.length) return null
  const name = (id: string) => {
    const pair = labels.get(id)
    return (zh ? pair?.textZh : pair?.textEn) ?? id.replaceAll('_', ' ')
  }
  const join = zh ? '、' : ', '
  const avoid = (ids: string[]) => (zh ? '不吃' : 'No ') + ids.map(name).join(join)
  const checks = reasons(item, zh)
  const venue = checks.filter(r => ['profile', 'venue', 'certification', 'cuisine', 'kitchen'].includes(r.ruleType))
  const recipe = checks.filter(r => r.ruleType === 'ingredient' || r.ruleType === 'evidence')
  const allergy = checks.filter(r => r.ruleType === 'allergen')
  const contact = checks.filter(r => r.ruleType === 'cross_contact')
  const excluded = [...criteria.excludedIngredients, ...criteria.excludedIngredientGroups]

  // The engine reports one shared recipe check. Keep its scope visible and
  // include cross-contact in the allergy result even when the recipe matches.
  function row(title: string, rules: MatchReason[]) {
    const { status } = decide(rules)
    const checked = recipe.some(r => r.ruleId === 'INGREDIENTS_CHECKED')
    const details = rules.filter(r => r.ruleType !== 'evidence' && r.ruleId !== 'INGREDIENTS_CHECKED')
      .map(r => reasonText(r, zh))
    return <CheckRow title={title} status={status === 'MATCHED' && !checked ? 'BROWSE' : status}
      details={details} zh={zh} />
  }

  return <section className="dish-diet">
    <h3>{zh ? '你的饮食要求核对' : 'Your Dietary Check'}</h3>
    <ul>
      {venue.map(check => <CheckRow key={check.messageEn} title={reasonText(check, zh)} zh={zh}
        status={check.ruleId === 'PROFILE_SKIPPED' ? 'BROWSE' : check.status} details={[]} />)}
      {!!excluded.length && row(avoid(excluded), recipe)}
      {!!criteria.allergens.length && row((zh ? '过敏原 · ' : 'Allergy · ') + criteria.allergens.map(name).join(join),
        [...recipe, ...allergy, ...contact])}
      {!!extras.length && <li data-check="BROWSE">
        <Info size={18} aria-hidden="true" />
        <div><strong>{avoid(extras.map(id => id === 'pork' ? 'pork_origin' : id))}</strong>
          <p>{zh ? '本次筛选仅基于已收录的配料。' : 'Session filter based on listed ingredients only.'}</p>
        </div>
      </li>}
    </ul>
  </section>
}
