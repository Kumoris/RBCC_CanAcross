import type { Dish, Ingredient, IngredientRef } from './types'

// Only exact aliases become rules. In particular, coconut milk is not milk.
const aliases: Record<string, string[]> = {
  pork: ['猪肉', 'pork_meat'], lard: ['猪油', 'pork_fat'],
  pork_origin: ['全部猪来源成分', 'pork_derivatives'], pork_bone_broth: ['猪骨汤', 'pork_broth'],
  pork_gelatin: ['猪源明胶', '猪明胶', 'porcine_gelatin'], pork_skin_jelly: ['猪皮冻'],
  meat: ['畜肉'], poultry: ['禽肉'], beef: ['牛肉'], chicken: ['鸡肉'],
  alcohol: ['酒精'], cooking_wine: ['料酒'], shaoxing_wine: ['绍兴酒'],
  animal_product: ['动物来源成分', 'animal_products'], animal_derivative: ['animal_derivatives'],
  animal_fat: ['动物油脂', 'animal_fats'], animal_stock: ['肉汤', 'meat_stock', 'meat_broth'],
  honey: ['蜂蜜'], egg: ['鸡蛋', '蛋', 'eggs'], milk: ['牛奶'], dairy: ['乳制品', '奶制品', 'milk_products'],
  peanut: ['花生', 'peanuts', 'groundnut', 'groundnuts'], peanut_oil: ['花生油', 'groundnut_oil'],
  tree_nut: ['树坚果', 'tree_nuts'], almond: ['杏仁', 'almonds'], cashew: ['腰果', 'cashews'],
  soy: ['大豆', '黄豆', 'soybean', 'soybeans', 'soya'], sesame: ['芝麻', 'sesame_seeds'],
  wheat: ['小麦'], gluten: ['麸质'],
  seafood: ['海鲜', '水产'], fish: ['鱼', '鱼类', 'fishes'], shellfish: ['虾蟹、贝类等'],
  crustacean: ['甲壳类', '虾蟹等甲壳类', 'crustaceans'],
  mollusc: ['软体动物', '贝类等软体动物', '贝类及鱿鱼等软体动物', 'molluscs', 'mollusk', 'mollusks'],
  shrimp: ['虾', '虾仁', 'shrimps', 'prawn', 'prawns'], crab: ['蟹', '螃蟹', 'crabs'],
  dried_shrimp: ['虾米', '虾干', 'dried_shrimps'], seafood_sauce: ['海鲜调味料', 'seafood_sauces'],
  fish_sauce: ['鱼露'], oyster_sauce: ['蚝油'], shrimp_paste: ['虾酱'],
  allium: ['五辛', 'alliums'], root_vegetable: ['根茎类蔬菜', 'root_vegetables'],
  garlic: ['大蒜', '蒜'], onion: ['洋葱', 'onions'], scallion: ['葱', 'scallions', 'spring_onion', 'green_onion'],
}

// Each child can belong to several groups. Resolve transitively in one direction only.
const groups: Record<string, string[]> = {
  pork_origin: ['pork', 'lard', 'pork_bone_broth', 'pork_gelatin', 'pork_skin_jelly'],
  meat: ['pork', 'beef', 'lamb', 'mutton', 'goat', 'veal'],
  poultry: ['chicken', 'duck', 'goose', 'turkey'],
  animal_derivative: ['gelatin', 'pork_skin_jelly', 'animal_rennet'],
  gelatin: ['pork_gelatin', 'beef_gelatin'], animal_fat: ['lard', 'tallow', 'duck_fat', 'chicken_fat'],
  animal_stock: ['pork_bone_broth', 'chicken_broth', 'beef_broth', 'chicken_stock', 'beef_stock'],
  animal_product: ['pork_origin', 'meat', 'poultry', 'seafood', 'animal_derivative', 'animal_fat',
    'animal_stock', 'egg', 'dairy', 'honey'],
  alcohol: ['cooking_wine', 'wine', 'beer'], cooking_wine: ['shaoxing_wine'],
  egg: ['egg_yolk', 'egg_white'], dairy: ['milk', 'butter', 'cream', 'cheese', 'milk_powder', 'whey', 'yogurt', 'ghee'],
  peanut: ['peanut_oil', 'peanut_butter', 'peanut_flour'],
  tree_nut: ['almond', 'cashew', 'walnut', 'hazelnut', 'pecan', 'pistachio', 'macadamia', 'brazil_nut'],
  soy: ['tofu', 'soy_sauce', 'edamame', 'soy_milk'], sesame: ['sesame_oil', 'tahini'],
  wheat: ['wheat_flour', 'wheat_starch'],
  seafood: ['fish', 'shellfish', 'seafood_sauce'], shellfish: ['crustacean', 'mollusc'],
  crustacean: ['shrimp', 'crab', 'lobster', 'crayfish'], mollusc: ['oyster', 'squid', 'clam', 'mussel', 'scallop', 'octopus'],
  seafood_sauce: ['fish_sauce', 'oyster_sauce', 'shrimp_paste', 'xo_sauce'],
  shrimp: ['dried_shrimp', 'shrimp_paste'], oyster: ['oyster_sauce'], fish: ['fish_sauce'],
  allium: ['scallion', 'onion', 'garlic', 'chive', 'leek', 'shallot', 'garlic_chives'],
  root_vegetable: ['ginger', 'garlic', 'potato', 'carrot', 'radish', 'turnip', 'lotus_root'],
}

const parents = new Map<string, string[]>()
const vocabulary = new Map<string, string>()
for (const [parent, children] of Object.entries(groups)) {
  vocabulary.set(parent, parent)
  for (const child of children) {
    vocabulary.set(child, child)
    parents.set(child, [...(parents.get(child) ?? []), parent])
  }
}
for (const [id, names] of Object.entries(aliases)) {
  vocabulary.set(id, id)
  for (const name of names) vocabulary.set(name, id)
}

export function normalizeTag(value: string): string {
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, '_')
  return vocabulary.get(key) ?? key
}

export function resolveIngredient(value: string, ingredients: readonly Ingredient[]): string | undefined {
  const key = normalizeTag(value)
  if (vocabulary.has(key)) return key
  for (const item of ingredients) {
    if ([item.id, item.nameEn, item.nameZh, ...(item.aliases ?? [])].some(name => name && normalizeTag(name) === key)) {
      return normalizeTag(item.id)
    }
    if (item.tags?.some(tag => normalizeTag(tag) === key)) return key
  }
}

export function ingredientTags(item: Ingredient): Set<string> {
  const tags = new Set([item.id, ...(item.tags ?? [])].map(normalizeTag))
  for (const name of [item.nameEn, item.nameZh, ...(item.aliases ?? [])]) {
    if (!name) continue
    const key = normalizeTag(name)
    if (vocabulary.has(key)) tags.add(key)
  }
  // The old catalog used "pork" as an origin tag on lard, stock and jelly.
  if (['lard', 'pork_bone_broth', 'pork_skin_jelly'].includes(item.id)) tags.delete('pork')
  for (const tag of tags) {
    for (const parent of parents.get(tag) ?? []) tags.add(parent)
  }
  return tags
}

// Direct allergen declarations can name a family. Never infer which member
// was used unless the record identifies a child of that family.
export const allergenLabels = new Set(['peanut', 'tree_nut', 'milk', 'dairy', 'egg', 'fish', 'crustacean',
  'mollusc', 'shellfish', 'seafood', 'soy', 'wheat', 'gluten', 'sesame'])

export function unspecifiedFamily(tags: ReadonlySet<string>, target: string): string | undefined {
  const ancestors = new Set([target])
  for (const id of ancestors) {
    for (const group of parents.get(id) ?? []) {
      if (allergenLabels.has(group) && tags.has(group) && !groups[group].some(child => tags.has(child))) return group
      ancestors.add(group)
    }
  }
}

type Trace = {
  id: string
  path: string[]
  item?: Ingredient
  issue?: 'missing' | 'cycle'
}

function* expand(id: string, byId: ReadonlyMap<string, Ingredient>, ancestors: string[]): Generator<Trace> {
  const item = byId.get(id)
  const path = [...ancestors, id]
  if (!item || ancestors.includes(id)) {
    yield { id, path, issue: item ? 'cycle' : 'missing' }
    return
  }
  yield { id, path, item }
  for (const child of item.components ?? []) yield* expand(child, byId, path)
}

// Shared by the v2 matcher and the original single-dish API. A repeated ingredient
// in another branch is valid, so detect cycles on the current path only.
export function* ingredientPaths(dish: Dish, byId: ReadonlyMap<string, Ingredient>) {
  const fields = ['ingredients', 'compoundIngredients', 'cookingOil', 'broth', 'sauces', 'allergens', 'mayContain'] as const
  for (const field of fields) {
    for (const entry of dish[field] ?? []) {
      const ref: Exclude<IngredientRef, string> = typeof entry === 'string' ? { ingredientId: entry } : entry
      for (const node of expand(ref.ingredientId, byId, [])) {
        yield { ...node, field, ref, possible: field === 'mayContain' }
      }
    }
  }
}

export function tagLabelZh(id: string, fallback: string): string {
  if (!Object.hasOwn(aliases, id)) return fallback
  return aliases[id].find(name => /[\u4e00-\u9fff]/.test(name)) ?? fallback
}
