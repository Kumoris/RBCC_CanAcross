import type { Profile } from '../profile/guide'
import type { CommunicationData } from '../restaurant/communication'
import { pair } from './bilingualDictionary'
import { genericCard } from './generic'
import type { CardLine, CardSection, Category, DietaryCard, Pair } from './types'

const requirement = new Map([
  ['HALAL_CERTIFICATION', pair('我需要有有效清真认证的餐厅。', 'I require a restaurant with valid halal certification.')],
  ['KOSHER_CERTIFICATION', pair('我需要有有效犹太洁食认证的餐厅。', 'I require a restaurant with valid kosher certification.')],
  ['VEGAN_VENUE', pair('我只在整店纯素的餐厅用餐。', 'I only dine at vegan-only restaurants.')],
  ['VEGETARIAN_VENUE', pair('我只在整店素食的餐厅用餐。', 'I only dine at vegetarian-only restaurants.')],
  ['MEAT_DAIRY_SEPARATION', pair('肉类与乳制品需要分开储存和处理。', 'I need meat and dairy to be stored and handled separately.')],
])

function contextualLine(category: Category, id: string, content: Pair): CardLine {
  return { category, id, ...content, source: 'restaurant', priority: 0 }
}

export function generateDietaryCard(profile: Profile, context?: CommunicationData): DietaryCard {
  const card = genericCard(profile)
  if (!context) return card
  const { dish, restaurant, pendingChecks, conflicts = [] } = context
  const pendingIds = new Set(pendingChecks.filter(check => check.ruleType !== 'profile').map(check => check.ruleId))
  const prompts = context.questions.filter(q => q.ruleId ? pendingIds.has(q.ruleId) : pendingIds.size > 0)
  if (card.state !== 'ready' && !prompts.length && !conflicts.length) return card

  const sections: CardSection[] = []
  const get = (category: Category) => card.sections.find(group => group.category === category)
  const opening = conflicts.length ? undefined : get('opening')
  sections.push(opening ?? { category: 'opening', lines: [contextualLine('opening', 'HELLO',
    conflicts.length
      ? pair('您好，请帮我核对以下饮食冲突。', 'Hello, could you please help me check these dietary conflicts?')
      : pair('您好，麻烦您帮我核对一下。', 'Hello, could you please help me check a few details?'))] })
  const allergy = get('allergies')
  if (allergy) {
    // Replace the general reminder with specific outstanding kitchen checks.
    const specific = prompts.some(q => q.ruleId?.startsWith('CROSS_CONTACT_'))
    sections.push({ ...allergy, lines: allergy.lines.filter(l => !specific || l.id !== 'ALLERGEN_CROSS_CONTACT') })
  }
  const names = [contextualLine('context', 'RESTAURANT', pair(restaurant.nameZh, restaurant.nameEn))]
  if (dish) names.push(contextualLine('context', 'DISH', pair(dish.nameZh, dish.nameEn)))
  sections.push({ category: 'context', title: dish ? pair('想咨询的菜品', 'Dish inquiry') : pair('餐厅', 'Restaurant'), lines: names })
  if (conflicts.length) {
    const unique = new Map(conflicts.map(reason => [reason.messageZh, reason]))
    sections.push({
      category: 'conflicts', title: pair('存在饮食冲突', 'Dietary conflicts'),
      lines: [...unique.values()].map((r, i) => contextualLine('conflicts', 'CONFLICT_' + i,
        pair(r.messageZh.replaceAll('您的', '我的'), r.messageEn.replaceAll('your ', 'my ')))),
    })
  }

  const religion = get('religion')
  if (religion) sections.push(religion)

  const restrictions = [...(get('restrictions')?.lines ?? [])]
  const venueStated = get('vegetarian')?.lines.some(line => line.id === 'VEGETARIAN_VENUE_PREF')
  const questions: CardLine[] = []
  const known = new Set<string>()
  for (const line of get('questions')?.lines ?? []) {
    known.add(line.id)
    const statement = requirement.get(line.id)
    // A recorded certification is not an assurance. State the user's need,
    // and only ask for verification when the engine has a pending check.
    if (statement && !pendingIds.has(line.id)) {
      if (venueStated && (line.id === 'VEGAN_VENUE' || line.id === 'VEGETARIAN_VENUE')) continue
      restrictions.push({ ...line, ...statement, category: 'restrictions' })
    } else questions.push(line)
  }
  if (restrictions.length) sections.push({
    category: 'restrictions', title: pair('饮食要求', 'Dietary Requirements'), lines: restrictions,
  })
  for (const category of ['vegetarian', 'requests'] as const) {
    const group = get(category)
    if (group) sections.push(group)
  }
  const seen = new Set(questions.map(q => q.textZh))
  for (const { ruleId, zh, en } of prompts) {
    if ((ruleId && known.has(ruleId)) || seen.has(zh)) continue
    seen.add(zh)
    questions.push(contextualLine('questions', 'CHECK_' + questions.length, pair(zh, en)))
  }
  if (questions.length) sections.push({ category: 'questions', title: pair('请帮我确认', 'Please Confirm'), lines: questions })
  sections.push(get('closing') ?? { category: 'closing', lines: [contextualLine('closing', 'CLOSING',
    pair('谢谢您的帮助！', 'Thank you for your help!'))] })
  let priority = 0
  for (const section of sections) for (const line of section.lines) line.priority = ++priority
  return { ...card, state: 'ready', sections }
}

export function cardText(card: DietaryCard) {
  const text = ({ textZh, textEn }: Pair) => textZh + '\n' + textEn
  return card.sections.map(({ title, lines }) => [...(title ? [title] : []), ...lines].map(text).join('\n')).join('\n\n')
}
