import { describe, expect, it } from 'vitest'
import { discover, users } from './guide'
import {
  defaultMode, dietaryGroups, emptyFilters, filterDishes, hasPreferences, orderDishes, profileNeeds, shuffledOrder, toggleFilter,
} from './discoverFilters'

const persona = (id: string) => users.find(user => user.id === id)!
const linh = persona('linh')
const ids = (items: ReturnType<typeof discover>) => items.map(item => item.dish.id)

describe('Discover profile settings', () => {
  it.each(users)('uses the saved needs of $name as session defaults', user => {
    const needs = profileNeeds(user)
    const active = dietaryGroups(user, needs).flatMap(group => group.items).filter(item => item.checked)
    expect(active.every(item => item.saved)).toBe(true)
    expect(discover({ ...user, ...needs })).toEqual(discover(user))
  })

  it('lets the user toggle halal ingredient rules and meat certification independently', () => {
    const user = persona('amir')
    const options = dietaryGroups(user, profileNeeds(user)).flatMap(group => group.items)
    expect(options.filter(item => item.checked).map(item => item.label)).toEqual(['Halal', 'Halal-certified meat'])
    expect(options.find(item => item.label === 'No pork')).toMatchObject({ coveredBy: 'Halal' })
    const withoutHalal = options.find(item => item.label === 'Halal')!.next
    expect(withoutHalal.templates).toEqual([])
    expect(withoutHalal.requireHalalMeat).toBe(true)
    const withoutCert = options.find(item => item.label === 'Halal-certified meat')!.next
    expect(withoutCert.templates).toEqual(['halal'])
    expect(withoutCert.requireHalalMeat).toBe(false)
    expect(ids(discover({ ...user, ...withoutHalal }))).not.toContain('congee')
    expect(ids(discover({ ...user, ...withoutHalal, requireHalalMeat: false }))).toContain('congee')
    expect(ids(discover({ ...user, ...withoutCert }))).not.toContain('har-gow')
  })

  it('can remove and restore saved allergies and custom exclusions without editing the profile', () => {
    const user = { ...persona('alex'), customExclusions: ['pork', 'fish_sauce'] }
    const saved = profileNeeds(user)
    const options = dietaryGroups(user, saved).flatMap(group => group.items)
    expect(options.filter(item => item.checked).map(item => item.label))
      .toEqual(['Peanut allergy', 'No pork', 'No fish sauce'])
    expect(options.filter(item => item.label === 'No pork')).toHaveLength(1)
    const changed = options.find(item => item.label === 'Peanut allergy')!.next
    expect(ids(discover({ ...user, ...changed }))).toContain('sesame-balls')
    const restored = dietaryGroups(user, changed).flatMap(group => group.items)
      .find(item => item.label === 'Peanut allergy')!.next
    expect(restored).toEqual(saved)
    expect(ids(discover(user))).not.toContain('sesame-balls')
    const withPork = options.find(item => item.label === 'No pork')!.next
    expect(ids(discover({ ...user, ...withPork }))).toContain('har-gow')
    expect(ids(discover(user))).not.toContain('har-gow')
  })

  it('applies added ingredient exclusions to listed, possible and compound ingredients', () => {
    let needs = profileNeeds(linh)
    for (const label of ['No seafood', 'No pork']) {
      needs = dietaryGroups(linh, needs).flatMap(group => group.items).find(item => item.label === label)!.next
    }
    const allowed = ids(discover({ ...linh, ...needs }))
    expect(allowed).toContain('pudding')
    for (const id of ['rolls', 'gai-lan', 'fish', 'fried-rice', 'pork-buns', 'congee', 'edamame-chicken']) {
      expect(allowed).not.toContain(id)
    }
    expect(linh.customExclusions).toEqual([])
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

  it('covers the current menu with meals and snacks without inventing drinks', () => {
    const category = (name: string) => ids(filterDishes(all, { ...emptyFilters, Category: [name] }))
    const meals = category('Meals')
    const snacks = category('Snacks')
    expect(meals).toContain('chow-fun')
    expect(snacks).toContain('har-gow')
    expect(category('Drinks')).toEqual([])
    expect([...meals, ...snacks].sort()).toEqual(ids(all).sort())
  })

  it('matches any selection within each group and every group across filters', () => {
    const filters = { ...emptyFilters, Category: ['Meals', 'Snacks'], Flavour: ['Sweet', 'Chilli'] }
    expect(ids(filterDishes(all, filters)).sort()).toEqual(['douhua', 'edamame-chicken', 'fish'])
    const steamed = toggleFilter(filters, 'Cooking Method', 'Steamed')
    expect(ids(filterDishes(all, steamed))).toEqual(['fish'])
    expect(filterDishes(all, toggleFilter(steamed, 'Category', 'Meals'))).toEqual([])
    expect(toggleFilter(steamed, 'Cooking Method', 'Steamed')).toEqual(filters)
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
    const filters = { ...emptyFilters, Flavour: ['Chilli'] }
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
    const filtered = filterDishes(eligible, { ...emptyFilters, Category: ['Snacks'] })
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
