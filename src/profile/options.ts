import { countries } from 'country-flag-icons'
import { vocabulary } from '../ai/vocabulary.js'
import type { Confirmed } from '../ai/types'
import { normalizeTag } from '../matching/ingredientRules'
import religionFiltersRaw from '../data/religionFilters.json'
import { standardAllergens, type Answers } from './guide'

const religionTabooLabels = new Map<string, { zh: string; en: string }>()
for (const rel of religionFiltersRaw.religions) {
  for (const tb of rel.taboos) {
    religionTabooLabels.set(tb.id, { zh: tb.nameZh, en: tb.nameEn })
  }
}

const intensityLabels: Record<string, [string, string]> = {
  light: ['清淡', 'Light'],
  balanced: ['适中', 'Balanced'],
  bold: ['浓重', 'Bold'],
}
const flavorPrefLabels: Record<string, [string, string]> = {
  umami: ['鲜香', 'Umami'],
  savory: ['咸香', 'Savory'],
  tangy: ['酸爽', 'Tangy'],
  sweet: ['偏甜', 'Sweet'],
}
const spicinessLabels: Record<string, [string, string]> = {
  not_spicy: ['不辣', 'Not Spicy'],
  spicy: ['有辣', 'Spicy'],
}

// Keys are the values returned by CanAcross. Labels never affect matching.
export const options = {
  avoid: {
    '餐厅须有清真认证': 'Halal-certified', '餐厅须有犹太洁食认证': 'Kosher-certified',
    '不吃猪肉': 'No pork', '不吃牛肉': 'No beef', '不吃海鲜或部分水产': 'Avoid some or all seafood',
    '不含酒精或料酒': 'No alcohol or cooking wine', '肉类与乳制品分开': 'Keep meat and dairy separate',
    '吃素': 'Vegetarian', '不吃畜肉和禽肉': 'No meat or poultry', '不吃蛋': 'No eggs',
    '不吃葱蒜等五辛': 'No alliums', '不吃根茎类蔬菜': 'No root vegetables',
  },
  porkDetails: {
    '猪油': 'Lard', '猪骨汤': 'Pork bone broth', '猪源明胶': 'Pork gelatin',
    '全部猪来源成分': 'All pork derivatives', '只避开猪肉本身': 'Pork meat only', '范围不确定，需再确认': 'Not sure which derivatives',
  },
  seaDetails: {
    '鱼类': 'Fish', '虾蟹等甲壳类': 'Crustaceans', '贝类及鱿鱼等软体动物': 'Molluscs',
    '鱼露、蚝油、虾酱等调料': 'Seafood sauces', '所有水产及其制品': 'All seafood products',
  },
  allergy: Object.fromEntries(standardAllergens.map((name, i) => [name, [
    'Peanuts', 'Tree nuts', 'Milk', 'Eggs', 'Fish', 'Crustaceans', 'Molluscs', 'Soy', 'Wheat / gluten', 'Sesame',
  ][i]])),
  veg: {
    '非素食': 'Not vegetarian', '纯素': 'Vegan', '蛋奶素': 'Lacto-ovo vegetarian',
    '蛋素': 'Ovo vegetarian', '奶素': 'Lacto vegetarian', '自定义': 'Custom diet',
  },
  vegAvoid: {
    '畜肉与禽肉': 'Meat & poultry', '鱼类': 'Fish', '虾蟹、贝类等': 'Shellfish', '鸡蛋': 'Eggs',
    '奶制品': 'Dairy', '蜂蜜': 'Honey', '动物油脂': 'Animal fats', '肉汤': 'Meat stock', '鱼露、蚝油等': 'Seafood sauces',
  },
  vegExtra: {
    '必须是全素食餐厅': 'Vegetarian-only venue', '必须是纯素餐厅': 'Vegan-only venue', '避开葱蒜等五辛': 'Avoid alliums',
  },
  taste: { '熟悉的菜': 'Familiar dishes', '直接选口感/味道': 'Flavours & textures', '尝鲜': 'Try new things' },
  familiar: {
    '越南卷粉 · Bánh cuốn': 'Bánh cuốn', '日式煎饺 · Gyoza': 'Gyoza',
    '印度咖喱角 · Samosa': 'Samosa', '意式馄饨 · Ravioli': 'Ravioli',
  },
  flavor: {
    '清淡': 'Mild', '鲜香': 'Savoury', '微甜': 'Slightly sweet', '酸爽': 'Tangy', '香辣': 'Spicy', '不辣': 'Not Spicy',
    '软滑': 'Silky', '弹牙': 'Chewy', '酥脆': 'Crispy', '爽脆': 'Crunchy',
  },
}
const dictionary: Record<string, string> = Object.assign(Object.create(null), ...Object.values(options))
export function label(value: string, zh: boolean): string {
  // Legacy demo flavors use catalog IDs instead of questionnaire labels.
  if (value === 'soft') return zh ? '柔软' : 'Soft'
  if (value === 'silky') return zh ? '丝滑' : 'Silky'
  return zh ? value : dictionary[value] ?? value
}
export const countryList = countries.filter(code => /^[A-Z]{2}$/.test(code))
const english = new Intl.DisplayNames('en', { type: 'region' })
const chinese = new Intl.DisplayNames('zh-CN', { type: 'region' })
export function countryName(code: string, zh: boolean) {
  return code ? (zh ? chinese : english).of(code) ?? code : zh ? '未设置国家或地区' : 'Country not set'
}

function manualSummaries(a: Answers, zh: boolean) {
  const format = (items: string[]) => items.filter(Boolean).map(v => label(v, zh))
  const relLabels = (a.religionTaboos ?? []).map(id => {
    const item = religionTabooLabels.get(id)
    return item ? (zh ? item.zh : item.en) : id
  })
  const v2Taste = [
    a.tasteIntensity && intensityLabels[a.tasteIntensity]?.[zh ? 0 : 1],
    ...(a.tasteFlavors ?? []).map(id => flavorPrefLabels[id]?.[zh ? 0 : 1]),
    a.tasteSpiciness && spicinessLabels[a.tasteSpiciness]?.[zh ? 0 : 1],
  ].filter(Boolean) as string[]
  // Show a questionnaire mode only if there are no concrete selections for it.
  const modes = a.taste.filter(mode => {
    if (mode === '直接选口感/味道') return !a.flavor.length && !v2Taste.length
    if (mode === '熟悉的菜') return !a.familiar.length && !a.customFamiliar
    return true
  })
  return {
    diet: [...relLabels, ...format([...a.avoid, ...a.porkDetails, ...a.seaDetails]), a.dietaryInterpretation ? '' : a.other].filter(Boolean),
    allergy: [...format(a.allergy), a.allergyInterpretation ? '' : (a.customAllergy ?? ''),
      a.allergyUncertain ? zh ? '还不确定' : 'Not sure yet' : ''].filter(Boolean),
    veg: format([a.veg, ...a.vegAvoid, ...a.vegExtra]),
    taste: [...new Set([...v2Taste, ...format([...a.familiar, ...a.flavor]), a.customFamiliar, ...format(modes)].filter(Boolean))],
  }
}

// The Settings rows identify the source field, so edits always reopen the correct note.
export function summaries(a: Answers, zh: boolean) {
  const s = manualSummaries(a, zh)
  const notes = (input?: Confirmed) => input?.requirements.map(r => zh ? r.textZh : r.textEn) ?? []
  return { ...s, diet: [...s.diet, ...notes(a.dietaryInterpretation)], allergy: [...s.allergy, ...notes(a.allergyInterpretation)] }
}

function confirmedTags(a: Answers, zh: boolean, hardOnly: boolean) {
  const tags = { allergy: [] as string[], diet: [] as string[], veg: [] as string[], taste: [] as string[] }
  const rows = [a.dietaryInterpretation, a.allergyInterpretation].flatMap(entry => entry?.requirements ?? [])
  // Keep both editable sources, but give one allergy label priority over an avoidance tag.
  const allergies = new Set(a.allergy.map(normalizeTag))
  for (const row of rows) {
    if (row.type !== 'allergy' || row.requiresClarification || !row.canonicalId || allergies.has(row.canonicalId)) continue
    const food = vocabulary.find(v => v.id === row.canonicalId)
    if (food) {
      allergies.add(food.id)
      tags.allergy.push(zh ? (hardOnly ? '过敏原 · ' + food.zh : food.zh + '过敏') : 'Allergy · ' + (dictionary[food.zh] ?? food.en))
    }
  }
  for (const row of rows) {
    if (hardOnly && row.type === 'preference') continue
    if (!row.requiresClarification && row.canonicalId && allergies.has(row.canonicalId)) continue
    const content = zh ? row.textZh : row.textEn
    const kind = row.type === 'allergy' ? 'allergy' : row.type === 'vegetarian' ? 'veg'
      : row.type === 'preference' ? 'taste' : 'diet'
    tags[kind].push(row.requiresClarification ? (zh ? '待核实 · ' : 'To check · ') + content : content)
  }
  return tags
}

export function dietaryLabels(a: Answers, zh: boolean) {
  const s = manualSummaries(a, zh)
  return [...new Set([...s.diet, ...(a.veg === '非素食' ? [] : s.veg),
    ...s.allergy.map(item => zh ? '过敏原 · ' + item : 'Allergy · ' + item), ...Object.values(confirmedTags(a, zh, true)).flat()])]
}

export function preferenceTags(a: Answers, zh: boolean) {
  const s = manualSummaries(a, zh)
  const confirmed = confirmedTags(a, zh, false)
  const allergies = a.allergy.map(item => zh ? item + '过敏' : 'Allergy · ' + label(item, false))
  if (a.customAllergy && !a.allergyInterpretation) allergies.push((zh ? '过敏原 · ' : 'Allergy · ') + a.customAllergy)
  if (a.allergyUncertain) allergies.push(zh ? '过敏原待确认' : 'Allergens uncertain')
  const veg = a.veg === '非素食' ? [] : s.veg
  // Keep the source category even when labels overlap across different answers.
  const group = (kind: keyof typeof s, items: string[]) => [...new Set([...items, ...confirmed[kind]])].map(text => ({ kind, text }))
  const dietTags = group('diet', s.diet)
  const allergyTags = group('allergy', allergies)
  const vegTags = group('veg', veg)
  const tasteTags = group('taste', s.taste)
  const primary = [dietTags[0], vegTags[0], allergyTags[0], tasteTags[0]].filter(Boolean)
  return [...primary, ...allergyTags.slice(1), ...tasteTags.slice(1), ...vegTags.slice(1), ...dietTags.slice(1)]
}

export function profileTags(a: Answers, zh: boolean) {
  return [...new Set(preferenceTags(a, zh).map(tag => tag.text))]
}
