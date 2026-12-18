import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Results } from '../../Results'
import { filtersFromProfile } from '../../UnifiedFilterBar'
import { EligibilityProvider } from '../../eligibility/EligibilityProvider'
import { users } from '../../lib/guide'
import { demoProfile } from '../../profile/persona'
import { useRestaurantVisit, type TasteList } from '../../restaurant/navigation'
import { TasteOfHomeRoute } from '../TasteOfHomeRoute'

function renderList(view: 'taste-of-home' | 'discover', id: string, zh = false, offline = false) {
  const user = users.find(u => u.id === id)!
  const profile = demoProfile(user)
  function Page() {
    const visit = useRestaurantVisit()
    return view === 'taste-of-home' ? <TasteOfHomeRoute user={user} zh={zh} taste={visit.taste} />
      : <Results user={user} zh={zh} live={offline ? undefined : {
        catalog: { cuisines: [] }, profile, filters: filtersFromProfile(profile), setFilters() {},
      }} />
  }
  return renderToStaticMarkup(<MemoryRouter initialEntries={[{ pathname: '/' + view, state: { tasteUser: id } }]}>
    <EligibilityProvider profile={profile} userId={id}><Page /></EligibilityProvider>
  </MemoryRouter>)
}

describe('Home and Taste of Home navigation', () => {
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
