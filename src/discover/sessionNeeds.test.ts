import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../data/mock'
import { checkEligibility } from '../eligibility/check'
import { users } from '../lib/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { demoProfile } from '../profile/persona'
import { discoverInput } from './adapter'
import { applyExtras } from './discoverFilters'
import { sessionNeeds } from './sessionNeeds'

const demo = (id: string) => demoProfile(users.find(user => user.id === id)!)
const check = (profile: ReturnType<typeof demo>) => checkEligibility(profile, { data: mockCatalog, asOf: '2026-12-17' })
const dishes = (profile: ReturnType<typeof demo>) => discoverInput(check(profile), mockCatalog).candidates
const ingredients = new Map(mockCatalog.ingredients.map(i => [i.id, i]))

describe('Discover dietary session', () => {
  it.each(users)('starts with the saved checks for $name and reuses the profile on restore', user => {
    const profile = demoProfile(user)
    const original = structuredClone(profile)
    const { needs, effective } = sessionNeeds(profile, [], false)
    expect(effective).toBe(profile)
    expect(needs.every(need => need.checked)).toBe(true)
    const paused = sessionNeeds(profile, needs.map(n => n.id), true)
    expect(paused.needs.every(need => !need.checked)).toBe(true)
    expect(check(paused.effective).criteria.mode).toBe('unrestricted')
    expect(sessionNeeds(profile, [], true).effective).toBe(profile)
    expect(profile).toEqual(original)
  })

  it.each([['maya', 'chicken'], ['alex', 'congee']])('rechecks the full menu only for %s', (id, dishId) => {
    const profile = demo(id)
    const { needs } = sessionNeeds(profile, [], false)
    expect(needs).toHaveLength(1)
    const paused = sessionNeeds(profile, [needs[0].id], false)
    expect(dishes(paused.effective).map(row => row.dishId)).toContain(dishId)
    expect(dishes(profile).map(row => row.dishId)).not.toContain(dishId)
  })

  it('can pause certification without dropping other requirements or changing saved decisions', () => {
    const profile = demo('amir')
    const { needs } = sessionNeeds(profile, [], false)
    const cert = needs.find(n => n.label === 'Halal-certified')!
    const { effective } = sessionNeeds(profile, [cert.id], true)
    const criteria = check(effective).criteria
    expect(criteria.requiredCertifications).toEqual([])
    expect(criteria.excludedIngredients).toEqual(expect.arrayContaining(['alcohol', 'pork']))
    expect(criteria.excludedIngredientGroups).toContain('pork_origin')
    expect(check(profile).criteria.requiredCertifications).toEqual(['halal'])
  })

  it('keeps active exclusions when restoring a paused allergy', () => {
    const profile = demo('alex')
    const { needs } = sessionNeeds(profile, [], false)
    for (const paused of [[needs[0].id], []]) {
      const { effective } = sessionNeeds(profile, paused, false)
      const rows = applyExtras(dishes(effective), ['seafood', 'pork', 'beef'], ingredients)
      expect(rows.length).toBeGreaterThan(0)
      expect(rows.some(row => ['rolls', 'har-gow', 'congee', 'fish'].includes(row.dishId))).toBe(false)
    }
  })

  it('keeps related details with their parent and preserves independent and custom requirements', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({
      avoid: ['不吃猪肉', '不吃海鲜或部分水产'], porkDetails: ['全部猪来源成分'], seaDetails: ['鱼类'],
      allergy: ['花生'], allergyUncertain: true, other: 'beef', veg: '自定义', vegAvoid: ['奶制品'],
      vegExtra: ['避开葱蒜等五辛'], taste: ['熟悉的菜'], familiar: ['Gyoza'],
    }))
    const { needs } = sessionNeeds(profile, [], false)
    const keep = ['Allergy · Peanuts', 'beef']
    const paused = needs.filter(n => !keep.includes(n.label)).map(n => n.id)
    const { effective } = sessionNeeds(profile, paused, true)
    expect(effective.restaurantMatching).toMatchObject({
      restrictions: [], porkDetails: [], seaDetails: [], vegetarian: '', vegAvoid: [], vegExtra: [],
      allergens: [{ name: '花生', status: 'confirmed' }], allergensUnknown: false, customRestrictions: ['beef'],
    })
    expect(effective.crossCulturalRecommendation).toBe(profile.crossCulturalRecommendation)
  })
})
