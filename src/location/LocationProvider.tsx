import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

export type LocationSource = 'demo_default' | 'geolocation' | 'manual_map'

export type UserLocation = {
  latWgs84: number
  lonWgs84: number
  latGcj02?: number
  lonGcj02?: number
  labelZh: string
  labelEn: string
  source: LocationSource
}

export type RadiusKm = 1 | 3 | 5 | 10 | null

export const CANTON_TOWER_LOCATION: UserLocation = {
  latWgs84: 23.10647,
  lonWgs84: 113.32452,
  latGcj02: 23.10407,
  lonGcj02: 113.32989,
  labelZh: '广州塔',
  labelEn: 'Canton Tower',
  source: 'demo_default',
}

export const RADIUS_OPTIONS_KM: readonly RadiusKm[] = [1, 3, 5, 10, null]

const LOCATION_STORAGE_KEY = 'canacross.user-location.v2'
const RADIUS_STORAGE_KEY = 'canacross.radius-km.v1'

function loadInitialLocation(): UserLocation {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
    if (!raw) return CANTON_TOWER_LOCATION
    const parsed = JSON.parse(raw) as Partial<UserLocation>
    if (
      typeof parsed.latWgs84 === 'number' && Number.isFinite(parsed.latWgs84) &&
      typeof parsed.lonWgs84 === 'number' && Number.isFinite(parsed.lonWgs84) &&
      typeof parsed.labelZh === 'string' && parsed.labelZh.trim()
    ) {
      return {
        latWgs84: parsed.latWgs84,
        lonWgs84: parsed.lonWgs84,
        latGcj02: typeof parsed.latGcj02 === 'number' ? parsed.latGcj02 : undefined,
        lonGcj02: typeof parsed.lonGcj02 === 'number' ? parsed.lonGcj02 : undefined,
        labelZh: parsed.labelZh,
        labelEn: parsed.labelEn || parsed.labelZh,
        source: parsed.source === 'geolocation' || parsed.source === 'manual_map' ? parsed.source : 'demo_default',
      }
    }
  } catch {
    // Ignore storage read errors in private/test environments
  }
  return CANTON_TOWER_LOCATION
}

function loadInitialRadius(): RadiusKm {
  try {
    const raw = localStorage.getItem(RADIUS_STORAGE_KEY)
    if (raw === 'null') return null
    const n = Number(raw)
    if (n === 1 || n === 3 || n === 5 || n === 10) return n
  } catch {
    // Ignore storage read errors
  }
  return 3
}

export function formatDistance(meters: number | null | undefined, zh = false): string {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return ''
  if (meters < 1000) return `${Math.round(meters)} m`
  const km = meters / 1000
  return `${km >= 10 ? km.toFixed(0) : km.toFixed(1)} km${zh ? '' : ''}`
}

export type LocationContextValue = {
  location: UserLocation
  radiusKm: RadiusKm
  setRadiusKm: (next: RadiusKm) => void
  /** Update coordinates from device geolocation */
  setDeviceLocation: (latWgs84: number, lonWgs84: number, labelZh?: string, labelEn?: string) => void
  /** Standard hook reserved for future map drag / pin drop / address search */
  setManualLocation: (next: Omit<UserLocation, 'source'>) => void
  resetToCantonTower: () => void
}

const LocationContext = createContext<LocationContextValue>({
  location: CANTON_TOWER_LOCATION,
  radiusKm: 3,
  setRadiusKm: () => {},
  setDeviceLocation: () => {},
  setManualLocation: () => {},
  resetToCantonTower: () => {},
})

export function LocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<UserLocation>(loadInitialLocation)
  const [radiusKm, setRadiusState] = useState<RadiusKm>(loadInitialRadius)

  const persistLocation = useCallback((next: UserLocation) => {
    setLocation(next)
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Session-only fallback
    }
  }, [])

  const setRadiusKm = useCallback((next: RadiusKm) => {
    setRadiusState(next)
    try {
      localStorage.setItem(RADIUS_STORAGE_KEY, next === null ? 'null' : String(next))
    } catch {
      // Session-only fallback
    }
  }, [])

  const setDeviceLocation = useCallback((latWgs84: number, lonWgs84: number, labelZh?: string, labelEn?: string) => {
    const coordText = `${latWgs84.toFixed(4)}°N, ${lonWgs84.toFixed(4)}°E`
    persistLocation({
      latWgs84,
      lonWgs84,
      labelZh: labelZh || `当前位置 (${coordText})`,
      labelEn: labelEn || `Current location (${coordText})`,
      source: 'geolocation',
    })
  }, [persistLocation])

  const setManualLocation = useCallback((next: Omit<UserLocation, 'source'>) => {
    persistLocation({ ...next, source: 'manual_map' })
  }, [persistLocation])

  const resetToCantonTower = useCallback(() => {
    persistLocation(CANTON_TOWER_LOCATION)
  }, [persistLocation])

  const value = useMemo<LocationContextValue>(() => ({
    location,
    radiusKm,
    setRadiusKm,
    setDeviceLocation,
    setManualLocation,
    resetToCantonTower,
  }), [location, radiusKm, setRadiusKm, setDeviceLocation, setManualLocation, resetToCantonTower])

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useUserLocation() {
  return useContext(LocationContext)
}
