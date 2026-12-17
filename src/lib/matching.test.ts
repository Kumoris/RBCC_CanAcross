import { describe, expect, it } from 'vitest'
import { discover } from '../discover/guide'
import { users } from './guide'
import { mockCatalog } from '../data/mock'
import { demoProfile } from '../profile/persona'
import { checkEligibility } from '../eligibility/check'
import { tasteOfHome } from '../taste-of-home/restaurantResults'
import dishData from '../data/dishes.json'
import restaurants from '../data/restaurants.json'
import { matchDish, sourceRank, type DietTemplateId, type Dish, type User } from './matching'

const dishes = dishData as Dish[]
const persona = (id: string) => users.find(user => user.id === id)!
const dishById = (id: string) => dishes.find(item => item.id === id)!
const amir = persona('amir')
const maya = persona('maya')
const linh = persona('linh')
const alex = persona('alex')
const braised = dishById('edamame-chicken')
const match = (dish: Dish, user: User) =>
  matchDish(dish, user, restaurants.find(place => place.id === dish.restaurantId)!)

describe('ingredient matching', () => {
  it('explains the pork in lard even with other conflicts present', () => {
    const result = match(braised, amir)
    expect(result.status).toBe('conflict')
    expect(result.reasons).toContainEqual({
      ingredientId: 'lard', tag: 'pork', source: 'merchant_confirmed', rule: 'Contains lard (pork)',
    })
  })

  it('finds the oyster sauce exclusively inside the edamame chicken sauce', () => {
    expect(braised.ingredients.some(i => i.ingredientId === 'oyster_sauce')).toBe(false)
    const result = match(braised, maya)
    expect(result.status).toBe('conflict')
    expect(result.reasons).toContainEqual(expect.objectContaining({
      ingredientId: 'oyster_sauce', tag: 'oyster_sauce', source: 'merchant_confirmed',
    }))
  })

  it('preserves confidence while flagging possible pork fat in har gow', () => {
    expect(match(dishById('har-gow'), amir)).toMatchObject({
      status: 'may_contain_conflict', confidence: 'merchant_confirmed',
      reasons: expect.arrayContaining([expect.objectContaining({ tag: 'pork', source: 'may_contain' })]),
    })
  })

  it('flags peanut traces, peanut oil and listed peanuts for Alex', () => {
    expect(match(dishById('sesame-balls'), alex).status).toBe('may_contain_conflict')
    expect(match(dishById('chicken'), alex).status).toBe('conflict')
    expect(match(dishById('congee'), alex).status).toBe('conflict')
  })

  it('does not treat texture preferences as exclusions', () => {
    expect(match(braised, linh)).toEqual({
      status: 'no_conflict_found', confidence: 'merchant_confirmed', reasons: [],
    })
    expect(discover(linh)[0].comparison).toContain('bánh cuốn')
  })

  it('requires certification for chicken but excludes seafood from the meat rule', () => {
    const chicken = dishById('chicken')
    expect(match(chicken, amir).status).toBe('no_conflict_found')
    expect(matchDish(chicken, amir, restaurants.find(r => !r.halalCertified)!)).toMatchObject({
      status: 'conflict', reasons: [{ rule: 'meat not from a halal-certified source' }],
    })
    expect(match(dishById('rolls'), amir).status).toBe('no_conflict_found')
  })

  it('checks possible compounds, prioritizes listed conflicts and uses the weakest source', () => {
    const dish = { ...dishById('gai-lan'), mayContain: [{ ingredientId: 'xo_sauce', reason: 'variation' }] }
    const user = { ...linh, customExclusions: ['garlic'], allergens: ['shrimp'] }
    const result = match(dish, user)
    expect(result.status).toBe('conflict')
    expect(result.confidence).toBe('brand_disclosed')
    expect(result.reasons).toContainEqual(expect.objectContaining({ tag: 'shrimp', source: 'may_contain' }))
    expect(match(dish, { ...user, customExclusions: [] }).status).toBe('may_contain_conflict')
  })

  it.each<[DietTemplateId, string, string]>([
    ['jain', 'douhua', 'ginger'], ['vegan', 'pudding', 'dairy'],
    ['hindu_vegetarian', 'tarts', 'egg'], ['halal', 'chow-fun', 'alcohol'],
  ])('checks %s exclusions in %s', (template, id, tag) => {
    expect(match(dishById(id), { ...linh, templates: [template] }).reasons)
      .toContainEqual(expect.objectContaining({ tag }))
  })
})

describe('home recommendations', () => {
  it.each(users)('shows only eligible dishes for $name in confidence and classic order', user => {
    const items = discover(user)
    expect(items.length).toBeGreaterThan(0)
    expect(items.map(item => item.dish.id).sort()).toEqual(
      dishes.filter(d => d.ingredients.length && match(d, user).status === 'no_conflict_found').map(d => d.id).sort()
    )
    expect(items.every(item => match(item.dish, user).status === 'no_conflict_found')).toBe(true)
    const order = items.map(item => (item.confidence ? sourceRank[item.confidence] : 3) * 2 + Number(!item.dish.isGuangzhouClassic))
    expect(order).toEqual([...order].sort())
  })

  it('keeps independent single-dish results for all four personas', () => {
    expect(new Set(users.map(u => discover(u).map(i => i.dish.id).join()))).toHaveLength(4)
    expect(discover(alex).map(i => i.dish.id)).not.toContain('chicken')
  })

  it('narrows home results by country, removing non-certified venues for Amir', () => {
    const snapshots = users.map(u => checkEligibility(demoProfile(u), { data: mockCatalog }))
    const homes = snapshots.map((s, i) => tasteOfHome(s, users[i].homeCountry).map(i => i.restaurantId))
    expect(homes).toEqual([['palm'], ['willow'], ['lotus', 'lantern'], ['diner']])
    expect(tasteOfHome(checkEligibility(demoProfile(linh), { data: mockCatalog }), 'FR')).toEqual([])
  })
})
