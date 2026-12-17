import { BadgeCheck, CircleHelp, FileText, Info, Sparkles } from 'lucide-react'
import { ingredientPaths, normalizeTag, tagLabelZh } from '../matching/ingredientRules'
import type { DishResult, Ingredient, Restaurant } from '../matching/types'
import { ContactFacts } from '../restaurant/RestaurantFacts'
import { reasonText } from '../restaurant/presentation'

const noteTranslations = new Map([
  ['Pork fat is often added to the shrimp filling.', '虾馅中常加入猪油。'],
  ['The filling may include crushed peanuts.', '馅料中可能含有花生碎。'],
  ['The broth is often made with pork bones.', '汤底常用猪骨熬制。'],
  ['Optional garnish', '可选配料'],
  ['Broth recipe missing', '尚未收录汤底配方。'],
])

type Props = {
  item: DishResult
  restaurant: Restaurant
  ingredients: ReadonlyMap<string, Ingredient>
  zh: boolean
}

export function IngredientBreakdown({ item, restaurant, ingredients, zh }: Props) {
  const { dish } = item
  const noteText = (value: string) => {
    const text = dish.mock ? value.replace(/^\[Mock\] /, '') : value
    return zh ? noteTranslations.get(text) ?? text : text
  }
  const groups = {
    merchant_confirmed: { title: zh ? '餐厅已确认' : 'Restaurant Confirmed', Icon: BadgeCheck },
    brand_disclosed: { title: zh ? '品牌披露' : 'Brand Disclosed', Icon: FileText },
    ai_inferred: { title: zh ? 'AI 推测 · 可能含有' : 'AI-inferred · May contain', Icon: Sparkles },
    possible: { title: zh ? '可能含有' : 'May contain', Icon: CircleHelp },
    unknown: { title: zh ? '尚未核实' : 'Unverified information', Icon: CircleHelp },
  }
  type Group = keyof typeof groups
  const byId = new Map<string, Group>()
  const notes = new Set<string>()
  const blends = new Map<string, string[]>()
  const fields = {
    ingredients: '', compoundIngredients: zh ? '复合配料' : 'Blend', sauces: zh ? '酱料' : 'Sauce',
    broth: zh ? '汤底' : 'Broth', cookingOil: zh ? '烹调用油' : 'Cooking oil',
    allergens: zh ? '标注过敏原' : 'Declared allergen', mayContain: '',
  }
  function name(id: string) {
    const ingredient = ingredients.get(id)
    const fallback = id.replaceAll('_', ' ')
    return zh ? ingredient?.nameZh ?? tagLabelZh(normalizeTag(id), fallback) : ingredient?.nameEn ?? fallback
  }

  // A source belongs to the listed blend, not to each component of its recipe.
  for (const { id, path, item: ingredient, ref, possible, field } of ingredientPaths(dish, ingredients)) {
    if (ingredient?.components?.length) blends.set(id, ingredient.components)
    if (path.length > 1) continue
    const source = ref.source
    const group = possible && source !== 'ai_inferred' ? 'possible'
      : ingredient && source && Object.hasOwn(groups, source) ? source : 'unknown'
    if (ingredient || possible || field === 'allergens') {
      if (!byId.has(id) || byId.get(id) === 'unknown') byId.set(id, group)
    }
    if (fields[field]) notes.add(fields[field] + ' · ' + name(id))
    if (ref.reason) notes.add(name(id) + ' · ' + noteText(ref.reason))
    if (possible && (source === 'merchant_confirmed' || source === 'brand_disclosed')) {
      notes.add(name(id) + ' · ' + groups[source].title + (zh ? '可能含有' : ' as a possibility'))
    }
  }

  const issues = item.pendingChecks.filter(check => check.ruleType === 'evidence')
  for (const check of issues) notes.add(reasonText(check, zh))
  const evidence = dish.ingredientEvidence
  if (issues.length && evidence && !(dish.mock && evidence.startsWith('[Mock] Original demo menu /'))) {
    notes.add(noteText(evidence))
  }
  const contacts = [dish.crossContact, restaurant.kitchenPractices?.crossContact]
  const contactChecked = [...item.pendingChecks, ...item.conflicts, ...item.matchedRules]
    .some(check => check.ruleType === 'cross_contact')

  return <section className="dish-ingredients">
    <h3>{zh ? '配料明细' : 'Ingredient Breakdown'}</h3>
    {!byId.size && <p>{zh ? '暂无这道菜的配料信息。' : 'Ingredient information is not yet available for this dish.'}</p>}
    {(Object.keys(groups) as Group[]).map(key => {
      const ids = [...byId].filter(([, group]) => group === key).map(([id]) => id)
      if (!ids.length) return null
      const { title, Icon } = groups[key]
      return <div key={key} data-source={key}>
        <h4><Icon size={17} aria-hidden="true" />{title}</h4>
        <ul className="dish-attributes">
          {ids.map(id => <li key={id} className="dish-tag">{name(id)}</li>)}
        </ul>
        {key === 'ai_inferred' && <p>{zh ? '这些配料可能用于此菜，但尚未经这家餐厅确认。'
          : 'These ingredients may be used in this dish but have not been confirmed by this restaurant.'}</p>}
      </div>
    })}
    {[...blends].map(([id, parts]) => <p key={id}><strong>{name(id)}</strong> · {parts.map(name).join(zh ? '、' : ', ')}</p>)}
    {[...notes].map(note => <p key={note}>{note}</p>)}
    {!contactChecked && contacts.map((contact, i) => contact && Object.values(contact).some(v => v !== 'clear') &&
      <div key={i} className="dish-contact">
        <h4>{i ? zh ? '厨房交叉接触' : 'Kitchen cross-contact' : zh ? '菜品交叉接触' : 'Dish cross-contact'}</h4>
        <ContactFacts contact={contact} zh={zh} />
      </div>)}
    <p className="dish-reminder"><Info size={17} aria-hidden="true" />
      {zh ? '配料信息可能不完整。如有饮食顾虑，请在点餐前与餐厅工作人员确认。'
        : 'Ingredient information may be incomplete. Please confirm any dietary concerns with restaurant staff before ordering.'}
    </p>
  </section>
}
