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
const nouns: Record<string, [string, string, ...string[]]> = {
  peanut: ['花生', 'peanuts'], tree_nut: ['树坚果', 'tree nuts'], milk: ['牛奶', 'milk'],
  egg: ['鸡蛋', 'eggs'], fish: ['鱼类', 'fish'], soy: ['大豆', 'soy'], sesame: ['芝麻', 'sesame'],
  wheat: ['小麦', 'wheat'], gluten: ['麸质', 'gluten'], wheat_gluten: ['小麦 / 麸质', 'wheat / gluten'],
  crustacean: ['虾蟹等甲壳类', 'crustaceans such as shrimp and crab'],
  mollusc: ['贝类及鱿鱼等软体动物', 'molluscs such as clams and squid'],
  shellfish: ['虾蟹、贝类等', 'shellfish'], shrimp: ['虾', 'shrimp'], crab: ['蟹', 'crab'],
  seafood: ['海鲜', 'seafood'], seafood_products: ['所有水产及其制品', 'seafood or any seafood products'],
  seafood_sauce: ['鱼露、蚝油和虾酱等调料', 'seafood seasonings such as fish sauce, oyster sauce and shrimp paste'],
  meat: ['畜肉', 'red meat'], poultry: ['禽肉', 'poultry'], meat_poultry: ['畜肉及禽肉', 'meat and poultry'],
  pork_origin: ['猪肉及所有猪来源成分', 'pork or any pork derivatives'],
  pork_gelatin: ['猪源明胶', 'pork gelatin'], beef_gelatin: ['牛源明胶', 'beef gelatin'],
  animal_product: ['动物来源食材', 'animal products'], animal_derivative: ['动物来源的衍生成分', 'animal derivatives'],
  animal_fat: ['动物油脂', 'animal fats'], animal_stock: ['肉汤', 'meat stock'],
  dairy: ['乳制品', 'dairy products'], cooking_wine: ['料酒', 'cooking wine'], alcohol: ['酒精', 'alcohol'],
  allium: ['葱蒜等五辛', 'alliums such as onion and garlic'], root_vegetable: ['根茎类蔬菜', 'root vegetables'],
  garlic: ['大蒜', 'garlic'], onion: ['洋葱', 'onions'], scallion: ['葱', 'scallions'],
  cilantro: ['香菜', 'cilantro', 'coriander', '芫荽'], cumin: ['孜然', 'cumin', 'jeera'],
  cashew: ['腰果', 'cashews'], almond: ['杏仁', 'almonds', '扁桃仁'], walnut: ['核桃', 'walnuts'],
  hazelnut: ['榛子', 'hazelnuts'], pecan: ['碧根果', 'pecans'], pistachio: ['开心果', 'pistachios'],
  macadamia: ['夏威夷果', 'macadamia nuts'], brazil_nut: ['巴西坚果', 'Brazil nuts'],
  peanut_butter: ['花生酱', 'peanut butter'], peanut_flour: ['花生粉', 'peanut flour'],
  sesame_oil: ['芝麻油', 'sesame oil', '香油'], tahini: ['芝麻酱', 'sesame paste'],
  soy_milk: ['豆浆', 'soy milk'], milk_powder: ['奶粉', 'milk powder'], cream: ['奶油', 'cream'],
  cheese: ['奶酪', 'cheese', '芝士'], whey: ['乳清', 'whey'], yogurt: ['酸奶', 'yogurt', 'yoghurt'],
  ghee: ['酥油', 'ghee'], egg_yolk: ['蛋黄', 'egg yolk'], egg_white: ['蛋清', 'egg white'],
  lamb: ['羔羊肉', 'lamb'], mutton: ['羊肉', 'mutton'], goat: ['山羊肉', 'goat meat'], veal: ['小牛肉', 'veal'],
  duck: ['鸭肉', 'duck'], goose: ['鹅肉', 'goose'], turkey: ['火鸡肉', 'turkey'],
  gelatin: ['明胶', 'gelatin'], animal_rennet: ['动物凝乳酶', 'animal rennet'],
  tallow: ['动物硬脂', 'tallow'], chicken_fat: ['鸡油', 'chicken fat'], duck_fat: ['鸭油', 'duck fat'],
  chicken_broth: ['鸡汤', 'chicken broth'], beef_broth: ['牛肉汤', 'beef broth'],
  chicken_stock: ['鸡高汤', 'chicken stock'], beef_stock: ['牛肉高汤', 'beef stock'],
  wine: ['葡萄酒', 'wine'], beer: ['啤酒', 'beer'], lobster: ['龙虾', 'lobster'], crayfish: ['小龙虾', 'crayfish'],
  oyster: ['生蚝', 'oysters', '牡蛎'], squid: ['鱿鱼', 'squid'], clam: ['蛤蜊', 'clams'], mussel: ['贻贝', 'mussels'],
  scallop: ['扇贝', 'scallops'], octopus: ['章鱼', 'octopus'], chive: ['细香葱', 'chives'],
  shallot: ['红葱头', 'shallots'], garlic_chives: ['韭菜', 'garlic chives'], leek: ['韭葱', 'leeks'],
  potato: ['土豆', 'potatoes', '马铃薯'], carrot: ['胡萝卜', 'carrots'], turnip: ['芜菁', 'turnips'],
  lotus_root: ['莲藕', 'lotus root'], buckwheat: ['荞麦', 'buckwheat'], celery: ['芹菜', 'celery'],
  chili: ['辣椒', 'chili peppers', 'chilli', 'chili pepper'], tomato: ['番茄', 'tomatoes', '西红柿'],
  pineapple: ['菠萝', 'pineapple', '凤梨'], kiwi: ['猕猴桃', 'kiwi', '奇异果'], coconut: ['椰子', 'coconut'],
}

export const vocabulary: Ingredient[] = [
  ...Object.entries(nouns).map(([id, [nameZh, nameEn, ...aliases]]) => ({ id, nameZh, nameEn, aliases, tags: [] })),
  // A category tag on a recipe does not translate an individual ingredient.
  ...ingredients.map(item => ({ ...item, tags: [] })),
]
export const labels = new Map(vocabulary.slice().reverse().map(item => [item.id, pair(item.nameZh, item.nameEn)]))
