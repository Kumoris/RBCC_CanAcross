import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { EligibilityProvider } from '../eligibility/EligibilityProvider'
import { users } from '../lib/guide'
import { checkEligibility } from '../eligibility/check'
import type { Decision } from '../matching/types'
import { buildProfile } from '../profile/document.js'
import { blank } from '../profile/guide'
import { dietaryRows } from '../profile/Me'
import { demoProfile } from '../profile/persona'
import { dishRef, parseSaved, parseSavedVenues, savedKey } from './records'
import { SavedCheck } from './SavedDishes'
import { SavedProvider, SaveVenueButton } from './useSavedDishes'
import MySaves from './MySaves'

describe('My saves', () => {
  it('keeps distinct branches and the newest route for each restaurant', () => {
    expect(parseSavedVenues('broken')).toEqual([])
    expect(parseSavedVenues(JSON.stringify([
      null, { venueId: ' ', savedAt: 7 }, { venueId: 'missing' },
      { venueId: 'west', savedAt: 2 }, { venueId: 'east', savedAt: 3, name: 'stale' },
      { venueId: 'west', taste: true, savedAt: 5 }, { venueId: 'west', savedAt: 4 },
    ]))).toEqual([{ venueId: 'west', taste: true, savedAt: 5 }, { venueId: 'east', savedAt: 3 }])
  })

  it('defaults to restaurants, opens dish links directly, and isolates both counts by persona', () => {
    const storage = new Map([
      ['canacross.saved.v1.mine', JSON.stringify([{ dishId: 'soup', venueId: 'west', savedAt: 1 }])],
      ['canacross.saved.venues.v1.mine', JSON.stringify([{ venueId: 'west', savedAt: 2 }])],
    ])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null })
    function page(userId: string, path = '/saved') {
      return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>
        <SavedProvider userId={userId}>
          <EligibilityProvider userId={userId} profile={blank()}><MySaves /></EligibilityProvider>
          <SaveVenueButton venueId="west" />
        </SavedProvider>
      </MemoryRouter>)
    }
    try {
      const mine = page('mine')
      expect(mine).toMatch(/aria-pressed="true"[^>]*>.*Restaurants \(1\).*Dishes \(1\)/)
      expect(mine).toContain('aria-label="Remove from saved restaurants"')
      expect(page('mine', '/saved?tab=dishes')).toMatch(/Restaurants \(1\).*aria-pressed="true".*Dishes \(1\)/)
      const other = page('linh')
      expect(other).toContain('No saved restaurants yet')
      expect(other).toContain('Dishes (0)')
      expect(other).toContain('aria-label="Save restaurant"')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('Saved dishes', () => {
  it('uses the same key on a Taste of Home branch and a catalog card, without merging different kitchens', () => {
    const card = dishRef('noodles', 'branch')
    expect(savedKey(card)).toBe(savedKey(dishRef('branch::noodles', 'branch')))
    expect(savedKey(card)).not.toBe(savedKey(dishRef('noodles', 'other')))
    expect(savedKey(card)).not.toBe(savedKey(dishRef('noodles')))
    expect(dishRef('branch::public:soup', 'branch').dishId).toBe('public:soup')
  })

  it('restores only valid identifiers and timestamps, most recent first', () => {
    expect(parseSaved('invalid')).toEqual([])
    expect(parseSaved('{}')).toEqual([])
    expect(parseSaved(JSON.stringify([
      null, { dishId: 'stale' }, { dishId: 'soup', venueId: 2, savedAt: 8 },
      { dishId: 'tea', savedAt: 6, image: 'old' },
      { dishId: 'a::soup', venueId: 'a', savedAt: 2 },
      { dishId: 'soup', venueId: 'a', savedAt: 7 },
      { dishId: 'soup', venueId: 'b', savedAt: 3 },
    ]))).toEqual([
      { dishId: 'soup', venueId: 'a', savedAt: 7 },
      { dishId: 'tea', savedAt: 6 },
      { dishId: 'soup', venueId: 'b', savedAt: 3 },
    ])
  })

  it('keeps familiar dishes separate and shows the active dietary answers', () => {
    const linh = demoProfile(users.find(u => u.id === 'linh')!)
    const changed = buildProfile(linh.basicInfo, { ...linh.answers, allergy: ['大豆'], veg: '纯素', tasteIntensity: 'light' })
    const rows = dietaryRows(changed)
    expect(rows.map(row => row.values)).toEqual([['Vegan'], ['Soy'], ['Light', 'Silky', 'Soft'], ['Bánh cuốn']])
    expect(dietaryRows(linh)[1].values).toEqual([])
    expect(dietaryRows(blank()).every(row => !row.values.length)).toBe(true)
  })

  it('keeps excluded dishes visible and reports the same allergy reason as the matcher', () => {
    const p = blank()
    const profile = buildProfile(p.basicInfo, { ...p.answers, completed: ['allergy'], allergy: ['花生'] })
    const result = checkEligibility(profile)
    const dish = [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]
      .flatMap(venue => venue.dishes).find(row => row.conflicts.some(c => c.ruleType === 'allergen' && c.evidenceSource === 'merchant_confirmed'))
    expect(dish).toBeDefined()
    const html = renderToStaticMarkup(<SavedCheck decision={dish!} incomplete={false} />)
    expect(html).toContain('Dietary conflict')
    expect(html).toMatch(/peanut/i)
    expect(html).not.toContain('No known conflicts')
  })

  it('distinguishes missing information and inferred ingredients from confirmed facts', () => {
    const decision: Decision = { status: 'MATCHED', matchedRules: [], pendingChecks: [], conflicts: [] }
    expect(renderToStaticMarkup(<SavedCheck decision={decision} incomplete />)).toContain('Needs confirmation')
    expect(renderToStaticMarkup(<SavedCheck decision={decision} incomplete={false} />)).toContain('No known conflicts')
    const html = renderToStaticMarkup(<SavedCheck decision={{ ...decision, status: 'EXCLUDED', conflicts: [{
      status: 'EXCLUDED', ruleId: 'ALLERGEN_PEANUT', ruleType: 'allergen', evidenceSource: 'ai_inferred',
      messageEn: 'Contains peanut oil.', messageZh: '',
    }] }} incomplete />)
    expect(html).toContain('May contain peanut oil')
    expect(html).not.toContain('Contains peanut oil')
  })
})
