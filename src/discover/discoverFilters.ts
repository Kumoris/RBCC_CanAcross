import type { MatchingUser as User } from './matching'
import type { Dish, Ingredient } from '../matching/types'
import { ingredientPaths, ingredientTags } from '../matching/ingredientRules'
import templates from '../data/dietTemplates.json'

type DishPick = { dish: Dish }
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

export function profileNeeds(user: User) {
  return {
    templates: user.templates,
    allergens: user.allergens,
    customExclusions: user.customExclusions,
    requireHalalMeat: user.requireHalalMeat ?? user.templates.includes('halal'),
  }
}

export type DietaryNeeds = ReturnType<typeof profileNeeds>

type DietaryOption = {
  label: string
  saved: boolean
  checked: boolean
  coveredBy?: string
  next: DietaryNeeds
}

function toggle<T>(selected: T[], value: T) {
  return selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]
}

// Build options from the original profile so unchecked needs remain available.
export function dietaryGroups(user: User, needs: DietaryNeeds): { label: string; items: DietaryOption[] }[] {
  const exclusions = new Set([...user.customExclusions, 'seafood', 'pork', 'beef'])
  return [
    {
      label: 'Dietary restrictions',
      items: user.templates.map(id => ({
        label: readable(id), saved: true, checked: needs.templates.includes(id),
        next: { ...needs, templates: toggle(needs.templates, id) },
      })),
    },
    {
      label: 'Restaurant certification',
      items: profileNeeds(user).requireHalalMeat ? [{
        label: 'Halal-certified meat', saved: true, checked: needs.requireHalalMeat,
        next: { ...needs, requireHalalMeat: !needs.requireHalalMeat },
      }] : [],
    },
    {
      label: 'Food allergies',
      items: user.allergens.map(tag => ({
        label: `${readable(tag)} allergy`, saved: true, checked: needs.allergens.includes(tag),
        next: { ...needs, allergens: toggle(needs.allergens, tag) },
      })),
    },
    {
      label: 'Additional ingredient exclusions',
      items: [...exclusions].map(tag => ({
        label: `No ${tag.replaceAll('_', ' ')}`, saved: user.customExclusions.includes(tag),
        checked: needs.customExclusions.includes(tag),
        coveredBy: needs.templates.filter(id => templates[id].includes(tag)).map(readable).join(', '),
        next: { ...needs, customExclusions: toggle(needs.customExclusions, tag) },
      })),
    },
  ].filter(group => group.items.length)
}

// These fixtures have no structured filter tags. Use only words in the supplied
// names and comparisons, and named flavour ingredients (never mayContain).
const named = (pattern: RegExp) => (dish: Dish) => pattern.test(dish.nameEn)
const described = (pattern: RegExp) => (dish: Dish) =>
  dish.familiarComparisons?.some(({ text }) => pattern.test(text)) ?? false
const listed = (id: string) => (dish: Dish) =>
  dish.ingredients?.some(ref => (typeof ref === 'string' ? ref : ref.ingredientId) === id) ?? false

export const dimensions = [
  {
    label: 'Category',
    hint: 'From dish names',
    options: {
      Meals: named(/\b(chicken|gai lan|fish|congee|chow fun|noodle soup|bok choy|fried rice)\b/i),
      Drinks: named(/\b(tea|coffee|juice|soda|smoothie|lemonade|drink)\b/i),
      Snacks: named(/\b(rice rolls|pudding|har gow|egg tarts?|sesame balls|turnip cake|bao|sago)\b/i),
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
export const emptyFilters: Filters = { Category: [], Flavour: [], 'Cooking Method': [] }

export function toggleFilter(filters: Filters, dimension: Dimension, option: string): Filters {
  return { ...filters, [dimension]: toggle(filters[dimension], option) }
}

export type FilterDimension = {
  label: Dimension
  hint: string
  options: Record<string, (dish: Dish) => boolean>
}

export function filterDishes<T extends DishPick>(eligible: T[], filters: Filters, groups: readonly FilterDimension[] = dimensions) {
  return eligible.filter(({ dish }) => groups.every(({ label, options }) =>
    !filters[label].length || Object.entries(options).some(([option, matches]) =>
      filters[label].includes(option) && matches(dish)
    )
  ))
}

// These three optional exclusions only narrow the current page. Resolve the
// same ingredient paths as the engine, including oils, sauces and traces.
export const extraOptions = ['seafood', 'pork', 'beef'] as const
export type Extra = typeof extraOptions[number]
export function applyExtras<T extends DishPick>(rows: T[], extras: Extra[], ingredients: ReadonlyMap<string, Ingredient>) {
  if (!extras.length) return rows
  return rows.filter(({ dish }) => {
    if (!dish.ingredients?.length) return false
    for (const { item } of ingredientPaths(dish, ingredients)) {
      if (!item) return false
      const tags = ingredientTags(item)
      if (extras.some(id => tags.has(id) || (id === 'pork' && tags.has('pork_origin')))) return false
    }
    return true
  })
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

export function orderDishes<T extends DishPick>(filtered: T[], { positions }: Ordering) {
  if (!positions) return filtered
  const position = (item: DishPick) => positions.get(item.dish.id) ?? Number.MAX_SAFE_INTEGER
  return [...filtered].sort((a, b) => position(a) - position(b))
}
