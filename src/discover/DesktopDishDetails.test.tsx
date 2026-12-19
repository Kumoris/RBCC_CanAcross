import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import catalog from '../../backend/catalogStore.cjs'
import type { DishDetailResponse } from '../api/catalogApi'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { SavedProvider } from '../saved/useSavedDishes'
import { CatalogDishCard } from './CatalogDiscover'
import DesktopDishDetails from './DesktopDishDetails'
import { DietaryCompatibility, specificTags } from './DishDietaryDetails'

const store = new catalog.CatalogStore()
let detail: DishDetailResponse

async function loadDish(id: string, params: Record<string, unknown>) {
  const response = await store.getDishDetail(id, params)
  if (!response) throw new Error('Missing test dish ' + id)
  return response as DishDetailResponse
}

beforeAll(async () => {
  const query = await store.queryDishes({ sortBy: 'venue_count', limit: 1, radiusKm: null })
  const card = query.items[0]
  detail = await loadDish(card.dishId, { venueLimit: card.nearbyVenueCount, radiusKm: null })
})

function preview(nearbyVenues = detail.nearbyVenues) {
  return renderToStaticMarkup(<DesktopDishDetails dish={detail.dish} detail={{ ...detail, nearbyVenues }}
    openVenue={() => {}} zh={false} browse={false} close={() => {}} error="" />)
}

describe('Desktop dish details', () => {
  it('keeps the bookmark beside Close and off the dish photo', () => {
    const html = renderToStaticMarkup(<MemoryRouter><SavedProvider userId="test">
      <DesktopDishDetails dish={detail.dish} detail={detail}
        openVenue={() => {}} zh={false} browse close={() => {}} error="" />
    </SavedProvider></MemoryRouter>)
    expect(html.match(/aria-pressed=/g)).toHaveLength(1)
    const header = html.slice(0, html.indexOf('class="dish-viewport"'))
    expect(header).toMatch(/class="dish-actions".*aria-label="Save dish".*aria-label="Close"/)
    expect(header).toContain('aria-pressed="false"')
    expect(header).toContain('title="Save dish"')
  })

  it('only offers a card shortcut in Saved dishes', () => {
    const item = { ...detail.dish, nearbyVenueCount: 0 }
    const card = (saved?: { check: string }) => renderToStaticMarkup(<MemoryRouter><SavedProvider userId="test">
      <CatalogDishCard item={item} zh={false} browse open={() => {}} saved={saved} />
    </SavedProvider></MemoryRouter>)
    expect(card()).not.toContain('save-dish')
    expect(card({ check: 'Needs confirmation' })).toContain('save-dish')
  })

  it('can request the full ranked set while only rendering the nearest preview', async () => {
    const total = detail.servingCounts.inRadius
    expect(total).toBeGreaterThan(50)
    expect(detail.nearbyVenues).toHaveLength(total)
    const original = await loadDish(detail.dish.dishId, { radiusKm: null })
    expect(original.nearbyVenues).toEqual(detail.nearbyVenues.slice(0, 20))
    const html = preview()
    expect(html.match(/class="dish-restaurant-row"/g)).toHaveLength(1)
    expect(html).toContain('View all ' + total + ' restaurants')
    expect(html.match(/aria-expanded="false" aria-controls=/g)).toHaveLength(2)
    expect(html).not.toContain('hidden priors')
  })

  it('handles zero or one venue without an all-restaurants action or placeholder prices', () => {
    expect(preview([])).toContain('No restaurants found')
    const html = preview([{ ...detail.nearbyVenues[0], rating: 0, priceRmb: 0 }])
    expect(html).toContain('1 restaurant')
    expect(html).not.toMatch(/View all|¥0|Rating /)
  })

  it('hides only ancestors of the same evidence level without mutating the facts', () => {
    const items = ['animal_derived', 'land_animal', 'meat', 'lamb_mutton', 'unknown_tag'].map(id => ({ id, en: id, zh: id }))
    expect(specificTags(items)).toEqual(items.slice(3))
    expect(specificTags(items.slice(0, 3))).toEqual([items[2]])
    expect(items).toHaveLength(5)
  })

  it('keeps multiple possible allergens visible and separate from unknowns', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['鸡蛋', '花生', '树坚果'] }))
    const { dish }: DishDetailResponse = await loadDish('GZ_DISH_0037', { profile })
    const html = renderToStaticMarkup(<DietaryCompatibility dish={dish} zh={false} browse={false} />)
    expect(html).toContain('Confirmation needed')
    expect(html).toContain('Eggs, Peanuts')
    expect(html).toContain('No reliable information about Tree nuts')
    expect(html).not.toContain('Confirmed allergens')
    const browse = renderToStaticMarkup(<DietaryCompatibility dish={dish} zh={false} browse />)
    expect(browse).toContain('Browsing only')
    expect(browse).not.toContain('Matches your preferences')
  })

  it('shows confirmed conflicts alongside pending checks without promoting possible allergens', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['大豆', '鸡蛋'] }))
    const { dish }: DishDetailResponse = await loadDish('GZ_DISH_0001', { profile })
    const html = renderToStaticMarkup(<DietaryCompatibility dish={dish} zh={false} browse={false} />)
    expect(html).toContain('Contains restricted ingredients')
    expect(html).toContain('Confirmed allergens in the reference recipe</strong> Soy')
    expect(html).toContain('Possible allergens</strong> Eggs')
  })
})
