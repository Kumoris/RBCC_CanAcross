import { describe, expect, it } from 'vitest'
import catalogModule from '../../backend/catalogStore.cjs'
import allergyDoc from '../../backend/examples/allergy.json'
import halalDoc from '../../backend/examples/halal.json'
import vegDoc from '../../backend/examples/vegetarian.json'
import type { VenueDetailResponse, DishesQueryResponse } from '../api/catalogApi'
import { mockCatalog } from '../data/mock'
import { cardText, generateDietaryCard } from '../dietary-card/generateDietaryCard'
import { checkEligibility } from '../eligibility/check'
import { createEligibilitySelector } from '../eligibility/selector'
import { users } from '../lib/guide'
import { normalizeProfile } from '../matching'
import { buildProfile, fallbackInfo, normalizeAnswers, parseProfile } from '../profile/document.js'
import { blank, fromGuide, toGuide, type Answers, type Profile } from '../profile/guide'
import { effectiveProfile } from '../profile/persona'
import { findRestaurant } from '../restaurant/presentation'
import { confirmDraft, parseDraft, standardPair } from './contract.js'
import type { Draft, Requirement, RequirementType } from './types'

function entry(type: RequirementType, canonicalId: string | null, originalText: string, zh?: string, en?: string): Requirement {
  const labels = standardPair(type, canonicalId)
  return { type, canonicalId, originalText, requiresClarification: false,
    textZh: zh ?? labels!.textZh, textEn: en ?? labels!.textEn }
}

function raw(requirements: Requirement[]): Draft {
  return { requirements, schemaVersion: '1.0', detectedLanguage: 'mixed', clarifications: [], unresolvedRequirements: [],
    translation: { zh: requirements.map(row => row.textZh).join(''), en: requirements.map(row => row.textEn).join(' ') } }
}

function saved(note: string, rows: Requirement[], manual: Partial<Answers> = {}) {
  const draft = parseDraft(raw(rows), note, 'dietary_requirements')
  const dietaryInterpretation = confirmDraft(draft, note, 'dietary_requirements')
  return buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'], other: note, dietaryInterpretation, ...manual }))
}

const peanut = entry('allergy', 'peanut', "I'm allergic to peanuts")
const pork = entry('restriction', 'pork', "I don't eat pork")
const salt = entry('preference', null, 'less salt', '请少放盐。', 'Less salt, please.')
const conditional = entry('conditional', null, 'I can eat cooked garlic but not raw garlic.',
  '可以吃熟蒜，但不能吃生蒜。', 'I can eat cooked garlic but not raw garlic.')
const mixed = saved("I'm allergic to peanuts, I don't eat pork, and I'd like less salt.", [peanut, pork, salt])
const fish = saved('I can eat fish, but I cannot eat shrimp or crab.', [
  entry('restriction', 'shrimp', 'cannot eat shrimp'), entry('restriction', 'crab', 'or crab'),
])
const zh = saved('我不吃猪肉、猪油和猪骨汤。', [
  entry('restriction', 'pork', '猪肉'), entry('restriction', 'lard', '猪油'), entry('restriction', 'pork_bone_broth', '猪骨汤'),
])

describe('Review to profile to eligibility', () => {
  it('derives three distinct Chinese restrictions without running the original text again', () => {
    expect(normalizeProfile(zh)).toMatchObject({
      excludedIngredients: ['pork', 'lard', 'pork_bone_broth'], unresolvedRestrictions: [], customRestrictions: [],
    })
  })

  it('uses parent relationships, excludes peanut oil, and separates the service request', () => {
    const result = checkEligibility(mixed)
    expect(result.criteria).toMatchObject({ allergens: ['peanut'], excludedIngredients: ['pork'] })
    const dish = findRestaurant(result, 'palm')!.dishes.find(d => d.dishId === 'chicken')!
    expect(dish.status).toBe('EXCLUDED')
    expect(JSON.stringify(dish.conflicts)).toContain('peanut_oil')
    expect(cardText(generateDietaryCard(mixed))).toContain('请少放盐。\nLess salt, please.')
  })

  it('keeps allowed fish and the distinction between raw and cooked garlic', () => {
    expect(normalizeProfile(fish)).toMatchObject({ excludedIngredients: ['shrimp', 'crab'], excludedIngredientGroups: [] })
    const p = saved(conditional.originalText, [conditional])
    expect(normalizeProfile(p)).toMatchObject({ excludedIngredients: [], unresolvedRestrictions: [conditional.originalText] })
    expect(checkEligibility(p).matchedRestaurants).toHaveLength(0)
    expect(cardText(generateDietaryCard(p))).toContain(conditional.textZh)
  })

  it('checks venue certification in addition to all other manual and confirmed sources', () => {
    const kosher = entry('certification', 'kosher', 'I only eat at kosher-certified restaurants.')
    const test = checkEligibility(saved(kosher.originalText, [kosher]))
    expect(findRestaurant(test, 'palm')!.status).toBe('NEEDS_CONFIRMATION')
    expect(findRestaurant(test, 'saffron')!.status).toBe('MATCHED')
    const halal = entry('certification', 'halal', 'I require a halal-certified restaurant')
    const p = saved(halal.originalText + '. ' + peanut.originalText, [halal, peanut], { avoid: ['不吃牛肉'] })
    expect(normalizeProfile(p)).toMatchObject({ requiredCertifications: ['halal'], allergens: ['peanut'], excludedIngredients: ['beef'] })
    expect(findRestaurant(checkEligibility(p), 'jade')!.status).toBe('EXCLUDED')
  })

  it('keeps vegan-only and vegetarian diet conditions independent', () => {
    const rows = [entry('vegetarian', 'lacto', '奶素'), entry('vegetarian', 'vegan_venue', '纯素餐厅')]
    const c = normalizeProfile(saved('我吃奶素，只考虑纯素餐厅', rows))
    expect(c.requiredVenueType).toBe('vegan')
    expect(c.excludedIngredients).toContain('egg')
  })

  it('keeps unknown hard requirements pending without masking existing conflicts', () => {
    const unknown = entry('restriction', 'fictional_food', 'No star berries', '我不吃星星莓。', 'No star berries.')
    const p = saved(unknown.originalText, [unknown], { allergy: ['花生'] })
    expect(p.answers.dietaryInterpretation!.requirements[0]).toMatchObject({ canonicalId: null, requiresClarification: true })
    const test = checkEligibility(p)
    expect(test.matchedRestaurants).toHaveLength(0)
    expect(findRestaurant(test, 'palm')!.excludedDishIds).toContain('chicken')
    expect(cardText(generateDietaryCard(p))).toContain('我不吃星星莓。')
  })

  it('rejects invented identities, broadened exceptions, dropped allergies, verdicts and malformed translations', () => {
    const invalid = (note: string, row: Requirement) =>
      expect(() => parseDraft(raw([row]), note, 'dietary_requirements')).toThrow()
    for (const row of [entry('vegetarian', 'vegetarian', 'India'), entry('certification', 'kosher', 'India')]) {
      invalid('I am from India.', row)
    }
    invalid(fish.answers.other, entry('restriction', 'fish', 'fish'))
    invalid(conditional.originalText, entry('restriction', 'garlic', 'raw garlic'))
    invalid('I am from India.', entry('restriction', 'beef', 'India'))
    invalid('我可以吃鱼，但不吃虾', entry('restriction', 'fish', '我可以吃鱼，但不吃虾'))
    invalid('我可以喝牛奶，但不能吃奶酪', entry('restriction', 'dairy', '不能吃奶酪'))
    invalid('I am vegan.', entry('vegetarian', 'vegan_venue', 'vegan'))
    invalid('I do not require a halal certificate.', entry('certification', 'halal', 'halal certificate'))
    invalid('I avoid peanuts.', entry('allergy', 'peanut', 'peanuts'))
    invalid('No peanut oil.', entry('restriction', 'peanut', 'peanut oil'))
    invalid(mixed.answers.other, salt)
    invalid(salt.originalText, { ...salt, textZh: '' })
    invalid(salt.originalText, { ...salt, textEn: '<img src=a>' })
    invalid(salt.originalText, { ...salt, textEn: 'MATCHED' })
    expect(() => parseDraft({ ...raw([salt]), confirmed: true }, salt.originalText, 'dietary_requirements')).toThrow()
  })

  it('round trips both sources through the guide and persisted JSON without reinterpreting', () => {
    const customAllergy = '芝麻'
    const allergyInterpretation = confirmDraft(raw([entry('allergy', 'sesame', customAllergy)]), customAllergy, 'allergens')
    const p = buildProfile({ ...fallbackInfo, language: 'zh-CN', name: 'Test' },
      { ...mixed.answers, customAllergy, allergyInterpretation, completed: ['diet', 'allergy'] })
    const restored = parseProfile(JSON.parse(JSON.stringify(p)))
    expect(fromGuide(toGuide(restored))!.answers).toEqual(p.answers)
    expect(normalizeProfile(p).allergens).toEqual(['peanut', 'sesame'])
    const updated = buildProfile(fallbackInfo, { ...p.answers, other: 'Changed' })
    expect(updated.answers.dietaryInterpretation).toBeUndefined()
    expect(normalizeProfile(updated).allergens).toEqual(['sesame'])
    expect(() => parseProfile({ ...p, answers: { ...p.answers, allergyInterpretation: { ...allergyInterpretation, confirmed: false } } })).toThrow()
    expect(parseProfile({ ...p, restaurantMatching: { interpreted: [] } })).toEqual(p)
  })

  it('invalidates eligibility on replacement and deletion, retaining a separate manual allergy', () => {
    const select = createEligibilitySelector()
    const read = (profile: Profile) => select({ profile, userId: 'mine', data: mockCatalog, asOf: '2026-12-17' })
    const a = saved(peanut.originalText, [peanut], { allergy: ['牛奶'] })
    const b = saved('我对芝麻过敏', [entry('allergy', 'sesame', '我对芝麻过敏')], { allergy: ['牛奶'] })
    expect(read(a).criteria.allergens).toContain('peanut')
    expect(read(b).criteria.allergens).toEqual(['milk', 'dairy', 'sesame'])
    expect(read(buildProfile(fallbackInfo, { ...b.answers, other: '' })).criteria.allergens).toEqual(['milk', 'dairy'])
    expect(read(blank()).criteria.mode).toBe('browse')
    const dup = saved('Please avoid peanuts.', [entry('restriction', 'peanut', 'avoid peanuts')], { allergy: ['花生'] })
    expect(read(dup).criteria).toMatchObject({ allergens: ['peanut'], excludedIngredients: [], sources: { peanut: ['allergy', 'interpreted'] } })
    expect(read(buildProfile(fallbackInfo, { ...dup.answers, other: '' })).criteria.allergens).toEqual(['peanut'])
  })

  it('loads the previous examples and isolates all demo users from personal notes', () => {
    for (const example of [allergyDoc, halalDoc, vegDoc]) expect(parseProfile(example).schemaVersion).toBe('2.0.0')
    for (const user of users) expect(effectiveProfile(user, mixed).restaurantMatching.interpreted).toBeUndefined()
  })
})

describe('Guangzhou catalog projection', () => {
  const { CatalogStore, parseCriteria } = catalogModule as {
    CatalogStore: new () => {
      getVenueDetail(id: string, request: { profile: Profile; overrideAllergens?: string[] }): Promise<VenueDetailResponse>
      queryDishes(request: { profile: Profile }): Promise<DishesQueryResponse>
    }
    parseCriteria(profile: Profile): { excludedTags: string[], requiredCertifications: string[], customUnresolved: string[] }
  }
  const store = new CatalogStore()

  it('checks only specific shrimp and crab evidence and never excludes fish as a group', async () => {
    expect(parseCriteria(fish).excludedTags).toEqual(['shrimp', 'crab'])
    const detail = await store.getVenueDetail('GZ_00143', { profile: fish })
    expect(detail.dishes.some(d => d.conflicts.some(r => r.ingredientId === 'shrimp'))).toBe(true)
    expect(detail.dishes.flatMap(d => d.conflicts).some(r => r.ingredientId === 'fish')).toBe(false)
    expect(parseCriteria(zh).excludedTags).toEqual(['pork', 'lard', 'pork_bone_broth'])
  })

  it('applies allergy, oil, contact and unresolved rules under empty session overrides', async () => {
    const check = await store.getVenueDetail('GZ_00143', { profile: mixed, overrideAllergens: [] })
    expect(check.criteria).toMatchObject({ mode: 'restricted', excludedTags: ['pork'], allergens: ['peanuts'] })
    expect(check.dishes.every(d => d.status !== 'MATCHED')).toBe(true)
    expect(check.dishes.some(d => d.pendingChecks.some(r => r.ruleId === 'CROSS_CONTACT_CHECK'))).toBe(true)
    const p = saved(conditional.originalText, [conditional])
    expect(parseCriteria(p).customUnresolved).toEqual([conditional.originalText])
    expect((await store.queryDishes({ profile: p })).counts.matched).toBe(0)
  })

  it('uses the same conservative manual fallback after failure in both catalogs', async () => {
    for (const other of ["I'm allergic to peanuts.", '我对花生过敏。']) {
      const p = buildProfile(fallbackInfo, normalizeAnswers({ other }))
      expect(normalizeProfile(p).allergens).toEqual(['peanut'])
      expect((await store.getVenueDetail('GZ_00143', { profile: p })).criteria.allergens).toEqual(['peanuts'])
      expect(cardText(generateDietaryCard(p))).toContain('我对花生过敏。')
    }
    const identity = buildProfile(fallbackInfo, normalizeAnswers({ other: 'I am from India.' }))
    expect(normalizeProfile(identity)).toMatchObject({ requiredCertifications: [], requiredCuisines: [], excludedIngredients: [] })
    expect(cardText(generateDietaryCard(identity))).not.toContain('India')
  })

  it('retains exact manual fallback and keeps unrecognized custom allergens pending', () => {
    const p = buildProfile(fallbackInfo, normalizeAnswers({ other: 'no pork', customAllergy: 'mystery berry' }))
    expect(parseCriteria(p)).toMatchObject({ excludedTags: ['pork'], customUnresolved: ['mystery berry'] })
  })

  it('keeps identical dish order, status and counts for a soft request alone', async () => {
    const p = saved('Please use less salt', [salt])
    expect(normalizeProfile(p).mode).toBe('unrestricted')
    const before = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const actual = await store.queryDishes({ profile: p })
    const baseline = await store.queryDishes({ profile: before })
    expect(actual.counts.matched).toBeGreaterThan(0)
    expect(actual.counts).toEqual(baseline.counts)
    expect(actual.items).toEqual(baseline.items)
  })
})
