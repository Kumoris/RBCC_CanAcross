import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import catalog from '../../../backend/catalogStore.cjs'
import type { VenueDetailResponse } from '../../api/catalogApi'
import { blank } from '../../profile/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { catalogSearchNeeds } from '../../search/catalogSearch'
import { menuResults } from '../CatalogVenueMenu'
import { DesktopVenue } from '../DesktopVenue'

const store = new catalog.CatalogStore()
const profile = blank()
let detail: VenueDetailResponse

async function load(active = profile) {
  const result = await store.getVenueDetail('GZ_00075', { profile: active })
  if (!result) throw new Error('Missing catalog venue')
  return result as VenueDetailResponse
}

beforeAll(async () => { detail = await load() })

function render(venue = detail, active = profile, zh = false) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <DesktopVenue detail={venue} profile={active} searchNeeds={catalogSearchNeeds(active)}
        userId="mine" zh={zh} back={() => {}} languageButton={null} locationActions={null}
        certifications={[]} onSelect={() => {}} />
    </MemoryRouter>
  )
}

describe('Desktop catalog venue', () => {
  it('previews six dishes in catalog order and keeps the full count', () => {
    const html = render()
    expect(html).toContain(`Menu (${detail.dishes.length})`)
    expect(html).toContain('Browsing without dietary preferences')
    expect(html).toContain('Kitchen &amp; cross-contact risks')
    expect(html).not.toMatch(/priors|Recorded Menu/i)
    expect(html).toContain('aria-expanded="false" aria-controls="venue-dishes"')
    expect([...html.matchAll(/data-item="([^"]+)"/g)].map(match => match[1]))
      .toEqual(detail.dishes.slice(0, 6).map(d => d.dishId))
    expect(menuResults(detail.dishes, '', 'all', true).visible).toEqual(detail.dishes)
  })

  it.each([0, 1, 3, 6])('shows %i dishes without expansion controls', count => {
    const html = render({ ...detail, dishes: detail.dishes.slice(0, count) })
    expect(html.match(/data-item=/g) ?? []).toHaveLength(count)
    expect(html).not.toContain('venue-expand')
    if (!count) expect(html).toContain('We don’t have any dishes listed')
  })

  it('searches both names across groups and beyond the preview, then restores the group', () => {
    const dishes = detail.dishes
    const last = dishes.at(-1)!
    for (const term of [last.nameZh, ' ' + last.nameEn.toUpperCase() + ' ']) {
      const result = menuResults(dishes, term, 'EXCLUDED', false)
      expect(result.visible).toContain(last)
      expect(result.canExpand).toBe(false)
    }
    const results = menuResults(dishes, 'e', 'all', false)
    expect(results.visible.length).toBeGreaterThan(6)
    expect(results.canExpand).toBe(false)
    expect(menuResults(dishes, ' ', 'EXCLUDED', true).visible).toEqual(dishes.filter(d => d.status === 'EXCLUDED'))
  })

  it('keeps personal warnings visible outside the collapsed kitchen information', async () => {
    const allergy = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['花生'], allergyUncertain: true }))
    const result = await load(allergy)
    const html = render(result, allergy)
    const banner = html.split('<details')[0]
    expect(banner).toContain('Allergy · Peanuts')
    expect(banner).toContain('Your allergens are unconfirmed')
    expect(html).toContain('Edit preferences')
    expect(html).toContain('Filter dishes by match')
    expect(html).not.toContain('dish(es)')
    const chinese = render(result, allergy, true)
    expect(chinese).toContain('花生过敏')
    expect(chinese).toContain('搜索本店菜单')
  })
})
