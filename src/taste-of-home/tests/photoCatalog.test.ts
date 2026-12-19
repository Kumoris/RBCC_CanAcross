import { describe, expect, it } from 'vitest'
import type { Catalog, Dish, Restaurant } from '../../matching/types'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { catalogId } from '../catalogBranches'
import { listingFor } from '../dining'
import { matchTaste } from '../matchTaste'
import { photoCatalog } from '../venueDirectory'

const branch: Restaurant = {
  id: 'GZ_KOSHER_001', nameZh: '广州查巴德犹太洁食餐厅', nameEn: 'Chabad Guangzhou',
  address: '环市东路华侨新村和平路31号', evidence: 'gz_venue',
}
function menu(restaurant = branch): Catalog {
  const dish = (name: string, image?: string): Dish => ({
    id: restaurant.id + '::' + name, nameZh: name, nameEn: name, image, restaurantId: restaurant.id,
    ingredients: ['rice'], ingredientEvidence: 'gz_standard_recipe', ingredientStatus: 'unknown',
  })
  return {
    restaurants: [restaurant], ingredients: [{ id: 'rice', nameZh: '米', nameEn: 'Rice', tags: ['rice'] }],
    dishes: [dish('shown', '/rice.webp'), dish('absent'), dish('blank', '  '), dish('failed', '/broken.webp')],
  }
}

describe('Taste of Home photo menus', () => {
  it('uses the same pictured dishes for the menu and match totals without mutating the source', () => {
    const input = menu()
    const data = photoCatalog(input, new Set(['/broken.webp']))
    expect(data.dishes.map(d => d.nameEn)).toEqual(['shown'])
    expect(input.dishes).toHaveLength(4)
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const result = matchTaste(profile, data, '2026-12-18')
    expect(result.matchedRestaurants).toHaveLength(1)
    expect(result.matchedRestaurants[0].matchedDishCount).toBe(1)
    expect(result.matchedRestaurants[0].dishes.map(row => row.dish.image)).toEqual(['/rice.webp'])
    expect(photoCatalog(input, new Set(['/broken.webp', '/rice.webp'])).restaurants).toHaveLength(0)
  })
  it('keeps only the catalog branch and its own recipes, even for an older directory link', () => {
    const data = photoCatalog(menu())
    expect(data.restaurants.map(r => r.id)).toEqual([catalogId('GZ_TOH_CHABAD')])
    expect(listingFor(data.restaurants[0])?.kind).toBe('kosher')
    expect(data.dishes.every(d => d.restaurantId === branch.id)).toBe(true)
    expect(data.restaurants[0].certifications).toBeUndefined()
  })
  it('rejects stale or conflicting directory evidence', () => {
    for (const row of [{ ...branch, address: '和平路2号' }, { ...branch, nameZh: '另一家店' },
      { ...branch, certifications: { kosher: { status: 'unknown' as const, source: 'menu_contains_pork' } } }]) {
      expect(listingFor(photoCatalog(menu(row)).restaurants[0])).toBeUndefined()
    }
  })
})
