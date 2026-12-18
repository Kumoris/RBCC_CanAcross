// @ts-check
import names from '../data/ingredientNames.json' with { type: 'json' }
import ingredients from '../data/ingredients.json' with { type: 'json' }

// The same nouns are used by the card. Only expose names to the provider,
// never recipes, contact data, venue records or a profile.
const foods = new Map(ingredients.map(item => [item.id, [item.nameZh, item.nameEn]]))
for (const [id, namesForFood] of Object.entries(names)) {
  if (!['meat_poultry', 'wheat_gluten', 'seafood_products'].includes(id)) foods.set(id, namesForFood)
}

export const vegetarianRules = new Map([
  ['vegetarian', '吃素'], ['vegan', '纯素'], ['lacto_ovo', '蛋奶素'], ['ovo', '蛋素'], ['lacto', '奶素'],
  ['vegetarian_venue', '必须是全素食餐厅'], ['vegan_venue', '必须是纯素餐厅'],
])

/** @type {{id:string, zh:string, en:string, kind:'ingredient'|'certification'|'vegetarian'}[]} */
export const vocabulary = [
  ...Array.from(foods, ([id, [zh, en]]) => ({ id, zh, en, kind: /** @type {const} */ ('ingredient') })),
  { id: 'halal', zh: '清真认证', en: 'Halal certification', kind: 'certification' },
  { id: 'kosher', zh: '犹太洁食认证', en: 'Kosher certification', kind: 'certification' },
  ...[...vegetarianRules].map(([id, zh]) => ({
    id, zh, kind: /** @type {const} */ ('vegetarian'),
    en: id.endsWith('_venue') ? id.split('_')[0] + '-only restaurant'
      : ['vegetarian', 'vegan'].includes(id) ? id : id.replace('_', '-') + ' vegetarian',
  })),
]
const byId = new Map(vocabulary.map(row => [row.id, row]))

/** @param {string} type @param {string|null} id */
export function allowsId(type, id) {
  const kind = id && byId.get(id)?.kind
  if (type === 'certification' || type === 'vegetarian') return type === kind
  return ['allergy', 'restriction', 'preference'].includes(type) && kind === 'ingredient'
}

/** @param {string} type @param {string|null} id */
export function standardPair(type, id) {
  const entry = id && byId.get(id)
  if (!entry || !allowsId(type, id)) return null
  const { zh, en } = entry
  switch (type) {
    case 'allergy': return { textZh: '我对' + zh + '过敏。', textEn: 'I am allergic to ' + en + '.' }
    case 'restriction': return { textZh: '我不吃' + zh + '。', textEn: 'I do not eat ' + en + '.' }
    case 'preference': return { textZh: '希望尽量不加' + zh + '。', textEn: 'I would prefer to avoid ' + en + '.' }
    case 'certification': return { textZh: '我要求餐厅具备有效的' + zh + '。', textEn: 'I require a restaurant with valid ' + en + '.' }
    case 'vegetarian': return entry.id.endsWith('_venue')
      ? { textZh: '我只接受' + zh.replace('必须是', '') + '。', textEn: 'I require a ' + en + '.' }
      : { textZh: zh === '吃素' ? '我吃素。' : '我吃' + zh + '。', textEn: 'I follow ' + (entry.id === 'ovo' ? 'an ' : 'a ') + en + ' diet.' }
    default: return null
  }
}
