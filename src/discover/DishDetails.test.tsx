import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../data/mock'
import { checkEligibility } from '../eligibility/check'
import type { Dish } from '../matching/types'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import type { Answers } from '../profile/guide'
import { findRestaurant } from '../restaurant/presentation'
import { DishDetails } from './DishDetails'
import { sessionNeeds } from './sessionNeeds'
import type { Extra } from './discoverFilters'

type Options = {
  zh?: boolean
  surprise?: boolean
  overrides?: Partial<Dish>
  paused?: string[]
  extras?: Extra[]
}

function detail(id: string, answers: Partial<Answers> = {}, options: Options = {}) {
  const { zh = false, surprise, overrides, paused = [], extras = [] } = options
  const profile = buildProfile(fallbackInfo, normalizeAnswers(answers))
  const { effective } = sessionNeeds(profile, paused, zh)
  const dish = { ...mockCatalog.dishes.find(d => d.id === id)!, ...overrides }
  const data = { ...mockCatalog, dishes: [dish] }
  const result = checkEligibility(effective, { data })
  const venue = findRestaurant(result, dish.restaurantId)!
  const item = venue.dishes[0]
  const html = renderToStaticMarkup(<MemoryRouter>
    <DishDetails item={item} restaurant={venue.restaurant} criteria={result.criteria} zh={zh}
      ingredients={new Map(data.ingredients.map(i => [i.id, i]))} extras={extras}
      familiar={surprise ? undefined : result.criteria.preferences.familiar.map(f => f.toLowerCase())}
      userId="mine" cuisines={[]} review={false} remember={() => {}} close={() => {}} />
  </MemoryRouter>)
  return { item, html }
}

describe('Discover dish details', () => {
  it('links to the selected venue and shows only dish prices and supplied descriptions', () => {
    const { html } = detail('rolls')
    expect(html).toContain('Shrimp Rice Rolls')
    expect(html).toContain('鲜虾肠粉')
    expect(html).toContain('¥18')
    expect(html).toContain('href="/restaurants/jade"')
    expect(html).not.toMatch(/Ask the Restaurant|Dietary Card|Show to Staff|dc-launch|dish-description/)
    const { html: real } = detail('rolls', {}, { overrides: { mock: false, descriptionEn: 'Menu description.' } })
    expect(real).toContain('Menu description.')
    expect(real).not.toContain('¥')
  })

  it('only uses explicit familiar foods or matching flavours, and hides both in Surprise Me', () => {
    const taste = { taste: ['熟悉的菜', '直接选口感/味道'], familiar: ['Bánh cuốn'], flavor: ['Sesame'] }
    const { html } = detail('rolls', taste)
    expect(html).toContain('Like Vietnamese bánh cuốn')
    expect(html).toContain('Matches your taste preferences')
    expect(detail('rolls', taste, { surprise: true }).html).not.toContain('dish-why')
    expect(detail('rolls', { ...taste, familiar: ['Gyoza'], flavor: ['软滑'] }).html).not.toContain('dish-why')
    expect(detail('douhua', { ...taste, flavor: ['微甜'] }, { zh: true }).html).toContain('符合你的口味偏好')
  })

  it('keeps browsing neutral and omits the section for explicitly unrestricted profiles', () => {
    const { html } = detail('rolls')
    expect(html).toContain('Information unavailable')
    expect(html).not.toContain('No conflict found')
    expect(detail('rolls', { completed: ['diet'] }).html).not.toContain('Your Dietary Check')
  })

  it('retains all allergy warnings and distinguishes the engine’s pending, matched and conflict results', () => {
    const allergy = { allergy: ['花生'] }
    const { item, html } = detail('rolls', allergy)
    expect(html).toContain('data-check="NEEDS_CONFIRMATION"')
    for (const check of item.pendingChecks) expect(html).toContain(check.messageEn)
    expect(html).not.toContain('No conflict found')
    expect(detail('douhua', allergy).html).toContain('No conflict found')
    const conflict = detail('chicken', allergy)
    expect(conflict.html).toContain('Conflict detected')
    expect(conflict.html).toContain(conflict.item.conflicts[0].messageEn)
    expect(conflict.html).toContain('Restaurant Confirmed')
  })

  it('uses the current session including paused needs and temporary exclusions', () => {
    const { html } = detail('rolls', { completed: ['diet'], allergy: ['花生'], avoid: ['不吃猪肉'] },
      { paused: ['allergy:花生'], extras: ['beef'] })
    expect(html).not.toContain('Allergy')
    expect(html).toContain('No pork')
    expect(html).toContain('No beef')
    expect(html).toContain('Session filter')
  })

  it('distinguishes restaurant, brand, AI, possible and unsourced ingredients', () => {
    const { html } = detail('wonton')
    expect(html).toMatch(/Restaurant Confirmed.*shrimp.*AI-inferred · May contain.*fish sauce.*May contain.*pork bone broth/)
    expect(html).toContain('The broth is often made with pork bones.')
    expect(detail('gai-lan').html).toMatch(/Restaurant Confirmed.*garlic.*Brand Disclosed.*oyster sauce/)
    const sago = detail('saffron-sago').html
    expect(sago).toContain('Unverified information')
    expect(sago).toContain('coconut milk')
    expect(sago).not.toMatch(/Restaurant Confirmed|AI-inferred|coconut_milk/)
    expect(detail('har-gow').html).not.toContain('AI-inferred')
  })

  it('keeps compound recipes, declared allergens and explicit preparation risks visible', () => {
    expect(detail('tide-fish').html).toMatch(/house XO.*xo sauce.*dried shrimp, shrimp paste/)
    expect(detail('tide-rice').html).toContain('Risk reported')
    const { html } = detail('marigold-pudding', {}, { zh: true })
    expect(html).toContain('标注过敏原')
    expect(html).toContain('配料明细')
    expect(html).toContain('查看餐厅')
    expect(html.match(/>杏仁<\/li>/g)).toHaveLength(1)
  })

  it('never reassures on missing ingredient records or an empty recipe', () => {
    const needs = { avoid: ['不吃猪肉'] }
    const { html } = detail('rolls', needs, { overrides: { ingredients: [] } })
    expect(html).toContain('Ingredient information is not yet available for this dish.')
    expect(html).toContain('Needs confirmation')
    expect(html).not.toMatch(/No conflict found|Restaurant Confirmed/)
    const missing = detail('rolls', needs, { overrides: {
      ingredients: [{ ingredientId: 'unknown_sauce', source: 'merchant_confirmed' }],
    } })
    expect(missing.html).not.toMatch(/No conflict found|Restaurant Confirmed|unknown_sauce/)
  })
})
