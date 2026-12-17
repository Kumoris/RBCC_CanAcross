import { describe, expect, it } from 'vitest'
import { discover, users } from './guide'
import {
  defaultMode, dietaryGroups, emptyFilters, filterDishes, hasPreferences, orderDishes, shuffledOrder, toggleFilter,
} from './discoverFilters'

const persona = (id: string) => users.find(user => user.id === id)!
const linh = persona('linh')
const ids = (items: ReturnType<typeof discover>) => items.map(item => item.dish.id)

describe('Discover profile settings', () => {
  it('counts only active groups, including the halal certification rule', () => {
    expect(dietaryGroups(persona('amir'))).toEqual([
      { label: 'Dietary restrictions', items: ['Halal'] },
      { label: 'Restaurant certification', items: ['Halal-certified meat'] },
    ])
    expect(dietaryGroups(linh)).toEqual([])
    expect(dietaryGroups({ ...persona('alex'), customExclusions: ['fish_sauce'] })).toEqual([
      { label: 'Food allergies', items: ['Peanut'] },
      { label: 'Excluded ingredients', items: ['Fish sauce'] },
    ])
  })

  it('uses saved tastes or familiar dishes unless exploration was requested', () => {
    expect(hasPreferences({})).toBe(false)
    expect(defaultMode({ likes: [] })).toBe('surprise')
    expect(defaultMode(linh)).toBe('familiar')
    expect(defaultMode({ familiarDishIds: ['rolls'] })).toBe('familiar')
    expect(defaultMode({ ...linh, exploreNewFood: true })).toBe('surprise')
  })
})

describe('Discover session filters', () => {
  const all = discover(linh)

  it('matches any selection within each group and every group across filters', () => {
    const filters = { ...emptyFilters, Category: ['Rice & Noodles', 'Desserts'], Texture: ['Crispy', 'Soft'] }
    expect(ids(filterDishes(all, filters)).sort()).toEqual(['pudding', 'rolls'])
    const withSesame = toggleFilter(filters, 'Flavour', 'Sesame')
    expect(ids(filterDishes(all, withSesame))).toEqual(['rolls'])
    expect(filterDishes(all, toggleFilter(withSesame, 'Cooking Method', 'Braised'))).toEqual([])
    expect(toggleFilter(withSesame, 'Flavour', 'Sesame')).toEqual(filters)
    expect(filterDishes(all, emptyFilters)).toEqual(all)
  })

  it('does not infer sweetness from sugar or cooking method from a compared dish', () => {
    expect(ids(filterDishes(all, { ...emptyFilters, Flavour: ['Sweet'] }))).toEqual(['douhua'])
    expect(ids(filterDishes(all, { ...emptyFilters, 'Cooking Method': ['Steamed', 'Braised'] })).sort())
      .toEqual(['edamame-chicken', 'fish'])
  })

  it('can apply supplied familiar ranks only to remaining dishes, keeping unranked dishes in order', () => {
    const eligible = discover(persona('alex'))
    const positions = new Map([['sesame-balls', 0], ['fish', 1]])
    expect(ids(orderDishes(eligible, { mode: 'familiar', positions })))
      .toEqual(['fish', ...ids(eligible).filter(id => id !== 'fish')])
  })

  it.each(['familiar', 'surprise'] as const)('reshuffles two visible dishes in %s without changing mode or eligibility', mode => {
    const eligible = discover({ ...linh, allergens: ['peanut'] })
    const filters = { ...emptyFilters, Texture: ['Silky'] }
    const visible = filterDishes(eligible, filters)
    expect(visible).toHaveLength(2)
    const order = shuffledOrder(eligible, mode, visible)
    expect(order.mode).toBe(mode)
    const shuffled = orderDishes(visible, order)
    expect(shuffled).toEqual([visible[1], visible[0]])
    expect(orderDishes(shuffled, shuffledOrder(eligible, mode, shuffled))).toEqual(visible)
    const cleared = orderDishes(eligible, order)
    expect(ids(cleared).sort()).toEqual(ids(eligible).sort())
    expect(filterDishes(cleared, filters)).toEqual(shuffled)
  })

  it.each(users)('keeps eligibility and relative shuffle order for $name across filtering and clearing', user => {
    const eligible = discover(user)
    const original = ids(eligible)
    const filtered = filterDishes(eligible, { ...emptyFilters, Category: ['Desserts', 'Rice & Noodles'] })
    const familiar = orderDishes(filtered, { mode: 'familiar' })
    expect(ids(familiar)).toEqual(ids(filtered))
    const shuffle = shuffledOrder(eligible, 'surprise')
    const shuffled = orderDishes(eligible, shuffle)
    expect(ids(orderDishes(filtered, shuffle))).toEqual(ids(shuffled.filter(item => filtered.includes(item))))
    expect(ids(orderDishes(filtered, shuffle)).sort()).toEqual(ids(familiar).sort())
    expect(orderDishes(filterDishes(eligible, emptyFilters), shuffle)).toEqual(shuffled)
    expect(ids(eligible)).toEqual(original)
  })

  it('never reintroduces listed, possible or custom exclusions when reshuffling', () => {
    const eligible = discover({ ...linh, allergens: ['peanut'], customExclusions: ['pork', 'beef'] })
    for (let round = 0; round < 5; round++) {
      const order = shuffledOrder(eligible, 'surprise')
      const visible = ids(orderDishes(filterDishes(eligible, emptyFilters), order))
      expect(visible).toContain('rolls')
      for (const blocked of ['chicken', 'congee', 'sesame-balls', 'har-gow', 'wonton', 'chow-fun', 'edamame-chicken']) {
        expect(visible).not.toContain(blocked)
      }
      expect(visible.sort()).toEqual(ids(eligible).sort())
    }
  })
})
