import { facts, type Dish, type TextReview } from '../model'
import { parseAssistant, type DishFields, type Question } from './assistant'

type DishText = {fields:DishFields; question?:Question}

// The shared assistant also handles menus and stores. This editor accepts one dish only.
export function parseDishText(raw:unknown):DishText|null {
  const result = parseAssistant(raw)
  if (result?.draft.kind !== 'dish') return null
  const {fields} = result.draft
  if (!fields.nameZh && !fields.nameEn && !fields.price && !facts.some(k=>fields[k])) return null
  return {fields,question:result.question}
}

export function applyDishText(dish:Dish, {fields,question}:DishText):Dish {
  if (dish.input.demo || !dish.input.text?.trim() || dish.textReview) return dish
  const filled:TextReview['filled'] = {}
  const next:Dish = {...dish,details:{...dish.details},status:'draft',demo:false}
  for (const key of ['nameZh','nameEn','price'] as const) {
    if (fields[key] && !dish[key].trim()) next[key]=filled[key]=fields[key]
  }
  if (dish.category==='other' && fields.category!=='other') {
    next.category=filled.category=fields.category
  }
  for (const key of facts) {
    const value=fields[key]
    const current=dish.details[key]
    if (!value || current?.value.trim() || current?.status==='confirmed' || current?.status==='conflict') continue
    next.details[key]={value,status:'suggested'}
    filled[key]=value
  }
  next.textReview={filled,question}
  return next
}
