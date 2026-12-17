import { describe, expect, it } from 'vitest'
import ingredients from '../../data/ingredients.json'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { fromGuide, type Answers } from '../../profile/guide'
import { options } from '../../profile/options'
import { normalizeProfile } from '../normalizeProfile'
import type { MatchingProfile } from '../types'

const make = (answers: Partial<Answers> = {}): MatchingProfile =>
  buildProfile(fallbackInfo, normalizeAnswers(answers))

describe('DiningProfile 2.0.0 → rules', () => {
  it('01 distinguishes skipped requirements from answered ones, even with a taste preference', () => {
    expect(normalizeProfile(make()).mode).toBe('browse')
    const taste = normalizeProfile(make({ completed: ['taste'], taste: ['尝鲜', '直接选口感/味道'], flavor: ['清淡'] }))
    expect(taste).toMatchObject({ mode: 'browse', preferences: { explore: true, flavors: ['清淡'] } })
    expect(taste.sources).toEqual({})
  })

  it('02 recognizes explicitly completed empty selections and a non-vegetarian answer', () => {
    const p = make({ completed: ['diet', 'allergy', 'veg'], veg: '非素食' })
    expect(normalizeProfile(p)).toMatchObject({ mode: 'unrestricted', sources: {}, uncertainAllergens: false })
    expect(normalizeProfile(make({ completed: ['diet'] })).mode).toBe('unrestricted')
  })

  it('11 uses only the requested cuisines regardless of country or faith', () => {
    const p: MatchingProfile = fromGuide({
      version: 1, initialized: true, settings: { faith: ['犹太教'], done: { diet: 'answered' } },
    })!
    p.basicInfo.country = 'IL'
    expect(normalizeProfile(p)).toMatchObject({ requiredCuisines: [], requiredCertifications: [] })
    p.restaurantMatching.requiredCuisines = [' Indian ', 'indian', 'Cantonese']
    expect(normalizeProfile(p)).toMatchObject({
      requiredCuisines: ['indian', 'cantonese'], requiredCertifications: [], mode: 'restricted',
    })
  })

  it('26 keeps unresolved text alongside known restrictions without guessing from substrings', () => {
    const p = make({ other: '不要料酒，不能使用猪油；只有周五不吃牛肉', allergy: ['未知果实'] })
    expect(normalizeProfile(p, ingredients)).toMatchObject({
      unresolvedRestrictions: ['未知果实', '只有周五不吃牛肉'],
      excludedIngredients: ['cooking_wine', 'lard'], customRestrictions: [p.answers.other],
      mode: 'restricted',
    })
  })

  it('34 normalizes the same saved answers identically in either UI language', () => {
    const p = make({ avoid: ['餐厅须有清真认证', '肉类与乳制品分开'], allergy: ['牛奶'], veg: '蛋素' })
    const before = JSON.stringify(p)
    const en = normalizeProfile(p)
    const zh = normalizeProfile({ ...p, basicInfo: { ...p.basicInfo, language: 'zh-CN' } })
    expect(en).toEqual(zh)
    expect(en).toMatchObject({
      requiredCertifications: ['halal'], requiredChecks: ['meat_dairy_separation'],
      allergens: ['milk', 'dairy'], sources: { dairy: ['vegetarian', 'allergy'] },
    })
    expect(en.excludedIngredientGroups).not.toContain('dairy')
    expect(JSON.stringify(p)).toBe(before)
  })

  it('prioritizes the allergy check and preserves all origins of a single rule', () => {
    const p = make({ avoid: ['不吃蛋'], veg: '奶素', allergy: ['鸡蛋', 'EGGS'], other: 'no egg' })
    const c = normalizeProfile(p)
    expect(c.allergens).toEqual(['egg'])
    expect(c.excludedIngredients).not.toContain('egg')
    expect(c.sources.egg).toEqual(['diet', 'vegetarian', 'allergy', 'custom'])
  })

  it('handles explicit allergy phrases in free text and preserves concurrent uncertainty', () => {
    const p = make({ other: '对芒果过敏、allergic to tree nuts', allergyUncertain: true })
    expect(normalizeProfile(p, ingredients)).toMatchObject({
      allergens: ['mango', 'tree_nut'], uncertainAllergens: true, unresolvedRestrictions: [],
    })
    expect(normalizeProfile(make({ allergyUncertain: true })).mode).toBe('restricted')
  })

  it('does not invent a seafood scope or discard conflicts between pork choices', () => {
    const p = make({ avoid: ['不吃海鲜或部分水产', '不吃猪肉'], porkDetails: ['只避开猪肉本身', '猪油'] })
    expect(normalizeProfile(p)).toMatchObject({
      excludedIngredients: ['pork', 'lard'], excludedIngredientGroups: [],
      unresolvedRestrictions: ['不吃海鲜或部分水产', '只避开猪肉本身、猪油'],
    })
    const unsure = make({ avoid: ['不吃猪肉'], porkDetails: ['范围不确定，需再确认'] })
    expect(normalizeProfile(unsure).unresolvedRestrictions).toEqual(['范围不确定，需再确认'])
  })

  it('merges extra venue and ingredient requirements with an explicit custom diet', () => {
    const p = make({
      veg: '自定义', vegAvoid: ['虾蟹、贝类等', '奶制品', '鱼露、蚝油等'],
      vegExtra: ['必须是纯素餐厅', '必须是全素食餐厅', '避开葱蒜等五辛'],
    })
    expect(normalizeProfile(p)).toMatchObject({
      requiredVenueType: 'vegan', excludedIngredientGroups: ['shellfish', 'dairy', 'seafood_sauce', 'allium'],
      excludedIngredients: [], unresolvedRestrictions: [],
    })
  })

  it('understands the current Settings vocabulary, including the ten built-in allergens', () => {
    const p = make({
      avoid: Object.keys(options.avoid), seaDetails: Object.keys(options.seaDetails),
      porkDetails: ['猪油', '猪骨汤', '猪源明胶', '全部猪来源成分'],
      veg: '自定义', vegAvoid: Object.keys(options.vegAvoid), vegExtra: Object.keys(options.vegExtra),
      allergy: Object.keys(options.allergy),
    })
    const c = normalizeProfile(p)
    expect(c.unresolvedRestrictions).toEqual([])
    expect(c.requiredCertifications).toEqual(['halal', 'kosher'])
    expect(c.allergens).toEqual([
      'peanut', 'tree_nut', 'milk', 'dairy', 'egg', 'fish', 'crustacean', 'mollusc', 'soy', 'wheat', 'gluten', 'sesame',
    ])
    expect(c.excludedIngredients).toEqual(expect.arrayContaining([
      'pork', 'lard', 'pork_bone_broth', 'pork_gelatin', 'beef', 'alcohol', 'cooking_wine',
    ]))
    expect(c.excludedIngredientGroups).toEqual(expect.arrayContaining([
      'pork_origin', 'root_vegetable', 'allium', 'meat', 'poultry', 'animal_stock', 'animal_fat', 'seafood_sauce',
    ]))
  })

  it('does not translate a certification into unselected ingredient rules', () => {
    const p = make({ avoid: ['餐厅须有清真认证'] })
    expect(normalizeProfile(p)).toMatchObject({
      requiredCertifications: ['halal'], excludedIngredients: [], excludedIngredientGroups: [],
    })
  })
})
