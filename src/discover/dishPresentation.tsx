import { previewPrice } from '../data/mock/discoverPrices'
import type { Dish } from '../matching/types'
import { dimensions } from './discoverFilters'

const tagLabels: Record<string, string> = {
  Meals: '正餐', Snacks: '小吃', Drinks: '饮品', Sweet: '甜味', Ginger: '姜', Garlic: '蒜', Chilli: '辣椒', Sesame: '芝麻', 'Soy sauce': '酱油',
  Steamed: '蒸', 'Pan-fried': '煎', Fried: '炸', Braised: '焖', 'Stir-fried': '炒',
}

export function tagLabel(tag: string, zh: boolean) {
  return zh ? tagLabels[tag] ?? tag : tag
}

export function dishTags(dish: Dish, full = false) {
  const tags: string[] = []
  for (const { label, options } of dimensions) {
    if (label === 'Category' && !full) continue
    if (label === 'Cooking Method' && dish.cookingMethods?.length) {
      const methods = dish.cookingMethods.map(method => method === 'stir_fry' ? 'Stir-fried'
        : method === 'steam' ? 'Steamed' : method.replaceAll('_', ' '))
      tags.push(...(full ? methods : methods.slice(0, 1)))
      continue
    }
    for (const [tag, matches] of Object.entries(options)) {
      if (!matches(dish)) continue
      tags.push(tag)
      if (!full || label !== 'Flavour') break
    }
  }
  return [...new Set(tags)]
}

export function familiarComparison(dish: Dish, familiar: string[]) {
  return dish.familiarComparisons?.find(c => familiar.some(f => c.text.toLowerCase().includes(f)))?.text
}

export function comparisonName(text: string) {
  return text.split(' — ')[0].replace(/^.*?\blike /i, '')
}

export function formatDistance(meters?: number) {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return
  return meters < 1000 ? Math.round(meters) + ' m' : (meters / 1000).toFixed(1) + ' km'
}

function DishPrice({ dish, zh }: { dish: Dish; zh: boolean }) {
  const { price, servingUnit } = previewPrice(dish, zh) ?? dish
  if (price == null) return null
  const amount = typeof price === 'string' ? price.trim().replace(/^[¥￥]\s*/, '') : price
  if (typeof amount === 'string' && !/^\d+(\.\d{1,2})?$/.test(amount)) return null
  const yuan = Number(amount)
  if (!Number.isFinite(yuan) || yuan < 0) return null
  const unit = servingUnit?.trim()
  const showUnit = unit && !/^1\s*(?:bowl|plate|碗|盘|份)$/i.test(unit)

  return <div className="dish-price">
    <span>¥{Number.isInteger(yuan) ? yuan : yuan.toFixed(2)}</span>
    {showUnit && <small>{unit}</small>}
  </div>
}

export function DishTitle({ dish, zh, id }: { dish: Dish; zh: boolean; id?: string }) {
  return <div className="dish-title">
    <div className="dish-names">
      <h2 id={id} lang="en">{dish.nameEn}</h2>
      <p lang="zh-CN" className="translation">{dish.nameZh}</p>
    </div>
    <DishPrice dish={dish} zh={zh} />
  </div>
}
