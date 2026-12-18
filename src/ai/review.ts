import { allowsId, standardPair, vocabulary } from './vocabulary.js'
import type { Requirement, RequirementType } from './types'

export const categories = {
  allergy: ['Food allergy', '食物过敏'],
  restriction: ['Dietary restriction', '饮食禁忌'],
  preference: ['Preference', '个人偏好'],
  certification: ['Certification', '认证要求'],
  vegetarian: ['Vegetarian diet', '素食要求'],
  conditional: ['Conditional', '有条件的要求'],
  unresolved: ['To clarify', '待核实'],
} satisfies Record<RequirementType, string[]>

const names = new Map(vocabulary.map(food => [food.id, [food.en, food.zh]]))

const questions = {
  pork: {
    text: ['Do you also avoid pork derivatives?', '还需要避开哪些猪来源成分？'],
    options: ['pork', 'lard', 'pork_bone_broth', 'pork_gelatin', 'pork_origin'],
    exclusive: ['pork', 'pork_origin'],
  },
  seafood: {
    text: ['Which types of seafood do you avoid?', '你需要避开哪些水产？'],
    options: ['seafood', 'fish', 'crustacean', 'mollusc', 'seafood_sauce'],
    exclusive: ['seafood'],
  },
  nuts: {
    text: ['Which nuts do you avoid?', '需要避开哪些坚果？'],
    options: ['tree_nut', 'peanut', 'almond', 'cashew', 'walnut', 'hazelnut', 'pistachio', 'pecan', 'macadamia', 'brazil_nut'], exclusive: [],
  },
  vegetarian: {
    text: ['Which vegetarian diet do you follow?', '请选择你的素食类型。'],
    options: ['vegetarian', 'lacto_ovo', 'ovo', 'lacto', 'vegan'], exclusive: [],
  },
  dairy: {
    text: ['How should we treat this request?', '这项要求属于哪一类？'],
    options: ['allergy', 'restriction', 'preference'], exclusive: [],
  },
}
export type Question = keyof typeof questions
const shortLabels = new Map([
  ['unsure', ['Not sure yet', '暂不确定']],
  ['pork', ['Pork meat only', '只避开猪肉本身']],
  ['tree_nut', ['All tree nuts', '所有树坚果']],
  ['seafood', ['All seafood', '所有水产']],
  ['crustacean', ['Crustaceans', '虾蟹等甲壳类']],
  ['mollusc', ['Molluscs', '贝类等软体动物']],
  ['seafood_sauce', ['Seafood sauces', '海鲜调味料']],
  ...Object.entries(categories),
])
export const choicesFor = (question: Question, zh: boolean) => ({
  title: questions[question].text[zh ? 1 : 0],
  choices: [...questions[question].options, 'unsure'].map(id => ({
    id, label: (shortLabels.get(id) ?? names.get(id))![zh ? 1 : 0],
  })),
})

/** Only local prompts create controls. A model question never supplies actions or rule IDs. */
export function questionFor(item: Requirement, all: Requirement[]): Question | undefined {
  const { canonicalId: id, originalText: text, type, requiresClarification: pending } = item
  if (type === 'preference' || type === 'conditional' || type === 'certification') return
  if (id === 'pork' && type === 'restriction' &&
    !all.some(r => ['pork_origin', 'lard', 'pork_bone_broth', 'pork_gelatin'].includes(r.canonicalId ?? '')) &&
    !/only|itself|derivativ|单指|仅限|本身|来源|衍生/i.test(text) && (pending || all.length === 1)) return 'pork'
  if (type !== 'allergy' && (id === 'vegetarian' || (pending && /吃素|素食|vegetarian/i.test(text))) &&
    !/vegan|ovo|lacto|餐厅|restaurant|奶素|蛋素|纯素/i.test(text)) return 'vegetarian'
  if ((id === 'seafood' || (pending && /海鲜|水产|seafood/i.test(text))) &&
    !/所有|全部|任何|\b(all|any|every)\b/i.test(text) &&
    !all.some(r => ['fish', 'shrimp', 'crab', 'mollusc', 'crustacean', 'seafood_sauce'].includes(r.canonicalId ?? ''))) return 'seafood'
  if ((pending || id === 'tree_nut') && /坚果|\bnuts?\b/i.test(text) && !/树坚果|tree nuts?/i.test(text)) return 'nuts'
  if ((pending || (id === 'dairy' && type === 'restriction' && all.length === 1)) &&
    /牛奶|奶制品|乳制品|\b(?:milk|dairy)\b/i.test(text) && !/椰奶|豆奶|coconut|soy|oat|almond/i.test(text)) return 'dairy'
}

export function toggleAnswer(question: Question, selected: string[], id: string): string[] {
  const { options, exclusive } = questions[question]
  if (id !== 'unsure' && !options.includes(id)) return selected
  if (selected.includes(id)) return selected.filter(v => v !== id)
  const single = ['unsure', ...exclusive]
  if (question === 'dairy' || question === 'vegetarian' || single.includes(id)) return [id]
  if (question === 'nuts' && id !== 'peanut') {
    return [...selected.filter(v => v === 'peanut' || (id !== 'tree_nut' && v !== 'tree_nut' && v !== 'unsure')), id]
  }
  return [...selected.filter(v => !single.includes(v)), id]
}

export function reclassify(item: Requirement, type: RequirementType, id: string | null): Requirement {
  const canonicalId = allowsId(type, id) ? id : null
  const pair = standardPair(type, canonicalId)
  // Discard obsolete wording rather than attaching an old allergy sentence to a preference.
  return {
    type, canonicalId, originalText: item.originalText,
    requiresClarification: !canonicalId && type !== 'preference',
    ...(pair ?? { textZh: '', textEn: '' }),
  }
}

export function resolveAnswer(item: Requirement, question: Question, selected: string[]): Requirement[] {
  if (!selected.length || selected.some(id => id !== 'unsure' && !questions[question].options.includes(id))) return [item]
  const result = (id: string) => reclassify(item, item.type === 'allergy' ? 'allergy' : 'restriction', id)
  if (selected.includes('unsure')) {
    // The pork itself is explicit even if the scope of other derivatives is still unknown.
    if (question === 'pork') return [result('pork'), {
      type: 'unresolved', canonicalId: null, originalText: item.originalText, requiresClarification: true,
      textZh: '其他猪来源成分的范围尚未确认，请先跟我核对。',
      textEn: 'Please check with me about other pork-derived ingredients before I order.',
    }]
    return [{ ...item, canonicalId: null, requiresClarification: true }]
  }
  if (question === 'dairy') {
    const milk = /牛奶|\bmilk\b/i.test(item.originalText)
    return [reclassify(item, selected[0] as RequirementType, milk ? 'milk' : 'dairy')]
  }
  if (question === 'vegetarian') return [reclassify(item, 'vegetarian', selected[0])]
  if (question === 'pork' && !selected.includes('pork_origin')) {
    return [...new Set(['pork', ...selected])].map(result)
  }
  return selected.map(result)
}
