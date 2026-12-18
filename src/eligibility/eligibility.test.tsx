import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Results } from '../Results'
import { mockCatalog } from '../data/mock'
import { discoverInput, pendingDishes, visibleInput } from '../discover/adapter'
import { applyRanking } from '../discover/ranking'
import * as engine from '../matching/matchingEngine'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { myPersona } from '../profile/persona'
import { RestaurantPage } from '../taste-of-home/RestaurantPage'
import { TasteOfHomeRoute } from '../taste-of-home/TasteOfHomeRoute'
import { tasteOfHome } from '../taste-of-home/restaurantResults'
import * as checks from './check'
import { EligibilityProvider } from './EligibilityProvider'
import { createEligibilitySelector } from './selector'

const data = mockCatalog
const profile = buildProfile({ ...fallbackInfo, country: 'MY' }, normalizeAnswers({ avoid: ['餐厅须有清真认证'] }))
const request = { profile, userId: 'mine', data, asOf: '2026-12-17' }
function monitor() {
  const entry = vi.spyOn(checks, 'checkEligibility')
  const scan = vi.spyOn(engine, 'matchRestaurants')
  return (times: number) => {
    expect(entry).toHaveBeenCalledTimes(times)
    expect(scan).toHaveBeenCalledTimes(times)
  }
}

afterEach(() => vi.restoreAllMocks())

describe('Shared eligibility session', () => {
  it('shares one scan across the Taste of Home page, mock Discover and the detail route', () => {
    const count = monitor()
    const user = myPersona(profile)
    const props = { user, zh: false }
    const html = renderToStaticMarkup(<MemoryRouter>
      <EligibilityProvider userId="mine" profile={profile}>
        <TasteOfHomeRoute {...props} taste={{ cuisines: ['malaysian'], setCuisines() {} }} />
        <Results {...props} />
        <RestaurantPage profile={profile} userId="mine" zh back={() => {}} switchLanguage={() => {}} />
      </EligibilityProvider>
    </MemoryRouter>)
    count(1)
    expect(html).toContain('2 matching dishes')
    expect(html).toContain('data-dish="saffron-greens"')
    expect(html).toContain('data-dish="chicken"')
  })

  it('does not scan on a non-consumer route', () => {
    const count = monitor()
    renderToStaticMarkup(<EligibilityProvider userId="mine" profile={profile}><span>Settings</span></EligibilityProvider>)
    count(0)
  })

  it('reuses decisions for display, filters, ordering and taste edits, invalidating genuine inputs', () => {
    const count = monitor()
    const select = createEligibilitySelector()
    const base = select(request)
    count(1)
    const translated = buildProfile({ ...profile.basicInfo, language: 'zh-CN', country: 'GB' }, profile.answers)
    expect(select({ ...request, profile: translated })).toBe(base)
    const before = structuredClone(base)
    const visible = visibleInput(discoverInput(base, data), ['indian'])
    const places = tasteOfHome(base, 'MY', false, ['malaysian'])
    expect(places.map(p => p.restaurantId)).toEqual(['palm'])
    expect(places[0].matchedDishCount).toBe(2)
    expect(visible.candidates.map(x => x.restaurantId)).toEqual(['saffron', 'saffron'])
    applyRanking(base, visible, { order: [...visible.candidates].reverse() })
    pendingDishes(base)
    expect(base).toEqual(before)
    expect(select(request)).toBe(base)
    const edited = buildProfile(profile.basicInfo, { ...profile.answers, completed: ['taste'],
      taste: ['直接选口感/味道', '尝鲜'], flavor: ['清淡'] })
    const updated = select({ ...request, profile: edited })
    expect(updated.matchedRestaurants).toBe(base.matchedRestaurants)
    expect(discoverInput(updated, data).preferences).toMatchObject({ flavors: ['清淡'], explore: true })
    expect(base.criteria.preferences.flavors).toEqual([])
    count(1)
    const allergy = buildProfile(edited.basicInfo, { ...edited.answers, allergy: ['花生'] })
    const checked = select({ ...request, profile: allergy })
    expect(tasteOfHome(checked, 'MY')[0].matchedDishCount).toBe(1)
    count(2)
    select({ ...request, profile: allergy, userId: 'someone-else' })
    count(3)
    select({ ...request, profile: allergy, userId: 'someone-else', asOf: '2026-12-18' })
    count(4)
    const next = { ...request, profile: allergy, userId: 'someone-else', asOf: '2026-12-18', dataVersion: 2 }
    select(next)
    count(5)
    select({ ...next, data: { ...data } })
    count(6)
  })

  it('keeps a temporary cuisine out of every mode and out of the saved answers', () => {
    for (const [answers, mode] of [
      [{}, 'browse'], [{ taste: ['尝鲜'], completed: ['taste'] }, 'browse'],
      [{ completed: ['diet'] }, 'unrestricted'], [{ allergy: ['花生'] }, 'restricted'],
    ] as const) {
      const personal = buildProfile(fallbackInfo, normalizeAnswers(answers))
      const original = structuredClone(personal)
      const result = checks.checkEligibility(personal)
      const local = [false, true].flatMap(group => tasteOfHome(result, '', group, ['malaysian', 'indian']))
      expect(local.some(r => r.restaurantId === 'palm')).toBe(true)
      expect(local.some(r => r.restaurantId === 'saffron')).toBe(true)
      expect(result.criteria.mode).toBe(mode)
      expect(result.criteria.requiredCuisines).toEqual([])
      if (mode === 'browse') expect(discoverInput(result, data).candidates).toEqual([])
      expect(personal).toEqual(original)
    }
  })
})
