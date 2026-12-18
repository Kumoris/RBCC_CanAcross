import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Results } from '../../Results'
import { filtersFromProfile } from '../../UnifiedFilterBar'
import { EligibilityProvider } from '../../eligibility/EligibilityProvider'
import { users } from '../../lib/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import type { Profile } from '../../profile/guide'
import { demoProfile, myPersona } from '../../profile/persona'
import { useRestaurantVisit, type TasteList } from '../../restaurant/navigation'
import { TasteOfHomeRoute } from '../TasteOfHomeRoute'

function renderList(view: 'taste-of-home' | 'discover', account: string | Profile, zh = false, offline = false) {
  const user = typeof account === 'string' ? users.find(u => u.id === account)! : myPersona(account)
  const profile = typeof account === 'string' ? demoProfile(user) : account
  function Page() {
    const visit = useRestaurantVisit()
    return view === 'taste-of-home' ? <TasteOfHomeRoute user={user} zh={zh} taste={visit.taste} />
      : <Results user={user} zh={zh} live={offline ? undefined : {
        catalog: { cuisines: [] }, profile, filters: filtersFromProfile(profile), setFilters() {},
      }} />
  }
  return renderToStaticMarkup(<MemoryRouter initialEntries={[{ pathname: '/' + view, state: { tasteUser: user.id } }]}>
    <EligibilityProvider profile={profile} userId={user.id}><Page /></EligibilityProvider>
  </MemoryRouter>)
}

describe('Home and Taste of Home navigation', () => {
  it.each([
    [false, {}, 'Add your dietary preferences', 'Set preferences'],
    [true, { completed: ['taste'], tasteFlavors: ['sweet'] }, '尚未设置饮食要求', '去设置'],
  ] as const)('offers one Settings link while keeping restaurants browsable (zh=%s)', (zh, answers, message, action) => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers(answers))
    const html = renderList('taste-of-home', profile, zh)
    expect(html).toContain(message)
    expect(html).toContain(action)
    expect(html.match(/href="\/settings"/g)).toHaveLength(1)
    expect(html).toContain('data-status="BROWSE"')
    expect(html).not.toMatch(/Browsing without dietary checks|仅浏览，尚未核对饮食要求|status-picker/)
    expect(renderList('discover', profile, zh, true)).not.toContain(message)
  })

  it.each([
    { completed: ['diet'] },
    { completed: ['allergy'], allergy: ['花生'] },
    { completed: ['veg'], veg: '纯素' },
  ])('skips the setup prompt for saved answers including explicit no restrictions (%o)', answers => {
    const html = renderList('taste-of-home', buildProfile(fallbackInfo, normalizeAnswers(answers)))
    expect(html).not.toContain('taste-setup')
    expect(html).toContain('status-picker')
    expect(html).not.toContain('data-status="BROWSE"')
  })

  it('shows dishes and venues under one filter bar, with Taste of Home in the right tab', () => {
    const home = renderList('discover', 'amir')
    expect(home).toMatch(/aria-pressed="true".*Discover Guangzhou.*aria-pressed="false".*Taste of Home/)
    expect(home.match(/class="fit-bar"/g)).toHaveLength(1)
    expect(home).toMatch(/Nearby Dishes.*fit-results.*Nearby Venues.*Sort restaurants/)
    expect(home).not.toContain('hometown-feed')
  })

  it('keeps both tabs available offline without presenting mock restaurants as nearby venues', () => {
    const home = renderList('discover', 'amir', true, true)
    expect(home).toMatch(/探索广州.*家乡味道/)
    expect(home).toContain('无法显示附近餐厅')
    expect(home).not.toContain('nearby-feed')
    expect(home).toContain('data-dish=')
  })

  it.each([
    ['amir', false, 'Taste of Home', 'palm', 'jade'],
    ['maya', true, '家乡味道', 'willow', 'oak'],
  ] as const)('restores home-country matches and dietary checks for %s', (id, zh, title, match, conflict) => {
    const html = renderList('taste-of-home', id, zh)
    expect(html).toMatch(/aria-pressed="false".*aria-pressed="true"/)
    expect(html).toContain(title + '</button>')
    expect(html).toContain('href="/restaurants/' + match + '"')
    expect(html).not.toContain('data-venue="' + conflict + '"')
    expect(html).toContain('Mock')
    expect(html).not.toContain('class="fit-bar"')
    expect(html).not.toContain('GZ_')
  })

  it.each(['GZ_001', 'palm'])('isolates the saved cuisine filter after reloading %s', restaurantId => {
    function Snapshot() {
      const { taste, nearbyEntry } = useRestaurantVisit()
      return <span>{taste.cuisines.join()}|{nearbyEntry?.cuisines.join()}</span>
    }
    const tasteList: TasteList = {
      restaurantId, key: 'list', userId: 'mine', scroll: 150, review: false, cuisines: ['malaysian'],
    }
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[{
      pathname: '/restaurants/' + restaurantId, state: { tasteList },
    }]}><Snapshot /></MemoryRouter>)
    expect(html).toBe(restaurantId === 'palm' ? '<span>malaysian|</span>' : '<span>|malaysian</span>')
  })
})
