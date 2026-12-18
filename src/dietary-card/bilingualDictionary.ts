import nouns from '../data/ingredientNames.json'
import ingredients from '../data/ingredients.json'
import type { Ingredient } from '../matching/types'
import type { Pair } from './types'

export const pair = (textZh: string, textEn: string): Pair => ({ textZh, textEn })

export const questions: Record<string, Pair> = {
  HALAL_CERTIFICATION: pair('请问贵店目前是否具有有效的清真认证？', 'Does this restaurant currently have valid halal certification?'),
  KOSHER_CERTIFICATION: pair('请问贵店目前是否具有有效的犹太洁食认证？', 'Does this restaurant currently have valid kosher certification?'),
  VEGETARIAN_VENUE: pair('请问贵店是否只提供素食？', 'Is this a vegetarian-only restaurant?'),
  VEGAN_VENUE: pair('请问贵店是否只提供纯素食物？', 'Is this a vegan-only restaurant?'),
  MEAT_DAIRY_SEPARATION: pair('请问肉类与乳制品是否分开储存和处理？', 'Are meat and dairy products stored and handled separately?'),
  PORK_FREE_KITCHEN: pair('请问贵店后厨是否做到无猪肉、不与猪肉共锅或共用炸油？', 'Does the kitchen keep woks, fryers, and utensils completely separate from pork?'),
  NO_RITUAL_SLAUGHTER_MEAT: pair('请问肉类是否为非清真/非洁食仪式屠宰的常规肉源？', 'Is the meat from standard (non-halal / non-kosher ritual slaughter) sources?'),
}

export const diets = new Map<string, Pair>([
  ['纯素', pair('我吃纯素，不食用肉类、鱼类、海鲜、鸡蛋、乳制品、蜂蜜及其他动物来源的食材。',
    'I follow a vegan diet and do not eat meat, fish, seafood, eggs, dairy products, honey or other animal-derived ingredients.')],
  ['蛋奶素', pair('我吃蛋奶素，不食用肉类、鱼类和海鲜。',
    'I follow a lacto-ovo vegetarian diet and do not eat meat, fish or seafood.')],
  ['蛋素', pair('我吃蛋素，不食用肉类、鱼类、海鲜和乳制品。',
    'I follow an ovo vegetarian diet and do not eat meat, fish, seafood or dairy products.')],
  ['奶素', pair('我吃奶素，不食用肉类、鱼类、海鲜和鸡蛋。',
    'I follow a lacto vegetarian diet and do not eat meat, fish, seafood or eggs.')],
  ['吃素', pair('我吃素，不食用肉类、鱼类和海鲜。', 'I am vegetarian and do not eat meat, fish or seafood.')],
])

// Nouns used in sentences. Canonical IDs and aliases are resolved by the matcher.
// The optional extra names support exact free-text matches without fuzzy translation.
export const vocabulary: Ingredient[] = [
  ...Object.entries(nouns).map(([id, [nameZh, nameEn, ...aliases]]) => ({ id, nameZh, nameEn, aliases, tags: [] })),
  // A category tag on a recipe does not translate an individual ingredient.
  ...ingredients.map(item => ({ ...item, tags: [] })),
]
export const labels = new Map(vocabulary.slice().reverse().map(item => [item.id, pair(item.nameZh, item.nameEn)]))
