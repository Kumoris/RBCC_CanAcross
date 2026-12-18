import { blankDish, duplicates, norm } from './model'
import type { Batch, Category, Dish, ImportRow } from './model'

export function sampleDishes(): Dish[] {
  const items: [string,string,string,Category,string][] = [
    ['鲜虾肠粉', 'Shrimp Rice Rolls', '15', 'rice', 'rolls'],
    ['叉烧包', 'BBQ Pork Buns', '12', 'dimSum', 'pork-buns'],
    ['姜汁豆花', 'Ginger Tofu Pudding', '10', 'dessert', 'douhua'],
    ['虾饺皇', 'Shrimp Dumplings', '', 'dimSum', 'har-gow'],
  ]
  return items.map(([nameZh, nameEn, price, category, image]) => ({
    ...blankDish(), nameZh, nameEn, price, category, image: '/images/' + image + '.webp', demo: true,
  }))
}

export const amount = (text: string) => text.normalize('NFKC').trim().replace(/^¥\s*/, '').replace(/\s*元$/, '').trim()

// Explicitly split typed lines only. A number without a delimiter may be part of a dish name.
export function typedDishes(text: string): Dish[] {
  return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(line => {
    const source = line.normalize('NFKC').replace(/¥\s+/g, '¥')
      .replace(/(\p{Script=Han})(\d+(?:\.\d+)?)元$/u, '$1 ¥$2')
    const match = source.match(/[\s|,;:¥](\d+(?:\.\d+)?)\s*元?$/)
    const names = source.slice(0, match?.index ?? source.length).split(/[|,;\t]/).map(s => s.trim())
    const dish = blankDish()
    dish.price = match?.[1] ?? ''
    for (const name of names.filter(Boolean)) {
      const key = /\p{Script=Han}/u.test(name) ? 'nameZh' : 'nameEn'
      dish[key] = [dish[key], name].filter(Boolean).join(', ')
    }
    return dish
  })
}

export function rowIssue(dish: Dish, existing: Dish[], picked: Dish[]) {
  if (!norm(dish.nameZh) && !norm(dish.nameEn)) return 'name'
  if (existing.some(other => duplicates(dish, other))) return 'existing'
  if (picked.some(other => duplicates(dish, other))) return 'repeated'
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount(dish.price)) || !Number.isFinite(Number(amount(dish.price)))) return 'price'
}

// Only reserve a name when a valid row has actually been chosen. Unchecking a
// duplicate releases the name, so either copy can be kept without overwriting.
export function selectValid(rows: ImportRow[], existing: Dish[]): ImportRow[] {
  const picked: Dish[] = []
  return rows.map(row => {
    const selected = !rowIssue(row.dish, existing, picked)
    if (selected) picked.push(row.dish)
    return { ...row, selected }
  })
}

export function appendDishes(rows: ImportRow[], incoming: Dish[], existing: Dish[]): ImportRow[] {
  const occupied = rows.filter(row => row.selected).map(row => row.dish)
  const appended = selectValid(incoming.map(dish => ({dish, selected: false})), [...existing, ...occupied])
  return [...rows, ...appended]
}

export function reviewBatch(batch: Batch, existing: Dish[]) {
  const selected = batch.rows.filter(row => row.selected).map(row => row.dish)
  const issues = batch.rows.map(({dish}) => rowIssue(dish, existing, selected))
  const blocked = issues.some((issue,i) => issue && batch.rows[i].selected)
  const saved = blocked ? [] : selected.map((dish): Dish => ({
    ...dish, status: 'saved', nameZh: dish.nameZh.trim(), nameEn: dish.nameEn.trim(), price: amount(dish.price),
  }))
  const rows = batch.rows.filter(row => !row.selected || blocked)
  return { issues, blocked, saved, remaining: rows.length ? {...batch,rows} : {input:{},rows} }
}
