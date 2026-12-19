import { useEffect, useMemo, useState } from 'react'
import { fetchDishDetail, fetchPublishedVenue, fetchVenueDetail, type DishDetailRecord,
  type PublishedVenueResponse, type VenueDetailResponse, type VenueSummary } from '../api/catalogApi'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { useEligibility } from '../eligibility/EligibilityProvider'
import { useUserLocation } from '../location/LocationProvider'
import type { DishResult, RestaurantResult } from '../matching/types'
import type { Profile } from '../profile/guide'
import { useTasteSnapshot } from '../taste-of-home/TasteLayout'
import { findRestaurant } from '../restaurant/presentation'
import { savedKey, type SavedDish } from './records'

type Live = {
  dish: DishDetailRecord
  venue?: VenueSummary | PublishedVenueResponse['venue']
  published?: PublishedVenueResponse
  browse: boolean
}
type MenuDish = { item: DishResult; venue: RestaurantResult }
const publicMenu = (ref: SavedDish) => ref.venueId?.startsWith('GZ_TOH_')
export type Entry = { ref: SavedDish; distance?: number } & (
  | (Live & { kind: 'live' })
  | (MenuDish & { kind: 'menu' })
  | { kind: 'loading' | 'missing' }
)

// Read full menus because search and recommendation queries omit excluded dishes.
// Multiple bookmarks from one restaurant share a single request.
function menuLoader(profile: Profile, lat: number, lon: number, signal: AbortSignal) {
  const menus = new Map<string, Promise<VenueDetailResponse | PublishedVenueResponse>>()
  return async ({ dishId, venueId }: SavedDish): Promise<Live | null> => {
    if (!venueId) {
      const { dish, nearbyVenues } = await fetchDishDetail(dishId, { profile, lat, lon, radiusKm: null, venueLimit: 1 }, signal)
      if (dish.dishId !== dishId) return null
      return { dish, venue: nearbyVenues[0], browse: dish.pendingChecks.some(r => r.ruleId === 'PROFILE_SKIPPED') }
    }
    let menu = menus.get(venueId)
    if (!menu) {
      menu = venueId === 'GZ_M_RONGJI' ? fetchPublishedVenue({ profile }, signal)
        : fetchVenueDetail(venueId, { profile, lat, lon }, signal)
      menus.set(venueId, menu)
    }
    const detail = await menu
    const dish = detail.dishes.find(d => d.dishId === dishId)
    if (detail.venue.venueId !== venueId || !dish) return null
    return { dish, venue: detail.venue, browse: detail.criteria.mode === 'browse',
      published: 'source' in detail ? detail : undefined }
  }
}

export function useSavedMenu(rows: SavedDish[]) {
  const { result, data, profile, day } = useEligibility()
  const { location: { latWgs84: lat, lonWgs84: lon } } = useUserLocation()
  const { value: taste, mock } = useTasteSnapshot(rows.some(publicMenu))
  const dictionary = useMemo(() => new Map(taste?.ingredients.map(item => [item.id, item])), [taste])
  const ingredients = useMemo(() => new Map(data.ingredients.map(item => [item.id, item])), [data])
  const scope = useMemo(() => ({ profile, lat, lon, day }), [profile, lat, lon, day])
  const [snapshot, setSnapshot] = useState<{ scope: typeof scope; menu: Map<string, Live | null> }>()
  const fixtures = useMemo(() => rows.map(ref => {
    const restaurant = findRestaurant(result, ref.venueId)
    const dish = restaurant?.dishes.find(d => d.dishId === ref.dishId)
    if (!restaurant || !dish) return
    return { item: dish, venue: restaurant }
  }), [result, rows])

  useEffect(() => {
    const controller = new AbortController()
    const load = menuLoader(scope.profile, scope.lat, scope.lon, controller.signal)
    const pending = rows.filter((ref, i) => !fixtures[i] && !publicMenu(ref) && !mock)
    if (!pending.length) return
    async function worker() {
      while (!controller.signal.aborted && pending.length) {
        const ref = pending.shift()!
        const item = await load(ref).catch(() => null)
        if (controller.signal.aborted) return
        setSnapshot(current => {
          const menu = new Map(current?.scope === scope ? current.menu : undefined)
          menu.set(savedKey(ref), item)
          return { scope, menu }
        })
      }
    }
    for (let i = 0; i < 4; i++) void worker()
    return () => controller.abort()
  }, [rows, fixtures, scope, mock])

  const entries = rows.map((ref, i): Entry => {
    const fixture = fixtures[i]
    if (fixture) return { kind: 'menu', ref, ...fixture,
      distance: fixture.venue.restaurant.distanceMeters ?? previewDistanceMeters[fixture.venue.restaurantId] }
    if (mock) return { ref, kind: 'missing' }
    if (publicMenu(ref)) {
      if (taste === undefined) return { ref, kind: 'loading' }
      const venue = taste && findRestaurant(taste.result, ref.venueId)
      const item = venue?.dishes.find(row => row.dishId === ref.venueId + '::' + ref.dishId)
      if (!venue || !item) return { ref, kind: 'missing' }
      return { kind: 'menu', ref, item, venue, distance: venue.restaurant.distanceMeters }
    }
    const live = snapshot?.scope === scope ? snapshot.menu.get(savedKey(ref)) : undefined
    if (!live) return { ref, kind: live === null ? 'missing' : 'loading' }
    const distance = live.venue && 'distanceMeters' in live.venue ? live.venue.distanceMeters : undefined
    return { kind: 'live', ref, ...live, distance }
  })
  return { entries, ingredients, criteria: result.criteria, taste, dictionary }
}
