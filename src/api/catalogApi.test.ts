import { describe, expect, it } from 'vitest'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import type { DishDetailResponse, DishesQueryResponse, VenueDetailResponse, VenuesQueryResponse } from './catalogApi'
import catalogStoreModule from '../../backend/catalogStore.cjs'

type CatalogStoreInstance = {
  ensureLoaded(): Promise<{
    venueDatasetMode?: string
    totalVenues: number
    totalDishes: number
    defaultLocation: { labelZh: string; latWgs84: number; lonWgs84: number }
  }>
  queryVenues(body: Record<string, unknown>): Promise<VenuesQueryResponse>
  queryDishes(body: Record<string, unknown>): Promise<DishesQueryResponse>
  getDishDetail(dishId: string, body: Record<string, unknown>): Promise<DishDetailResponse | null>
  getVenueDetail(venueId: string, body: Record<string, unknown>): Promise<VenueDetailResponse | null>
}

const { CatalogStore, CANTON_TOWER, haversineMeters } = catalogStoreModule as {
  CatalogStore: new () => CatalogStoreInstance
  CANTON_TOWER: { latWgs84: number; lonWgs84: number; labelZh: string }
  haversineMeters: (lat1: number, lon1: number, lat2: number, lon2: number) => number
}

describe('Real Guangzhou CatalogStore & Distance Engine', () => {
  const store = new CatalogStore()

  it('loads all 1,204 prototype demo venues and 3,165 standard dish records with Canton Tower default', async () => {
    const meta = await store.ensureLoaded()
    expect(meta.venueDatasetMode).toBe('prototype_demo')
    expect(meta.totalVenues).toBe(1204)
    expect(meta.totalDishes).toBe(3165)
    expect(meta.defaultLocation.labelZh).toBe('广州塔')
    expect(meta.defaultLocation.latWgs84).toBeCloseTo(CANTON_TOWER.latWgs84, 4)
  })

  it('filters nearby venues by radiusKm and sorts strictly ascending by distance', async () => {
    const res1 = await store.queryVenues({ lat: CANTON_TOWER.latWgs84, lon: CANTON_TOWER.lonWgs84, radiusKm: 1, limit: 50 })
    const res3 = await store.queryVenues({ lat: CANTON_TOWER.latWgs84, lon: CANTON_TOWER.lonWgs84, radiusKm: 3, limit: 50 })

    expect(res1.counts.totalInRadius).toBeGreaterThanOrEqual(10)
    expect(res3.counts.totalInRadius).toBeGreaterThan(res1.counts.totalInRadius)

    for (let i = 0; i < res1.items.length; i++) {
      expect(res1.items[i].distanceMeters).toBeLessThanOrEqual(1000)
      expect(res1.items[i].priceRmb).toBeGreaterThan(0)
      expect(res1.items[i].rating).toBeGreaterThan(0)
      expect(res1.items[i].coverPhoto).toMatch(/^https?:\/\//)
      if (i > 0) {
        expect(res1.items[i].distanceMeters).toBeGreaterThanOrEqual(res1.items[i - 1].distanceMeters)
      }
    }
  })

  it('filters Discover dishes by new 3-axis taste system and sorts nearest serving venue first', async () => {
    const res = await store.queryDishes({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
      intensity: 'light',
      flavorPreferences: ['umami'],
      spiciness: 'not_spicy',
      limit: 30,
    })

    expect(res.items.length).toBeGreaterThan(10)
    for (let i = 0; i < res.items.length; i++) {
      const item = res.items[i]
      expect(item.tasteTags.intensity).toBe('light')
      expect(item.tasteTags.flavorPreferences).toContain('umami')
      expect(item.tasteTags.spiciness).toBe('not_spicy')
      expect(item.nearestVenueDistanceMeters).toBeLessThanOrEqual(3000)
      expect(item.nearbyVenueCount).toBeGreaterThanOrEqual(1)
      if (i > 0) {
        expect(item.nearestVenueDistanceMeters).toBeGreaterThanOrEqual(res.items[i - 1].nearestVenueDistanceMeters)
      }
    }
  })

  it('enforces dietary restrictions without fabricating L1 halal certification', async () => {
    const halalProfile = buildProfile(
      { ...fallbackInfo, country: 'MY' },
      normalizeAnswers({
        completed: ['diet'],
        avoid: ['餐厅须有清真认证', '不吃猪肉', '不含酒精或料酒'],
        porkDetails: ['全部猪来源成分'],
      })
    )

    const venues = await store.queryVenues({
      profile: halalProfile,
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 5,
      statusTab: 'pending',
      limit: 100,
    })
    expect(venues.counts.matched).toBe(0)
    expect(venues.counts.pending).toBeGreaterThan(0)
    expect(venues.items.some(v => v.halalStatus === 'signage_clue')).toBe(true)

    const porkFreeProfile = buildProfile(
      fallbackInfo,
      normalizeAnswers({
        completed: ['diet', 'allergy'],
        avoid: ['不吃猪肉'],
        porkDetails: ['全部猪来源成分'],
        allergy: ['花生'],
      })
    )
    const dishes = await store.queryDishes({
      profile: porkFreeProfile,
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
      limit: 20,
    })
    expect(dishes.counts.excluded).toBeGreaterThan(0)
    for (const d of dishes.items) {
      expect(d.status).toBe('MATCHED')
    }
  })

  it('links dish detail nearby venues directly to venue detail with matching Haversine distance', async () => {
    const dq = await store.queryDishes({ lat: CANTON_TOWER.latWgs84, lon: CANTON_TOWER.lonWgs84, radiusKm: 3, limit: 1 })
    const firstDish = dq.items[0]
    const dishDetail = await store.getDishDetail(firstDish.dishId, {
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
    })
    expect(dishDetail).not.toBeNull()
    expect(dishDetail!.nearbyVenues.length).toBeGreaterThan(0)
    for (let i = 1; i < dishDetail!.nearbyVenues.length; i++) {
      expect(dishDetail!.nearbyVenues[i].distanceMeters).toBeGreaterThanOrEqual(dishDetail!.nearbyVenues[i - 1].distanceMeters)
    }

    const nearest = dishDetail!.nearbyVenues[0]
    const venueDetail = await store.getVenueDetail(nearest.venueId, {
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
    })
    expect(venueDetail).not.toBeNull()
    expect(venueDetail!.venue.distanceMeters).toBe(
      haversineMeters(CANTON_TOWER.latWgs84, CANTON_TOWER.lonWgs84, venueDetail!.venue.latWgs84, venueDetail!.venue.lonWgs84)
    )
    expect(venueDetail!.dishes.some(d => d.dishId === firstDish.dishId)).toBe(true)
  })

  it('applies identical 3-axis taste, category, and extra exclusions to venues as to dishes', async () => {
    const base = await store.queryVenues({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
      limit: 10,
    })
    const spicyBold = await store.queryVenues({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
      intensity: 'bold',
      spiciness: 'spicy',
      menuCategories: ['Meals'],
      extras: ['pork'],
      limit: 20,
    })

    expect(spicyBold.counts.matched).toBeGreaterThan(0)
    expect(spicyBold.counts.matched).toBeLessThan(base.counts.matched)
    for (let i = 0; i < spicyBold.items.length; i++) {
      const v = spicyBold.items[i]
      expect(v.distanceMeters).toBeLessThanOrEqual(3000)
      expect(v.matchedDishCount).toBeGreaterThanOrEqual(1)
      expect(v.tasteFacets.intensities).toContain('bold')
      expect(v.tasteFacets.spiciness).toContain('spicy')
      if (i > 0) {
        expect(v.distanceMeters).toBeGreaterThanOrEqual(spicyBold.items[i - 1].distanceMeters)
      }
    }
  })

  it('supports verified-image-only dish filtering and all 3 religion_filters ruleTypes', async () => {
    const imgDishes = await store.queryDishes({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: null,
      onlyWithVerifiedImage: true,
      limit: 50,
    })
    expect(imgDishes.pagination.total).toBe(245)
    expect(imgDishes.items).toHaveLength(50)
    for (const d of imgDishes.items) {
      expect(d.dishImage).toMatch(/^\/images\/.+\.webp$/)
    }

    // 1. ingredient_exclude: Hinduism no beef excludes 干炒牛河 (GZ_DISH_0029)
    const hinduRes = await store.queryDishes({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: null,
      onlyWithVerifiedImage: true,
      religionTabooIds: ['hindu_no_beef'],
      limit: 50,
    })
    expect(hinduRes.items.some(d => d.dishId === 'GZ_DISH_0029')).toBe(false)
    expect(hinduRes.counts.excluded).toBeGreaterThan(0)

    // 2. ingredient_pair_forbid: Judaism meat + dairy separation
    const kosherPairRes = await store.queryDishes({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 5,
      religionTabooIds: ['judaism_meat_dairy_separation'],
      limit: 20,
    })
    expect(kosherPairRes.counts.excluded).toBeGreaterThan(0)

    // 3. certification_filter require_any (islam_no_pork_shared_wok) & forbid_any (sikh_no_kutha_meat)
    const noPorkWokVenues = await store.queryVenues({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 5,
      religionTabooIds: ['islam_no_pork_shared_wok'],
      statusTab: 'pending',
      limit: 20,
    })
    expect(noPorkWokVenues.counts.matched).toBe(0)
    expect(noPorkWokVenues.counts.pending).toBeGreaterThan(0)
    // Both halal_certified signage clues and pork_free_kitchen (pure-veg) venues satisfy require_any
    expect(noPorkWokVenues.items.every(v => v.halalStatus === 'signage_clue' || v.isPureVegetarianVenue)).toBe(true)

    const sikhVenues = await store.queryVenues({
      lat: CANTON_TOWER.latWgs84,
      lon: CANTON_TOWER.lonWgs84,
      radiusKm: 3,
      religionTabooIds: ['sikh_no_kutha_meat', 'sikh_no_alcohol'],
      statusTab: 'matched',
      limit: 30,
    })
    expect(sikhVenues.counts.matched).toBeGreaterThan(0)
    // A Halal meat venue whose only meat dishes are ritual-slaughter must NOT match under sikh_no_kutha_meat
    expect(sikhVenues.items.some(v => v.nameZh.includes('兰州拉面'))).toBe(false)
  })

  it('uses the same cuisine, radius and certification evidence on a card, sheet and venue menu', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ avoid: ['餐厅须有清真认证'] }))
    const params = { profile, cuisines: ['halal_mideast_northwest'], radiusKm: 5 }
    const page = await store.queryDishes({ ...params, statusTab: 'pending' })
    expect(page.counts.matched).toBe(0)
    expect(page.items.length).toBeGreaterThan(0)
    const card = page.items[0]
    const detail = await store.getDishDetail(card.dishId, params)
    expect(detail!.dish.status).toBe('NEEDS_CONFIRMATION')
    expect(detail!.servingCounts.inRadius).toBe(card.nearbyVenueCount)
    expect(detail!.nearbyVenues.every(v => params.cuisines.includes(v.cuisineId))).toBe(true)
    const first = detail!.nearbyVenues[0]
    expect(first.venueId).toBe(card.nearestVenue!.venueId)
    const menu = await store.getVenueDetail(first.venueId, params)
    expect(menu!.dishes.find(d => d.dishId === card.dishId)?.status).toBe(card.status)
  })

  it('keeps unknown allergens and unparsed custom needs pending', async () => {
    const dish = await store.getDishDetail('GZ_DISH_0001', { profile: buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['树坚果'] })) })
    expect(dish!.dish.status).toBe('NEEDS_CONFIRMATION')
    for (const answers of [{ other: 'custom note' }, { allergy: ['custom allergen'] }]) {
      const result = await store.queryDishes({ profile: buildProfile(fallbackInfo, normalizeAnswers(answers)), radiusKm: 1 })
      expect(result.counts.matched).toBe(0)
      expect(result.counts.pending).toBeGreaterThan(0)
    }
  })

  it('pauses a saved restriction with all its details and keeps independent exclusions', async () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ avoid: ['不吃猪肉'], porkDetails: ['猪油'] }))
    const query = { profile, pausedNeeds: ['diet:不吃猪肉'], extras: ['beef'], radiusKm: 1 }
    const result = await store.queryDishes(query)
    expect(result.criteria.excludedTags).toContain('beef')
    expect(result.criteria.excludedTags).not.toContain('lard')
    expect((await store.queryDishes({ profile })).criteria.excludedTags).toContain('lard')
  })

  it('supports live keyword, method and district filters, including dishes without photos', async () => {
    const result = await store.queryDishes({ search: '虾饺', cookingMethods: ['steamed'], radiusKm: 3 })
    expect(result.items.length).toBeGreaterThan(0)
    expect(result.items.every(d => d.cookingMethods.includes('steamed'))).toBe(true)
    const venues = await store.queryVenues({ districts: ['天河区'], radiusKm: 3 })
    expect(venues.items.length).toBeGreaterThan(0)
    expect(venues.items.every(v => v.district === '天河区')).toBe(true)
    const all = await store.queryDishes({ radiusKm: null })
    expect(all.pagination.total).toBe(2425)
  })
})
