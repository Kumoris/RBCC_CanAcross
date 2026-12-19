import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { useEligibility } from '../eligibility/EligibilityProvider'
import { formatDistance } from '../location/LocationProvider'
import { findRestaurant, Photo, restaurantName, venueMeta, VenuePhoto } from '../restaurant/presentation'
import { VenueCover } from '../taste-of-home/DesktopVenue'
import { useTasteSnapshot } from '../taste-of-home/TasteLayout'
import type { SavedVenue } from './records'
import { SaveVenueButton, useSaves } from './useSavedDishes'
import { loadVenue, useSavedCatalog } from './useSavedMenu'

type RestaurantInfo = {
  name: string
  translation: string
  cover: ReactNode
  meta?: string
  distance?: number
}

const venueKey = (ref: SavedVenue) => ref.venueId

export function SavedRestaurants({ nearest }: { nearest: boolean }) {
  const { restaurants: { rows } } = useSaves()
  const { result } = useEligibility()
  const { value: taste, userId, mock } = useTasteSnapshot(rows.some(row => row.taste), 'saved')
  const pending = useMemo(() => rows.filter(row => !mock && !row.taste && !findRestaurant(result, row.venueId)), [rows, result, mock])
  const details = useSavedCatalog(pending, venueKey, loadVenue)

  function restaurant({ venueId, taste: fromTaste }: SavedVenue): RestaurantInfo | null | undefined {
    const item = findRestaurant(result, venueId) ?? (fromTaste && taste && findRestaurant(taste.result, venueId))
    if (item) {
      const r = item.restaurant
      return {
        name: restaurantName(r, false), translation: restaurantName(r, true),
        cover: <VenuePhoto item={item} zh={false} />, meta: venueMeta(r, false).join(' · '),
        distance: r.distanceMeters ?? previewDistanceMeters[venueId],
      }
    }
    if (mock || fromTaste) return !mock && taste === undefined ? undefined : null
    const detail = details?.get(venueId)
    if (!detail) return detail
    const name = detail.venue.nameEn || detail.venue.nameZh
    const translation = detail.venue.nameZh
    if ('source' in detail) {
      return { name, translation, cover: <Photo src="/images/guangzhou-dim-sum.webp" /> }
    }
    const venue = detail.venue
    return {
      name, translation, cover: <VenueCover detail={detail} zh={false} />, distance: venue.distanceMeters,
      meta: [venue.cuisineEn || venue.cuisineZh, venue.district, venue.priceRmb > 0 && '¥' + Math.round(venue.priceRmb) + '/person'].filter(Boolean).join(' · '),
    }
  }

  const entries = rows.map(ref => ({ ref, info: restaurant(ref) }))
  if (nearest) entries.sort((a, b) => (a.info?.distance ?? Infinity) - (b.info?.distance ?? Infinity))
  if (!entries.length) return null
  return <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
    {entries.map(({ ref, info }) => {
      const name = info?.name ?? (info === null ? 'Restaurant unavailable' : 'Loading restaurant…')
      const href = (ref.taste ? '/taste-of-home' : '') + '/restaurants/' + encodeURIComponent(ref.venueId)
      const distance = formatDistance(info?.distance)
      return <article className="card saved-venue" key={ref.venueId} data-venue={ref.venueId}>
        <div className="photo">{info?.cover ?? <Photo />}</div>
        <div className="info">
          <SaveVenueButton venueId={ref.venueId} name={name} />
          <h2>{info ? <Link to={href} state={{ fromSaved: true, tasteUser: userId }}>{name}</Link> : name}</h2>
          {info?.translation && info.translation !== name && <p className="translation">{info.translation}</p>}
          {info?.meta && <p className="meta">{info.meta}</p>}
          {distance && <p className="meta"><MapPin size={16} />{distance}</p>}
        </div>
      </article>
    })}
  </div>
}
