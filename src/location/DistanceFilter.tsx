import { MapPin } from 'lucide-react'
import { RADIUS_OPTIONS_KM, useUserLocation, type RadiusKm } from './LocationProvider'

export function DistanceFilter({ zh, override, onOverride }: { zh: boolean; override?: number; onOverride?: (value: RadiusKm) => void }) {
  const saved = useUserLocation()
  const radiusKm = override ?? saved.radiusKm
  const setRadiusKm = onOverride ?? saved.setRadiusKm

  function labelFor(km: RadiusKm) {
    if (km === null) return zh ? '全广州' : 'All GZ'
    return `${km} km`
  }

  function handleClick(km: RadiusKm) {
    // Clicking an active radius pill again deselects the distance limit back to All GZ (null)
    if (km !== null && radiusKm === km) {
      setRadiusKm(null)
    } else {
      setRadiusKm(km)
    }
  }

  return (
    <div className="distance-filter" role="group" aria-label={zh ? '附近距离筛选' : 'Distance radius filter'}>
      <span className="distance-prefix">
        <MapPin size={14} aria-hidden="true" />
        {zh ? '附近' : 'Within'}
      </span>
      {RADIUS_OPTIONS_KM.map(km => (
        <button
          key={km === null ? 'all' : km}
          type="button"
          className="distance-pill"
          aria-pressed={radiusKm === km}
          onClick={() => handleClick(km)}
        >
          {labelFor(km)}
        </button>
      ))}
    </div>
  )
}
