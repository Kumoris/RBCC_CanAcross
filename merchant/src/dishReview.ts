import { duplicates, facts, norm } from './model'
import type { Detail, Dish, Fact, Input, T } from './model'

export const fixture = {
  rice: ['鲜虾、米浆', 'Shrimp, rice batter'],
  steam: ['蒸制', 'Steamed'],
  shrimp: ['虾（甲壳类）', 'Shrimp (crustacean)'],
  soy: ['酱油', 'Soy sauce'],
  soySesame: ['酱油、少量芝麻油', 'Soy sauce, a little sesame oil'],
  shrimpSoy: ['虾（甲壳类）、大豆', 'Shrimp (crustacean), soy'],
  combinedSoy: ['虾（甲壳类）、花生、芝麻、大豆', 'Shrimp (crustacean), peanuts, sesame, soy'],
  oil: ['花生油', 'Peanut oil'],
  sauce: ['少量芝麻油', 'A little sesame oil'],
  combined: ['虾（甲壳类）、花生、芝麻', 'Shrimp (crustacean), peanuts, sesame'],
} as const
type Key = keyof typeof fixture
// Keep fixture keys separate from merchant text, which language changes must never translate.
export type ReviewDetail = Detail & { fixtureKey?: Key; alternative?: Key }
export function fixtureLabel(key: Key, t: T) {
  const [zh, en] = fixture[key]
  return t(zh, en)
}
export function displayValue(detail: ReviewDetail | undefined, t: T) {
  return detail?.fixtureKey ? fixtureLabel(detail.fixtureKey, t) : detail?.value ?? ''
}

function propose(current: ReviewDetail | undefined, key: Key, t: T): ReviewDetail {
  const value = fixtureLabel(key, t)
  if (!current?.value.trim()) return { value, status: 'suggested', fixtureKey: key }
  if (current.fixtureKey === key || norm(current.value) === norm(value)) return current
  // A new suggestion never replaces information the merchant already entered.
  return { ...current, alternative: key, status: 'conflict' }
}

export function supportsDishSample(dish: Dish) {
  return (!dish.nameZh.trim() && !dish.nameEn.trim()) || dish.image === '/images/rolls.webp'
    || norm(dish.nameZh) === '鲜虾肠粉' || norm(dish.nameEn) === 'shrimpricerolls'
}

export function applyDishSample(dish: Dish, input: Input, t: T): Dish {
  if (!supportsDishSample(dish)) return dish
  const details = { ...dish.details }
  details.ingredients = propose(details.ingredients, 'rice', t)
  details.method = propose(details.method, 'steam', t)
  // The voice and text fixtures mention soy sauce. A photo alone doesn't show this.
  const hasSoy = Boolean(input.text)
  const allergy = details.allergens as ReviewDetail | undefined
  if (hasSoy && (details.sauces as ReviewDetail)?.fixtureKey !== 'soySesame') {
    details.sauces = propose(details.sauces, 'soy', t)
  }
  if (allergy?.fixtureKey !== 'combined' && allergy?.fixtureKey !== 'combinedSoy') {
    details.allergens = propose(details.allergens, hasSoy ? 'shrimpSoy' : 'shrimp', t)
  }
  return {
    ...dish, input, image: input.photo, demo: true, status: 'draft',
    nameZh: dish.nameZh.trim() || '鲜虾肠粉',
    nameEn: dish.nameEn.trim() || 'Shrimp Rice Rolls',
    category: dish.category === 'other' ? 'rice' : dish.category,
    price: dish.price.trim() || '15',
    details,
  }
}

export function applyOilReply(dish: Dish, t: T): Dish {
  if (!dish.input.demo || dish.input.photo !== '/images/rolls.webp') return dish
  const details = { ...dish.details }
  details.cookingOil = propose(details.cookingOil, 'oil', t)
  const hasSoy = Boolean(dish.input.text)
  const sauces = details.sauces as ReviewDetail | undefined
  details.sauces = propose(
    sauces?.fixtureKey === 'soy' && sauces.status === 'suggested' ? undefined : sauces,
    hasSoy ? 'soySesame' : 'sauce', t,
  )
  const allergy = details.allergens as ReviewDetail | undefined
  // Only broaden the original unreviewed demo suggestion automatically.
  details.allergens = propose(
    (allergy?.fixtureKey === 'shrimp' || allergy?.fixtureKey === 'shrimpSoy') && allergy.status === 'suggested'
      ? undefined : allergy,
    hasSoy ? 'combinedSoy' : 'combined', t,
  )
  return { ...dish, details, status: 'draft' }
}

export function reviewDish(dish: Dish, dishes: Dish[]) {
  const conflicts = facts.filter(k => dish.details[k]?.status === 'conflict')
  const verified = facts.filter(k => dish.details[k]?.status === 'confirmed' && dish.details[k]?.value.trim())
  const duplicate = dishes.find(item => duplicates(item, dish))
  const invalidName = !dish.nameZh.trim() && !dish.nameEn.trim()
  const invalidPrice = !/^\d+(?:\.\d{1,2})?$/.test(dish.price.trim()) || !Number.isFinite(Number(dish.price))
  const pending: Fact[] = ['cookingOil','crossContact','allergens','ingredients','sauces','broth','method']
  if (!supportsDishSample(dish)) {
    pending.sort((a, b) => Number(Boolean(dish.details[b])) - Number(Boolean(dish.details[a])))
  }
  return { conflicts, verified, duplicate, invalidName, invalidPrice, pending: pending.filter(k => !verified.includes(k)) }
}

// Keep merchant edits and suggestions from the other source when replacing a photo or note.
export function replaceDishSource(dish: Dish, input: Input): Dish {
  const details = {...dish.details}
  const next: Dish = {...dish, input, image:input.photo, details, status:'draft'}
  const leavesSample = dish.input.demo && !input.demo
  if (dish.textReview && input.text !== dish.input.text) {
    const {filled} = dish.textReview
    for (const key of ['nameZh','nameEn','price'] as const) {
      if (next[key]===filled[key]) next[key]=''
    }
    if (next.category===filled.category) next.category='other'
    for (const key of facts) {
      const detail=details[key]
      if (detail?.status==='suggested' && detail.value===filled[key]) delete details[key]
    }
    delete next.textReview
  }
  if ((dish.photoReview && input.photo !== dish.input.photo) || leavesSample) {
    const defaults = dish.photoReview?.filled ?? (dish.input.photo === '/images/rolls.webp'
      ? {nameZh:'鲜虾肠粉',nameEn:'Shrimp Rice Rolls',category:'rice'} : {})
    if (next.nameZh === defaults.nameZh) next.nameZh = ''
    if (next.nameEn === defaults.nameEn) next.nameEn = ''
    if (next.category === defaults.category) next.category = 'other'
    if (leavesSample && dish.input.photo === '/images/rolls.webp' && next.price === '15') next.price = ''
    delete next.photoReview
    next.demo = false
    for (const key of facts) {
      const detail: ReviewDetail | undefined = details[key]
      if (detail?.status === 'suggested' && !next.textReview?.filled[key]) delete details[key]
      if (detail?.alternative) details[key] = {value:detail.value, status:'unknown'}
    }
  }
  return next
}
