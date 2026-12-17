import { allergenLabels, ingredientPaths, ingredientTags, normalizeTag, tagLabelZh, unspecifiedFamily } from './ingredientRules'
import { decide, reason } from './reasons'
import type { Decision, Dish, Ingredient, MatchingCriteria, MatchReason, Restaurant } from './types'

const channels = [
  ['fryer', '油锅', 'the fryer'],
  ['utensils', '器具', 'utensils'],
  ['preparation', '备餐区', 'the preparation area'],
] as const

function crossContact(dish: Dish, restaurant: Restaurant): MatchReason[] {
  const reasons: MatchReason[] = []
  for (const [key, cn, en] of channels) {
    const local = dish.crossContact?.[key]
    const kitchen = restaurant.kitchenPractices?.crossContact?.[key]
    // Fill gaps from venue evidence. Never override a known risk with a positive claim.
    const risk = local === 'risk' || kitchen === 'risk'
    if (!risk && (local ?? kitchen) === 'clear') continue
    const source = kitchen === 'risk' || !local ? restaurant.evidence : dish.ingredientEvidence
    reasons.push(reason('CROSS_CONTACT_' + key.toUpperCase(), 'cross_contact', risk ? 'EXCLUDED' : 'NEEDS_CONFIRMATION',
      risk ? cn + '有交叉接触风险。' : '请核实' + cn + '是否存在交叉接触风险。',
      risk ? 'Cross-contact risk reported for ' + en + '.' : 'Confirm cross-contact controls for ' + en + '.',
      { evidenceSource: source }))
  }
  if (!reasons.length) reasons.push(reason('CROSS_CONTACT', 'cross_contact', 'MATCHED',
    '已按现有记录核对油锅、器具和备餐区。', 'Checked records for the fryer, utensils and preparation area.',
    { evidenceSource: dish.crossContact ? dish.ingredientEvidence : restaurant.evidence }))
  return reasons
}

/** Check the recipe independently of venue and profile eligibility. */
export function matchDish(dish: Dish, criteria: MatchingCriteria,
  ingredients: ReadonlyMap<string, Ingredient>, restaurant: Restaurant): Decision {
  const reasons: MatchReason[] = []
  const allergens = new Set(criteria.allergens.map(normalizeTag))
  const forbidden = new Set([...allergens, ...criteria.excludedIngredients, ...criteria.excludedIngredientGroups].map(normalizeTag))
  const evidence = { evidenceSource: dish.ingredientEvidence }

  if (!dish.ingredients?.length || dish.ingredientStatus !== 'complete') {
    reasons.push(reason('INGREDIENTS_INCOMPLETE', 'evidence', 'NEEDS_CONFIRMATION',
      '菜品配料表尚未核实完整。', 'Confirm the complete ingredient list.', evidence))
  }

  const seen = new Set<string>()
  for (const { item, path, id, issue, field, possible, ref } of ingredientPaths(dish, ingredients)) {
    const extra = { ingredientId: id, ingredientPath: path, possible,
      evidenceSource: ref.source ?? ref.reason ?? dish.ingredientEvidence }
    const label = !item && path.length === 1 && (field === 'allergens' || possible) && allergenLabels.has(normalizeTag(id))
    if (issue && !label) {
      const cycle = issue === 'cycle'
      reasons.push(reason(cycle ? 'INGREDIENT_CYCLE' : 'INGREDIENT_MISSING', 'evidence', 'NEEDS_CONFIRMATION',
        (cycle ? '食材存在循环引用' : '缺少食材记录') + '（' + path.join(' → ') + '）。',
        (cycle ? 'Circular recipe reference' : 'Missing ingredient record') + ' (' + path.join(' → ') + ').', extra))
      if (cycle) continue
    }
    if (item && !item.tags?.length && !item.components?.length) {
      reasons.push(reason('INGREDIENT_UNCLASSIFIED', 'evidence', 'NEEDS_CONFIRMATION',
        '请核实食材分类（' + id + '）。', 'Confirm the ingredient classification (' + id + ').', extra))
    }
    if (!possible && path.length === 1 && ref.source === 'ai_inferred' && dish.ingredientStatus === 'complete') {
      reasons.push(reason('INFERRED_INGREDIENT', 'evidence', 'NEEDS_CONFIRMATION',
        '需核实推测的配料。', 'An inferred ingredient requires confirmation.', extra))
    }
    // An explicit conflicting ID still counts if its catalog entry is missing.
    const ingredient = item ?? { id, nameEn: id.replaceAll('_', ' '), nameZh: tagLabelZh(normalizeTag(id), id), tags: [] }
    const tags = ingredientTags(ingredient)
    if (criteria.requiredVenueType === 'vegan' && tags.has('animal_product')) {
      reasons.push(reason('VEGAN_VENUE_RECIPE', 'venue', 'NEEDS_CONFIRMATION',
        '配方与整店纯素记录不一致，需向门店核实。', 'The recipe conflicts with the vegan venue record.', extra))
    }
    for (const tag of forbidden) {
      const allergy = allergens.has(tag)
      if (!tags.has(tag)) {
        const family = allergy && unspecifiedFamily(tags, tag)
        if (family) reasons.push(reason('UNSPECIFIED_ALLERGEN', 'allergen', 'NEEDS_CONFIRMATION',
          '仅标明' + tagLabelZh(family, family) + '，请核实是否含有' + tagLabelZh(tag, tag) + '。',
          'Only ' + family.replaceAll('_', ' ') + ' is specified. Confirm whether this includes ' + tag.replaceAll('_', ' ') + '.', extra))
        continue
      }
      const key = JSON.stringify([possible, path, tag])
      if (seen.has(key)) continue // Also listed in dish.allergens.
      seen.add(key)
      const ruleId = (allergy ? 'ALLERGEN_' : 'EXCLUDE_') + tag.toUpperCase()
      const cn = tagLabelZh(tag, ingredient.nameZh) + (allergy ? '过敏' : '忌口')
      const en = tag.replaceAll('_', ' ') + (allergy ? ' allergy' : ' restriction')
      reasons.push(reason(ruleId, allergy ? 'allergen' : 'ingredient', 'EXCLUDED',
        (possible ? '可能含有' : '含有') + ingredient.nameZh + '，与您的' + cn + '要求冲突。',
        (possible ? 'May contain ' : 'Contains ') + ingredient.nameEn + ', conflicting with your ' + en + '.', extra))
    }
  }

  if (!reasons.length) {
    reasons.push(forbidden.size
      ? reason('INGREDIENTS_CHECKED', 'ingredient', 'MATCHED', '已核对配料和可能含有项，未发现与所选限制冲突的成分。',
        'No conflicts found in the listed or possible ingredients.', evidence)
      : reason('NO_INGREDIENT_RULES', 'ingredient', 'MATCHED', '已收录配料表。本次未指定配料限制。',
        'Ingredient list recorded. No ingredient restrictions were specified.', evidence))
  }
  if (allergens.size) reasons.push(...crossContact(dish, restaurant))
  return decide(reasons)
}
