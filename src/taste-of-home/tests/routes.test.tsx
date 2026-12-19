import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Results } from '../../Results'
import { filtersFromProfile } from '../../UnifiedFilterBar'
import { EligibilityProvider } from '../../eligibility/EligibilityProvider'
import { checkEligibility } from '../../eligibility/check'
import { users } from '../../lib/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import type { Profile } from '../../profile/guide'
import { demoProfile, myPersona } from '../../profile/persona'
import { useRestaurantVisit, type TasteList } from '../../restaurant/navigation'
import { TasteOfHomeRoute } from '../TasteOfHomeRoute'
import { TasteOfHomePage } from '../TasteOfHomePage'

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
  it('opens the correct alternative page on return, counting branches separately from cards', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const base = checkEligibility(profile)
    const sample = base.matchedRestaurants[0]
    const matchedRestaurants = Array.from({ length: 51 }, (_, index) => {
      const id = 'GZ_' + index
      const nameZh = index < 49 ? '小馆' + index : index === 49 ? '河畔（天河店）' : '河畔（番禺店）'
      return { ...sample, restaurantId: id, restaurant: { ...sample.restaurant, id, nameZh, mock: false } }
    })
    const render = async (restoreId?: string, strict = false) => {
      const stream = await renderToReadableStream(
        <MemoryRouter initialEntries={['/taste-of-home']}>
          <TasteOfHomePage user={myPersona(profile)} result={{ ...base, matchedRestaurants, pendingRestaurants: [],
            dining: { preferred: ['kosher'], required: strict ? ['kosher'] : [] } }}
            zh cuisines={[]} mock={false} restoreId={restoreId} setReview={() => {}} />
        </MemoryRouter>)
      await stream.allReady
      return new Response(stream).text()
    }
    const collapsed = await render()
    expect(collapsed).toContain('51 家')
    expect(collapsed).not.toContain('data-venue=')
    expect((await render('GZ_3')).match(/data-venue=/g)).toHaveLength(24)
    expect((await render('GZ_26')).match(/data-venue=/g)).toHaveLength(48)
    const last = await render('GZ_50')
    expect(last).toContain('aria-expanded="true"')
    expect(last).toContain('data-venue="GZ_50"')
    expect(last.match(/data-venue=/g)).toHaveLength(50)
    expect(last).not.toContain('加载更多餐厅')
    expect(await render('GZ_50', true)).not.toMatch(/taste-alt-list|data-venue=/)
  })

  it('counts filtered cards, keeps review separate and restores a non-leading branch', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const result = checkEligibility(profile)
    const sample = result.matchedRestaurants[0]
    function branch(id: string, nameZh: string, count: number, tag = 'cantonese') {
      return { ...sample, restaurantId: id, matchedDishCount: count, restaurant: {
        ...sample.restaurant, id, nameZh, nameEn: 'River Cafe (' + id + ' Branch)', mock: false, cuisineTags: [tag],
      } }
    }
    const first = branch('GZ_a', '河畔（天河店）', 5)
    const second = branch('GZ_b', '河畔(番禺店)(暂停营业)', 3)
    const pending = { ...branch('GZ_c', '河畔(海珠店)', 0), status: 'NEEDS_CONFIRMATION' as const }
    const other = branch('GZ_d', '河畔小馆(天河店)', 3)
    const render = (zh: boolean, review = false) => renderToStaticMarkup(
      <MemoryRouter initialEntries={['/taste-of-home']}>
        <TasteOfHomePage user={myPersona(profile)} result={result} zh={zh} cuisines={['cantonese']}
          mock={false} review={review} setReview={() => {}} restoreId="GZ_b" />
      </MemoryRouter>)
    result.matchedRestaurants = [first, second, other, branch('GZ_e', '河畔(黄埔店)', 9, 'indian')]
    result.pendingRestaurants = [pending]
    const html = render(false)
    expect(html).toContain('Matches · 2')
    expect(html).toContain('To confirm · 1')
    expect(html).toContain('View 2 branches of River Cafe')
    expect(html).toContain('3–5 matches per branch')
    expect(html).toContain('data-venue="GZ_b"')
    expect(html).toContain('href="/taste-of-home/restaurants/GZ_d"')
    expect(html).not.toMatch(/GZ_c|GZ_e/)
    expect(render(true)).toContain('每店 3–5 道菜符合条件')
    expect(render(true, true)).toContain('href="/taste-of-home/restaurants/GZ_c"')
    result.matchedRestaurants = [...Array.from({ length: 24 }, (_, i) => branch('GZ_' + i, '小馆' + i, 7)), first, second]
    expect(render(true)).toContain('查看河畔的 2 家分店')
    expect(render(true)).not.toContain('加载更多餐厅')
  })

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
