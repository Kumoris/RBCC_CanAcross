import { useId, useState, type ReactNode } from 'react'
import { ChefHat, ChevronDown, CircleAlert, CircleCheck, Info, ShieldAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { BilingualTag, DishDetailRecord } from '../api/catalogApi'
import { tags, sensory_and_culinary_vocab } from '../../backend/catalog_data/rules/atomic_tags_taxonomy.json'

type Props = { dish: DishDetailRecord; zh: boolean }
const taxonomy: Record<string, { parents: string[] }> = tags

// Reduce ancestors only within a single evidence level. Matching still uses the full tag sets.
export function specificTags(items: BilingualTag[]) {
  const ancestors = new Set<string>()
  function visit(id: string) {
    for (const parent of taxonomy[id]?.parents ?? []) {
      if (ancestors.has(parent)) continue
      ancestors.add(parent)
      visit(parent)
    }
  }
  items.forEach(item => visit(item.id))
  return items.filter(item => !ancestors.has(item.id))
}

const statuses = {
  MATCHED: { icon: CircleCheck, en: 'Matches your preferences', zh: '符合当前饮食要求' },
  NEEDS_CONFIRMATION: { icon: CircleAlert, en: 'Confirmation needed', zh: '需要核实' },
  EXCLUDED: { icon: TriangleAlert, en: 'Dietary conflict found', zh: '存在饮食要求冲突' },
  BROWSE: { icon: Info, en: 'Browsing only', zh: '仅供浏览' },
}

export function DietaryCompatibility({ dish, zh, browse }: Props & { browse: boolean }) {
  const lang = zh ? 'zh' : 'en'
  const status = browse ? 'BROWSE' : dish.status
  const { icon: Icon, [lang]: heading } = statuses[status]
  const messages = new Set<string>()
  const possible = new Set<string>()
  const confirmed = new Set<string>()
  // Only group checks when the allergen matrix supports that exact level of certainty.
  // Keep the original reason for unknowns, venue checks and other dietary restrictions.
  if (!browse) {
    for (const reason of [...dish.conflicts, ...dish.pendingChecks, ...dish.matchedRules]) {
      if (reason.ruleId === 'NO_INGREDIENT_RULES' || reason.ruleId === 'INGREDIENTS_CHECKED') continue
      if (reason.ruleType === 'allergen' && reason.ingredientId) {
        const conflict = reason.status === 'EXCLUDED' && reason.possible === false
        const potential = reason.status === 'NEEDS_CONFIRMATION' && reason.possible === true
        const allergens = conflict ? dish.allergens.confirmed : potential ? dish.allergens.likelyHidden : []
        const hit = allergens.find(tag => tag.id === reason.ingredientId)
        if (hit) {
          const group = conflict ? confirmed : possible
          group.add(hit[lang])
          continue
        }
      }
      messages.add(zh ? reason.messageZh : reason.messageEn)
    }
  }
  const contains = status === 'EXCLUDED' && dish.conflicts.some(c =>
    (c.ruleType === 'ingredient' || c.ruleType === 'allergen') && c.possible === false)
  const noRules = dish.matchedRules.some(r => r.ruleId === 'NO_INGREDIENT_RULES')
  const reference = zh ? '仅供参考，具体做法因餐厅而异。' : 'Restaurant recipes may vary.'
  const incomplete = !dish.confirmedTags.length && !dish.factEntries.some(f => f.status === 'confirmed')
  const explanation = {
    BROWSE: zh ? '尚未核对饮食要求。' : 'Dietary preferences haven’t been checked.',
    MATCHED: noRules ? (zh ? '未设置特殊饮食要求。' : 'No dietary restrictions set.')
      : incomplete ? (zh ? '配料信息不完整，请向店员核实。' : 'Ingredient information is incomplete. Check with staff.')
        : (zh ? '参考配方中未发现与当前饮食要求冲突的成分。' : 'No conflicts found in the reference recipe.'),
    NEEDS_CONFIRMATION: possible.size
      ? (zh ? '点单前请向店员核实配料，包括用油、酱料和汤底。' : 'Ask staff about ingredients, including oils, sauces and stock, before ordering.')
      : (zh ? '点单前请向店员核实配料和做法。' : 'Check ingredients and preparation with staff before ordering.'),
    EXCLUDED: zh ? '根据当前饮食要求，不建议点这道菜。' : 'This dish isn’t recommended for your dietary preferences.',
  }[status]

  function group(label: string, values: Set<string>) {
    return values.size > 0 && <p><strong>{label}</strong> {[...values].join(zh ? '、' : ', ')}</p>
  }
  return <section className="dish-compatibility" data-match={status}>
    <Icon size={23} aria-hidden="true" />
    <div>
      <h3>{contains ? (zh ? '含有忌口成分' : 'Contains restricted ingredients') : heading}</h3>
      {group(zh ? '参考配方确认含有的过敏原' : 'Confirmed allergens in the reference recipe', confirmed)}
      {group(zh ? '可能含有的过敏原' : 'Possible allergens', possible)}
      {[...messages].map(text => <p key={text}>{text}</p>)}
      {status === 'NEEDS_CONFIRMATION'
        ? (possible.size > 0 || !messages.size) && <p>{explanation}</p>
        : <p>{explanation} {reference}</p>}
    </div>
  </section>
}

function Accordion({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  return <section>
    <h3><button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      <Icon size={20} aria-hidden="true" />{title}<ChevronDown size={19} aria-hidden="true" />
    </button></h3>
    <div id={id} className="dish-fold" aria-hidden={!expanded}>
      <div>{children}</div>
    </div>
  </section>
}

export function RecipeDetails({ dish, zh }: Props) {
  const lang = zh ? 'zh' : 'en'
  const join = (labels: string[]) => [...new Set(labels.filter(Boolean))].join(zh ? '、' : ', ')
  const labels = (items: BilingualTag[]) => join(items.map(item => item[lang]))
  function ingredients(status: 'confirmed' | 'likely_hidden', items: BilingualTag[]) {
    const facts = dish.factEntries.filter(f => f.status === status)
    const directTags = facts.flatMap(fact => fact.tags)
    const names = specificTags(items.length ? items : directTags).map(tag => tag[lang])
    // Ingredient facts without classification tags would otherwise disappear.
    for (const fact of facts) {
      if (!fact.tags.length) {
        const name = fact.refId.replace(/^(ING|BASE)_/, '').replaceAll('_', ' ').toLowerCase()
        names.unshift(zh ? fact.labelZh : name.charAt(0).toUpperCase() + name.slice(1))
      }
    }
    return join(names.length ? names : facts.map(f => f.labelZh))
  }
  const confirmed = ingredients('confirmed', dish.confirmedTags)
  const possible = ingredients('likely_hidden', dish.likelyHiddenTags)
  const methods = join(dish.cookingMethods.map(id =>
    sensory_and_culinary_vocab.cooking_methods.find(m => m.id === id)?.[lang] ?? id.replaceAll('_', ' ')))
  const tips = zh || !dish.actionableTipsEn?.length ? dish.actionableTipsZh : dish.actionableTipsEn
  const unknown = zh ? '暂无可靠信息' : 'No information recorded'
  const { allergens } = dish
  return <div className="dish-accordions">
    <Accordion icon={ChefHat} title={zh ? '配料与做法' : 'Ingredients & preparation'}>
      <dl>
        <dt>{zh ? '参考配方中已知的配料' : 'Known ingredients in the reference recipe'}</dt>
        <dd>{confirmed || unknown}</dd>
        {possible && <><dt>{zh ? '可能添加的配料' : 'Possible additional ingredients'}</dt><dd>{possible}</dd></>}
        {methods && <><dt>{zh ? '制作方式' : 'Preparation'}</dt><dd>{methods}</dd></>}
        {!!tips.length && <><dt>{zh ? '点单提示' : 'Ordering tips'}</dt>
          <dd>{tips.map(tip => <p key={tip}>{tip}</p>)}</dd></>}
      </dl>
    </Accordion>
    <Accordion icon={ShieldAlert} title={zh ? '过敏原详情' : 'Allergen details'}>
      <dl>
        <dt>{zh ? '参考配方中确认含有的过敏原' : 'Confirmed allergens in the reference recipe'}</dt>
        <dd>{labels(allergens.confirmed) || (zh ? '暂无确认记录' : 'None confirmed')}</dd>
        <dt>{zh ? '可能含有' : 'May contain'}</dt>
        <dd>{labels(allergens.likelyHidden) || unknown}</dd>
        <dt>{zh ? '信息未知或未经核实' : 'Unknown or unverified'}</dt>
        <dd>{labels(allergens.unknown) || (zh ? '具体餐厅的配方未经核实。' : 'The restaurant’s recipe is unverified.')}</dd>
      </dl>
    </Accordion>
  </div>
}
