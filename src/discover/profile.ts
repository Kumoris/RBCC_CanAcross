import type { Profile } from '../profile/guide'
import type { Persona } from '../profile/persona'
import ingredients from '../data/ingredients.json'
import type { DietTemplateId } from './matching'

// Translate the questionnaire vocabulary into the recommendation branch's ingredient tags.
const tags: Record<string, string[]> = {
  '不吃猪肉': ['pork'], '不吃牛肉': ['beef'], '不含酒精或料酒': ['alcohol'],
  '不吃蛋': ['egg'], '不吃畜肉和禽肉': ['meat', 'poultry'], '畜肉与禽肉': ['meat', 'poultry'],
  '不吃根茎类蔬菜': ['root_vegetable'], '不吃葱蒜等五辛': ['garlic', 'scallion', 'onion'],
  '避开葱蒜等五辛': ['garlic', 'scallion', 'onion'], '所有水产及其制品': ['seafood'],
  '鱼类': ['fish'], '虾蟹等甲壳类': ['crustacean'], '贝类等软体动物': ['mollusc'],
  '贝类及鱿鱼等软体动物': ['mollusc'], '虾蟹、贝类等': ['shellfish'],
  '鱼露、蚝油、虾酱等调料': ['fish_sauce', 'oyster_sauce', 'shrimp_paste'],
  '鱼露、蚝油等': ['fish_sauce', 'oyster_sauce'], '动物油脂': ['animal_fat'], '肉汤': ['animal_stock'],
  '奶制品': ['dairy'], '牛奶': ['dairy'], '树坚果': ['tree_nut'], '小麦 / 麸质': ['wheat', 'gluten'],
  '花生': ['peanut'], '鱼': ['fish'], '大豆': ['soy'], '鸡蛋': ['egg'], '芝麻': ['sesame'],
}
function ingredientTags(values: string[]) {
  return [...new Set(values.flatMap(value => {
    if (tags[value]) return tags[value]
    const label = value.trim().toLowerCase()
    const ingredient = ingredients.find(i => i.nameZh === label || i.nameEn.toLowerCase() === label)
    return [ingredient?.id ?? label]
  }))]
}

export function discoverUser(persona: Persona, profile: Profile) {
  if (persona.id !== 'mine') return { ...persona, requireHalalMeat: persona.templates.includes('halal') }
  const r = profile.restaurantMatching
  const taste = profile.crossCulturalRecommendation
  const templates: DietTemplateId[] = []
  if (r.vegetarian === '纯素') templates.push('vegan')
  else if (['蛋奶素', '蛋素', '奶素'].includes(r.vegetarian) || r.restrictions.includes('吃素')) templates.push('vegetarian')
  const exclusions = [...r.restrictions.filter(v => tags[v]), ...r.seaDetails,
    ...r.vegAvoid, ...r.vegExtra.filter(v => tags[v]), ...r.customRestrictions]
  if (r.vegetarian === '蛋素') exclusions.push('dairy')
  if (r.vegetarian === '奶素') exclusions.push('egg')
  if (r.restrictions.includes('不吃海鲜或部分水产') && !r.seaDetails.length) exclusions.push('seafood')
  return {
    ...persona, homeCountry: profile.basicInfo.country, templates,
    requireHalalMeat: r.certifications.includes('餐厅须有清真认证'),
    allergens: ingredientTags(r.allergens.map(item => item.name)),
    customExclusions: ingredientTags(exclusions), likes: taste.flavors,
    familiarDishIds: taste.familiar, exploreNewFood: taste.explore,
  }
}
