import { z } from 'zod'

const text = max => z.string().trim().max(max).regex(/^[^\p{Cc}\p{Cf}<>]*$/u)
const label = text(120)
const list = z.array(label.min(1)).max(24)
const box = z.tuple(Array.from({ length: 4 }, () => z.number().min(0).max(1000)))
const dish = z.strictObject({
  nameZh: label.nullable(), nameEn: label.nullable(),
  price: z.number().min(0).max(1e6).nullable().optional(),
  currency: text(8).nullable().optional(), priceOptions: label.nullable().optional(),
  category: label.nullable().optional(), cuisine: label.nullable().optional(),
  description: text(420).nullable().optional(), flavor: text(240).nullable().optional(),
  cookingMethods: list.optional(), visibleIngredients: list.optional(),
  explicitIngredients: list.optional(), potentialHiddenIngredients: list.optional(),
  unknownFactors: list.optional(), needsReview: z.boolean(),
  bbox: box.nullable().optional(),
})
const response = z.strictObject({
  imageType: z.enum(['menu', 'food', 'unsupported']),
  sourceLanguage: text(32).nullable(),
  dishes: z.array(dish).max(60),
})
export const scanSchema = z.toJSONSchema(response)

function overlaps([x, y, r, b], [u, v, s, t]) {
  const area = Math.max(0, Math.min(r, s) - Math.max(x, u)) * Math.max(0, Math.min(b, t) - Math.max(y, v))
  return area > 0.25 * Math.min((r - x) * (b - y), (s - u) * (t - v))
}

export function parseScan(raw) {
  // Geometry is optional. A bad coordinate must never hide a readable menu.
  const data = response.extend({ dishes: z.array(dish.extend({ bbox: box.nullish().catch(null) })).max(60) }).parse(raw)
  if (data.imageType === 'unsupported') return { ...data, dishes: [] }
  if (!data.dishes.length || (data.imageType === 'food' && data.dishes.length !== 1)) throw Error('Missing dish')
  for (const d of data.dishes) {
    if (!/\p{L}/u.test(d.nameZh || d.nameEn || '')) throw Error('Missing name')
    if (!d.nameZh || !d.nameEn) d.needsReview = true
    if (data.imageType === 'food') d.price = d.priceOptions = d.currency = d.bbox = null
  }
  const unreliable = data.dishes.some(({ bbox, needsReview }, i) => {
    if (!bbox || needsReview) return true
    const [x, y, r, b] = bbox
    return r - x < 18 || b - y < 8 || b - y > 300 ||
      data.dishes.slice(0, i).some(other => overlaps(bbox, other.bbox))
  })
  if (unreliable) for (const d of data.dishes) d.bbox = null
  return data
}
