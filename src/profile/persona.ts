import { discover, restaurants, tasteOfHome, users } from '../lib/guide'
import type { DietTemplateId } from '../lib/matching'
import { countryName, label, profileTags } from './options'
import type { Profile } from './guide'

type Persona = typeof users[number]
const exclusions: Record<string, string[]> = {
  '不吃猪肉': ['pork'], '不吃牛肉': ['beef'], '不含酒精或料酒': ['alcohol'], '不吃蛋': ['egg'],
  '肉汤': ['animal_stock'], '动物油脂': ['animal_fat'], '奶制品': ['dairy'], '蜂蜜': ['honey'],
  '不吃葱蒜等五辛': ['scallion', 'garlic', 'onion'], '避开葱蒜等五辛': ['scallion', 'garlic', 'onion'],
  '不吃根茎类蔬菜': ['root_vegetable'], '不吃畜肉和禽肉': ['meat', 'poultry'], '畜肉与禽肉': ['meat', 'poultry'],
  '猪油': ['lard'], '猪骨汤': ['pork_bone_broth'], '猪源明胶': ['pork_gelatin'], '全部猪来源成分': ['pork'],
  '鱼类': ['fish'], '虾蟹、贝类等': ['shellfish'], '贝类及鱿鱼等软体动物': ['mollusc'],
  '鱼露、蚝油、虾酱等调料': ['fish_sauce', 'oyster_sauce', 'shrimp_paste'],
  '鱼露、蚝油等': ['fish_sauce', 'oyster_sauce', 'shrimp_paste'], '所有水产及其制品': ['seafood'],
  '花生': ['peanut'], '树坚果': ['tree_nut'], '牛奶': ['milk','dairy'], '鸡蛋': ['egg'], '鱼': ['fish'],
  '虾蟹等甲壳类': ['crustacean'], '贝类等软体动物': ['mollusc'], '大豆': ['soy'], '小麦 / 麸质': ['wheat', 'gluten'], '芝麻': ['sesame'],
}
const tags = (value: string) => Object.hasOwn(exclusions, value) ? exclusions[value] : []
export function myPersona(profile: Profile): Persona {
  const { basicInfo: info, answers: a } = profile
  const zh = info.language === 'zh-CN'
  const templates: DietTemplateId[] = []
  if (a.veg === '纯素') templates.push('vegan')
  else if (['蛋奶素', '蛋素', '奶素'].includes(a.veg) || (a.avoid.includes('吃素') && a.veg !== '自定义')) {
    templates.push('vegetarian')
  }
  const excluded = [...a.avoid, ...a.porkDetails, ...a.seaDetails, ...a.vegAvoid, ...a.vegExtra].flatMap(tags)
  if (a.veg === '蛋素') excluded.push('dairy')
  if (a.veg === '奶素') excluded.push('egg')
  if (a.avoid.includes('不吃海鲜或部分水产') && !a.seaDetails.length) excluded.push('seafood')
  return {
    id: 'mine', name: info.name || (zh ? '我的画像' : 'My profile'), homeCountry: info.country,
    country: countryName(info.country, zh), avatar: info.avatar, language: info.language,
    profile: profileTags(a, zh)[0] ?? (zh ? '饮食设置' : 'Dietary preferences'),
    templates, allergens: a.allergy.flatMap(tags), customExclusions: [...new Set(excluded)],
    likes: a.flavor.map(value => label(value, false).toLowerCase()),
  }
}

// Keep the existing Discover and demo flows intact. The original guide has
// countries and halal flags, but no kosher or whole-venue vegetarian evidence.
export function profilePlaces(user: Persona, profile: Profile, items: ReturnType<typeof discover>) {
  const a = profile.answers
  const places = user.homeCountry ? tasteOfHome(user, items) : restaurants.map(restaurant => ({
    restaurant, count: items.filter(item => item.restaurant.id === restaurant.id).length,
  }))
  const halal = a.avoid.includes('餐厅须有清真认证')
  const missingVenue = a.avoid.includes('餐厅须有犹太洁食认证') || a.avoid.includes('吃素') ||
    (!!a.veg && a.veg !== '非素食') || a.vegExtra.some(v => v.startsWith('必须是'))
  const pending = a.allergyUncertain || a.allergy.length > 0 || !!a.other ||
    a.porkDetails.includes('范围不确定，需再确认') || a.avoid.includes('肉类与乳制品分开')
  return {
    places: places.filter(p => p.count > 0 && (!halal || p.restaurant.halalCertified)),
    missingVenue, pending,
  }
}
