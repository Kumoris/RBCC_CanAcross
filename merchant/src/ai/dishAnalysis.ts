import { categories, questionFields } from '../model'
import type { Category, Dish, DishQuestion, Fact, T } from '../model'

export const analysisPath = '/api/dish-analysis'
export const imageLimit = 4 * 1024 * 1024 // encoded JPEG, not the original upload

export const allergenLabels = {
  milk:['牛奶','Milk'], egg:['蛋','Egg'], peanut:['花生','Peanut'], treeNut:['坚果','Tree nut'],
  soy:['大豆','Soy'], wheat:['小麦','Wheat'], fish:['鱼','Fish'], sesame:['芝麻','Sesame'],
  crustacean:['甲壳类','Crustaceans'], mollusc:['软体动物','Molluscs'],
} as const

export type DishAnalysis = {
  nameZh:string
  nameEn:string
  category:Category
  ingredients:string[]
  method:string
  potentialAllergens:(keyof typeof allergenLabels)[]
  followUp:DishQuestion
}

// Pick only reviewable suggestions. Prices, confirmations and hidden ingredients
// cannot be assigned by the upstream response, even if it includes extra keys.
export function parseAnalysis(raw: unknown): DishAnalysis | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const text = (value:unknown, max:number) =>
    typeof value === 'string' && value.trim().length <= max ? value.trim() : ''
  const nameZh = text(data.nameZh, 80)
  const nameEn = text(data.nameEn, 120)
  const question = data.followUp as Partial<DishQuestion> | undefined
  const questionZh = text(question?.questionZh, 140)
  const questionEn = text(question?.questionEn, 240)
  if (data.isDish === false || !nameZh || !nameEn || !questionZh || !questionEn ||
    !question?.field || !questionFields.includes(question.field) ||
    !Array.isArray(data.ingredients) || data.ingredients.length > 20 ||
    !categories.includes(data.category as Category)) return null
  const ingredients = data.ingredients.map(item => text(item, 60)).filter(Boolean)
  const potentialAllergens = Array.isArray(data.potentialAllergens)
    ? data.potentialAllergens.filter((v):v is keyof typeof allergenLabels =>
      typeof v === 'string' && Object.hasOwn(allergenLabels, v)) : []
  return {
    nameZh, nameEn, category:data.category as Category, ingredients,
    method:text(data.method, 100), potentialAllergens:[...new Set(potentialAllergens)],
    followUp:{field:question.field, questionZh, questionEn},
  }
}

export function applyAnalysis(dish:Dish, result:DishAnalysis, t:T):Dish {
  if (dish.input.demo || !dish.input.photo || dish.photoReview) return dish
  const filled = {
    ...(!dish.nameZh.trim() && { nameZh: result.nameZh }),
    ...(!dish.nameEn.trim() && { nameEn: result.nameEn }),
    ...(dish.category === 'other' && { category: result.category }),
  }
  const details = { ...dish.details }
  function suggest(key:Fact, value:string) {
    const old = details[key]
    if (!value || old?.value.trim() || old?.status === 'confirmed' || old?.status === 'conflict') return
    details[key] = { value, status:'suggested' }
  }
  suggest('ingredients', result.ingredients.join(t('、', ', ')))
  suggest('method', result.method)
  const risks = result.potentialAllergens.map(k => t(allergenLabels[k][0],allergenLabels[k][1]))
  if (risks.length) suggest('allergens', t('可能含有','May contain ') + risks.join(t('、', ', ')))
  return { ...dish, ...filled, details, demo:false, status:'draft',
    photoReview:{ question:result.followUp, reply:'', state:'asking', filled } }
}

export function applyReply(dish:Dish):Dish {
  const review = dish.photoReview
  if (!review || review.state !== 'asking' || !review.reply.trim()) return dish
  const field = review.question.field
  const current = dish.details[field]
  if (current?.value.trim() || current?.status === 'confirmed' || current?.status === 'conflict') return dish
  return { ...dish, status:'draft',
    details:{ ...dish.details, [field]:{value:review.reply.trim(), status:'unknown'} },
    photoReview:{ ...review, state:'applied', reply:'' } }
}
