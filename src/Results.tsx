import { useEffect, useMemo, useState } from 'react'
import { Compass, Heart } from 'lucide-react'
import { fetchCatalogMeta, type ReligionFiltersSpec } from './api/catalogApi'
import { CuisineFilter, type Filters } from './CuisineFilter'
import { cuisineOptions } from './data/catalog'
import { CatalogDiscover } from './discover/CatalogDiscover'
import { Discover } from './discover/Discover'
import { useEligibility } from './eligibility/EligibilityProvider'
import type { Persona } from './profile/persona'
import { useListReview, type TasteList } from './restaurant/navigation'
import { CatalogVenuesPage } from './taste-of-home/CatalogVenuesPage'
import { TasteOfHomePage } from './taste-of-home/TasteOfHomePage'
import { filtersFromProfile, UnifiedFilterBar, type SharedCatalogFilters } from './UnifiedFilterBar'

export type Tab = 'discover' | 'home'
type Props = {
  user: Persona
  zh: boolean
  tab: Tab
  setTab: (tab: Tab) => void
  taste: Filters & { returnTo?: TasteList }
  /** When true (production app), renders against the real 14,201-venue Guangzhou catalog API with unified filters. */
  live?: boolean
}

const DEFAULT_CUISINE_IDS = [
  'cantonese_cuisine',
  'chinese_general',
  'chaoshan_cuisine',
  'sichuan_hunan_hotpot',
  'cantonese_dessert_tong_sui',
  'halal_mideast_northwest',
  'pure_vegetarian_venue',
  'western_fast_food',
  'japanese_cuisine',
  'korean_cuisine',
  'southeast_asian',
  'indian_cuisine',
  'cafe_tea_beverage',
]

export function Results({ user, zh, tab, setTab, taste, live = false }: Props) {
  const { result, profile, day, data, dataVersion } = useEligibility()
  const [localMockCuisines, setLocalMockCuisines] = useState<string[]>([])
  const [sharedFilters, setSharedFilters] = useState<SharedCatalogFilters>(() => filtersFromProfile(profile))
  const [liveCuisineIds, setLiveCuisineIds] = useState<string[]>(DEFAULT_CUISINE_IDS)
  const [religionFilters, setReligionFilters] = useState<ReligionFiltersSpec | null>(null)

  // Re-sync homepage filters whenever the user completes Onboarding, saves Settings, or switches persona
  const profileStamp = profile.updatedAt + '|' + JSON.stringify(profile.answers)
  useEffect(() => {
    if (!live) return
    setSharedFilters(prev => {
      const next = filtersFromProfile(profile)
      return { ...next, menuCategories: prev.menuCategories }
    })
  }, [live, profileStamp])

  useEffect(() => {
    if (!live) return
    let alive = true
    fetchCatalogMeta()
      .then(meta => {
        if (!alive) return
        if (meta.cuisines.length) {
          setLiveCuisineIds(meta.cuisines.map(c => c.id))
        }
        if (meta.religionFilters) {
          setReligionFilters(meta.religionFilters)
        }
      })
      .catch(() => {})
    return () => { alive = false }
  }, [live])

  const restore = user.id === taste.returnTo?.userId && taste.returnTo.cuisines.join() === taste.cuisines.join()
    ? taste.returnTo : undefined
  const [review, setReview] = useListReview(restore)
  const home = tab === 'home'
  const mockCuisineIds = useMemo(() => cuisineOptions(data), [data, dataVersion])
  const cuisineIds = live ? liveCuisineIds : mockCuisineIds

  return (
    <div className={home ? 'home-feed taste-of-home' : 'home-feed discover-page'}>
      <div className="toolbar flex items-center">
        <div className="tabs flex" role="group" aria-label={zh ? '推荐' : 'Recommendations'}>
          <button aria-pressed={home} onClick={() => setTab('home')}>
            <Heart /> {live ? (zh ? '附近餐厅' : 'Nearby Venues') : (zh ? '家乡味道' : 'Taste of Home')}
          </button>
          <button aria-pressed={!home} onClick={() => setTab('discover')}>
            <Compass /> {zh ? '探索广州' : 'Discover Guangzhou'}
          </button>
        </div>
        {live ? (
          <CuisineFilter
            page={home ? 'taste' : 'discover'}
            zh={zh}
            options={cuisineIds}
            cuisines={taste.cuisines}
            setCuisines={next => {
              setReview(false)
              taste.setCuisines(next)
            }}
          />
        ) : home ? (
          <CuisineFilter
            page="taste"
            zh={zh}
            options={cuisineIds}
            cuisines={taste.cuisines}
            setCuisines={next => {
              setReview(false)
              taste.setCuisines(next)
            }}
          />
        ) : (
          <CuisineFilter
            page="discover"
            zh={zh}
            options={cuisineIds}
            cuisines={localMockCuisines}
            setCuisines={setLocalMockCuisines}
          />
        )}
      </div>

      {live ? <>
        <UnifiedFilterBar
          zh={zh}
          religionFilters={religionFilters}
          filters={sharedFilters}
          setFilters={setSharedFilters}
        />
        <CatalogDiscover
          active={!home}
          zh={zh}
          cuisines={taste.cuisines}
          profile={profile}
          sharedFilters={sharedFilters}
        />
        {home && (
          <CatalogVenuesPage
            user={user}
            profile={profile}
            zh={zh}
            cuisines={taste.cuisines}
            sharedFilters={sharedFilters}
            review={review}
            setReview={setReview}
          />
        )}
      </> : <>
        <Discover active={!home} result={result} data={data} zh={zh} cuisines={localMockCuisines} profile={profile} day={day} />
        {home && <TasteOfHomePage user={user} result={result} zh={zh} mock={data.restaurants.some(r => r.mock)}
          cuisines={taste.cuisines} review={review} setReview={setReview} />}
      </>}
    </div>
  )
}
