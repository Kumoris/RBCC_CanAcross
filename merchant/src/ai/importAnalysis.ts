import { blankDish, categories, type Batch, type Category, type Dish, type StoreAnalysis } from '../model'
import { amount, appendDishes } from '../menuRows'
import { sections, validSpend, type StoreField } from '../storeFlow'

export const menuPath = '/api/menu-analysis'
export const storePath = '/api/store-analysis'
export const maxStoreText = 4000
export const maxMenuItems = 120

type MenuLine = Pick<Dish, 'nameZh'|'nameEn'|'category'|'price'> & {priceNote?:string}
export type MenuAnalysis = { items:MenuLine[] }

export function record(value:unknown):value is Record<string,unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function text(value:unknown, max = 160) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  return trimmed.length > max || /^(?:null|unknown|none|n\/?a|未知|未提供|待核实|[-—]+)$/i.test(trimmed) ? '' : trimmed
}

export function money(value:unknown) {
  const normalized = amount(typeof value === 'number' ? String(value) : text(value, 30))
  return normalized.length <= 12 && validSpend(normalized) ? normalized : ''
}

// Strip model-provided IDs, selections and approval statuses. Ambiguous amounts
// are transcribed for review, never converted to the first number on the line.
export function parseMenu(raw:unknown):MenuAnalysis | null {
  if (!record(raw) || !Array.isArray(raw.items) || !raw.items.length || raw.items.length > maxMenuItems) return null
  const items:MenuLine[] = []
  for (const line of raw.items) {
    if (!record(line)) return null
    const nameZh = text(line.nameZh)
    const nameEn = text(line.nameEn)
    if (!nameZh && !nameEn) return null
    const ambiguous = line.uncertain !== undefined && line.uncertain !== false
    const price = ambiguous ? '' : money(line.price)
    const priceNote = price ? '' : text(line.priceNote ?? line.price, 60)
    const category = categories.includes(line.category as Category) ? line.category as Category : 'other'
    items.push({nameZh,nameEn,category,price,...(priceNote && {priceNote})})
  }
  return {items}
}

export function addMenuAnalysis(batch:Batch, result:MenuAnalysis, existing:Dish[]): Batch {
  if (batch.parsed || !batch.input.photo || batch.input.demo) return batch
  const items = result.items.map(({nameZh,nameEn,category,price})=>({...blankDish(),nameZh,nameEn,category,price}))
  const rows = appendDishes(batch.rows,items,existing)
  result.items.forEach(({priceNote},i)=>{
    const row = rows[batch.rows.length+i]
    row.fromPhoto = true
    if (priceNote) row.priceNote = priceNote
  })
  return {...batch, parsed:true, rows}
}

const keys = sections.flat()
export function parseStore(raw:unknown, allowEmpty = false):StoreAnalysis | null {
  if (!record(raw) || !record(raw.fields)) return null
  const fields:StoreAnalysis['fields'] = {}
  for (const key of keys) {
    const value = key === 'spend' ? money(raw.fields[key]) : text(raw.fields[key], key === 'phone' ? 50 : 400)
    if (value) fields[key] = value
  }
  if (!allowEmpty && !Object.keys(fields).length) return null
  const questions:StoreAnalysis['questions'] = []
  if (Array.isArray(raw.questions)) {
    for (const q of raw.questions) {
      if (!record(q)) continue
      const field = q.field as StoreField
      const questionZh = text(q.questionZh,140)
      const questionEn = text(q.questionEn,240)
      if (keys.includes(field) && !fields[field] && questionZh && questionEn &&
          !questions.some(item=>item.field===field)) questions.push({field,questionZh,questionEn})
    }
  }
  return {fields,questions}
}
