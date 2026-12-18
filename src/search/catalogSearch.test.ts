import { describe, expect, it } from 'vitest'
import { buildProfile, fallbackInfo, normalizeAnswers, parseProfile } from '../profile/document.js'
import { fromGuide, toGuide } from '../profile/guide'
import { filtersFromProfile } from '../UnifiedFilterBar'
import { catalogSearchParams } from './catalogSearch'
import { parseSearchIntent } from './mockIntentParser'
import { intentFilters } from './searchIntent'

describe('Guangzhou search and saved answers', () => {
  it('maps the bilingual prompts to the API vocabulary and removes the interpreted sentence', async () => {
    const filters = intentFilters((await parseSearchIntent('我想吃清淡的广东菜，不吃猪肉。'))!, true)
    const params = catalogSearchParams(buildProfile(fallbackInfo, normalizeAnswers({})), '我想吃清淡的广东菜，不吃猪肉。', filters)
    for (const query of [params.dishes, params.venues]) {
      expect(query).toMatchObject({ search: '', cuisines: ['cantonese_cuisine'], extras: ['pork'], intensity: 'light' })
    }
  })

  it('adds a temporary allergen to both queries without replacing the saved allergy', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['牛奶'] }))
    const query = '想吃甜的，不要辣，我对花生过敏'
    const filters = intentFilters((await parseSearchIntent(query))!, true)
    const params = catalogSearchParams(profile, query, filters)
    for (const selection of [params.dishes, params.venues]) {
      expect(selection).toMatchObject({ overrideAllergens: ['牛奶', '花生'], flavorPreferences: ['sweet'], spiciness: 'not_spicy' })
    }
    expect(profile.answers.allergy).toEqual(['牛奶'])
  })

  it('applies the same temporary needs and request-specific exclusions to dishes and venues', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['牛奶'], avoid: ['不吃牛肉'] }))
    const dietary = { ...filtersFromProfile(profile), veg: '纯素', extras: ['pork'], pausedNeeds: ['diet:不吃牛肉'] }
    const filters = intentFilters({ intent: 'dishes', extras: ['pork', 'beef'], additionalAllergens: ['花生'] }, true)
    const params = catalogSearchParams(profile, '', filters, dietary)
    for (const query of [params.dishes, params.venues]) {
      expect(query).toMatchObject({ extras: ['pork', 'beef'], overrideVeg: '纯素', pausedNeeds: dietary.pausedNeeds,
        overrideAllergens: ['牛奶', '花生'] })
    }
    expect(dietary.allergens).toEqual(['牛奶'])
    expect(dietary.extras).toEqual(['pork'])
    expect(profile.answers.veg).toBe('')
  })

  it('round-trips old and new preferences without inferring religion from certification', () => {
    const original = buildProfile(fallbackInfo, normalizeAnswers({
      completed: ['diet', 'taste'], avoid: ['餐厅须有清真认证', '不吃猪肉'], porkDetails: ['猪油'],
      taste: ['熟悉的菜'], familiar: ['日式煎饺 · Gyoza'], tasteIntensity: 'bold', tasteFlavors: ['umami'],
    }))
    const restored = fromGuide(toGuide(parseProfile(JSON.parse(JSON.stringify(original)))))!
    expect(restored.answers).toEqual(original.answers)
    expect(filtersFromProfile(restored)).toMatchObject({ religionTabooIds: [], intensity: 'bold', flavorPreferences: ['umami'] })
  })
})
