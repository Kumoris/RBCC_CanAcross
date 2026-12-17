import type { discover } from './guide'
import type { Dish, User } from './matching'

type DishPick = ReturnType<typeof discover>[number]
type Preferences = Pick<User, 'likes'> & {
  familiarDishIds?: string[]
  exploreNewFood?: boolean
}

export function hasPreferences(user: Preferences) {
  return Boolean(user.likes?.length || user.familiarDishIds?.length)
}

export function defaultMode(user: Preferences) {
  return hasPreferences(user) && !user.exploreNewFood ? 'familiar' : 'surprise'
}

function readable(tag: string) {
  return tag.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase())
}

export function dietaryGroups(user: User) {
  return [
    { label: 'Dietary restrictions', items: user.templates.map(readable) },
    // The halal template also enforces this separate restaurant rule in matchDish.
    { label: 'Restaurant certification', items: user.templates.includes('halal') ? ['Halal-certified meat'] : [] },
    { label: 'Food allergies', items: user.allergens.map(readable) },
    { label: 'Excluded ingredients', items: user.customExclusions.map(readable) },
  ].filter(group => group.items.length)
}

// These fixtures have no structured filter tags. Use only words in the supplied
// names and comparisons, and named flavour ingredients (never mayContain).
const named = (pattern: RegExp) => (dish: Dish) => pattern.test(dish.nameEn)
const described = (pattern: RegExp) => (dish: Dish) =>
  dish.familiarComparisons?.some(({ text }) => pattern.test(text)) ?? false
const listed = (id: string) => (dish: Dish) => dish.ingredients.some(item => item.ingredientId === id)

export const dimensions = [
  {
    label: 'Category',
    hint: 'From dish names',
    options: {
      'Rice & Noodles': named(/\b(rice|noodles?|chow fun|congee)\b/i),
      Chicken: named(/\bchicken\b/i),
      Seafood: named(/\b(fish|shrimp)\b/i),
      Vegetables: named(/\b(gai lan|bok choy)\b/i),
      Desserts: named(/\b(pudding|egg tarts?|mango pomelo sago)\b/i),
    },
  },
  {
    label: 'Flavour',
    hint: 'From comparisons and listed ingredients',
    options: {
      Sweet: described(/\bsweet\b/i),
      Ginger: listed('ginger'),
      Garlic: listed('garlic'),
      Chilli: listed('chopped_chili'),
      Sesame: listed('sesame'),
      'Soy sauce': listed('soy_sauce'),
    },
  },
  {
    label: 'Texture',
    hint: 'From available dish comparisons',
    options: {
      Crispy: described(/\b(crisp|crispy)\b/i),
      Silky: described(/\bsilky\b/i),
      Soft: described(/\bsoft\b/i),
      Smooth: described(/\bsmooth\b/i),
    },
  },
  {
    label: 'Cooking Method',
    hint: 'From dish names',
    options: {
      Steamed: named(/\bsteamed\b/i),
      'Pan-fried': named(/\bpan-fried\b/i),
      Fried: named(/\bfried\b/i),
      Braised: named(/\bbraised\b/i),
    },
  },
] as const

export type Dimension = typeof dimensions[number]['label']
export type Filters = Record<Dimension, string[]>
export const emptyFilters: Filters = { Category: [], Flavour: [], Texture: [], 'Cooking Method': [] }

export function toggleFilter(filters: Filters, dimension: Dimension, option: string): Filters {
  const selected = filters[dimension]
  return {
    ...filters,
    [dimension]: selected.includes(option)
      ? selected.filter(value => value !== option)
      : [...selected, option],
  }
}

export function filterDishes(eligible: DishPick[], filters: Filters) {
  return eligible.filter(({ dish }) => dimensions.every(({ label, options }) =>
    !filters[label].length || Object.entries(options).some(([option, matches]) =>
      filters[label].includes(option) && matches(dish)
    )
  ))
}

// A future profile ranker can supply dish ID positions without replacing the
// filtered list. Missing ranks keep discover's confidence/classic order.
export type Ordering =
  | { mode: 'familiar'; positions?: ReadonlyMap<string, number> }
  | { mode: 'surprise'; positions: ReadonlyMap<string, number> }

// Shuffle the full dietary-eligible pool once per request. Filtering only
// changes which positions are visible, so clearing a filter restores the order.
export function shuffledOrder(eligible: DishPick[], mode: Ordering['mode'], visible: DishPick[] = []): Ordering {
  const ids = eligible.map(item => item.dish.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const positions = new Map(ids.map((id, index) => [id, index]))
  const next = { mode, positions }
  // Always show a different first dish on an explicit shuffle, even with just two matches.
  if (visible.length > 1) {
    const [first, second] = orderDishes(visible, next)
    if (first === visible[0]) {
      const start = positions.get(first.dish.id)!
      positions.set(first.dish.id, positions.get(second.dish.id)!)
      positions.set(second.dish.id, start)
    }
  }
  return next
}

export function orderDishes(filtered: DishPick[], { positions }: Ordering) {
  if (!positions) return filtered
  const position = (item: DishPick) => positions.get(item.dish.id) ?? Number.MAX_SAFE_INTEGER
  return [...filtered].sort((a, b) => position(a) - position(b))
}
