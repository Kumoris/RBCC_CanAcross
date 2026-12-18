import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import catalog from '../../../backend/catalogStore.cjs'
import projection from '../../../backend/tasteCatalog.cjs'
import { checkEligibility } from '../../eligibility/check'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { branchCatalog, type GuangzhouSource } from '../../taste-of-home/guangzhou'
import { recipePreview } from '../../taste-of-home/recipePreview'
import { findRestaurant } from '../presentation'
import { RestaurantDetails } from '../RestaurantDetails'

vi.mock('../../taste-of-home/DesktopVenue', async importOriginal => ({
  ...await importOriginal<typeof import('../../taste-of-home/DesktopVenue')>(),
  useDesktopVenue: () => true,
}))

describe('Taste of Home restaurant route on desktop', () => {
  it('uses the shared menu with the original branch dish IDs, checks and order even without extra catalog metadata', async () => {
    const store = new catalog.CatalogStore()
    await store.ensureLoaded()
    const source = projection.buildTasteCatalog(store) as GuangzhouSource
    const id = 'GZ_00143'
    const data = branchCatalog({ ...source, restaurants: source.restaurants.filter(r => r.id === id) })
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['花生'] }))
    const result = recipePreview(checkEligibility(profile, { data }))
    const venue = findRestaurant(result, id)!
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/taste-of-home/restaurants/' + id]}>
        <Routes>
          <Route path="/taste-of-home/restaurants/:restaurantId" element={
            <RestaurantDetails result={result} profile={profile} userId="mine" day="2026-12-17"
              ingredients={data.ingredients} zh={false} back={() => {}} switchLanguage={() => {}} />
          } />
        </Routes>
      </MemoryRouter>
    )
    expect(html).toContain('class="venue-desktop"')
    expect(html).toContain('Back to Taste of Home')
    expect(html).toContain('Search this menu')
    expect(html).toContain('Standard recipes, not verified by the restaurant.')
    expect(html).toContain('Show all ' + venue.dishes.length + ' dishes')
    expect([...html.matchAll(/data-item="([^"]+)"/g)].map(match => match[1]))
      .toEqual(venue.dishes.slice(0, 6).map(d => d.dishId))
    expect(html.split('<details')[0]).toContain('Confirm allergens and kitchen cross-contact with staff.')
    expect(html).toContain('Venue cross-contact records')
    expect(html).not.toContain('rd-rail')
  })
})
