import { useLocation } from 'react-router-dom'
import type { CatalogMeta } from './api/catalogApi'
import { useUserLocation } from './location/LocationProvider'
import { appliedFilters, bundledReligionSpec, type SectionId } from './discover/filters/model'
import { CatalogDiscover } from './discover/CatalogDiscover'
import { CatalogVenuesPage } from './taste-of-home/CatalogVenuesPage'
import { UnifiedFilterBar, type SharedCatalogFilters } from './UnifiedFilterBar'
import type { Profile } from './profile/guide'
import { useRef, useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import { Compass, Heart } from 'lucide-react'
import { CuisineFilter, type Filters } from './CuisineFilter'
import { cuisineOptions } from './data/catalog'
import { Discover } from './discover/Discover'
import { useEligibility } from './eligibility/EligibilityProvider'
import type { Persona } from './profile/persona'
import { useListReview, type DiscoverVisit, type TasteList } from './restaurant/navigation'
import { TasteOfHomePage } from './taste-of-home/TasteOfHomePage'

export type Tab = 'discover' | 'home'
type Props = {
  user: Persona
  zh: boolean
  tab: Tab
  setTab: (tab: Tab) => void
  taste: Filters & { returnTo?: TasteList; tasteReview?: RefObject<boolean> }
  discover?: DiscoverVisit
  live?: {
    catalog: CatalogMeta
    profile: Profile
    filters: SharedCatalogFilters
    setFilters: (update: (prev: SharedCatalogFilters) => SharedCatalogFilters) => void
  }
}

// This shell owns the tabs, never either page's candidate list. Keep the
// Discover selection across tab switches, scoped to this user's home visit.
export function Results(props: Props) {
  const { user, zh, tab, setTab, taste, live } = props
  const home = tab === 'home'
  const [review, setReview] = useState(false)
  const [panel, open] = useState<SectionId>()
  const [homeCountryOnly, setHomeCountryOnly] = useState(false)
  const { radiusKm, setRadiusKm } = useUserLocation()
  const { key } = useLocation()
  const previous = useRef<{ key: string; scroll: number } | null>(null)
  // Activity detaches effects while away, preserving sort order and loaded pages.
  useLayoutEffect(() => {
    if (!live) return
    if (previous.current?.key === key) window.scrollTo(0, previous.current.scroll)
    return () => { previous.current = { key, scroll: window.scrollY } }
  }, [key, !!live])
  if (!live) return <FixtureResults {...props} />
  const { catalog, profile, filters, setFilters } = live
  const shared = { profile, zh, cuisines: taste.cuisines, sharedFilters: filters }
  return <div className={home ? 'home-feed taste-of-home' : 'home-feed discover-page'}>
    <div className="toolbar flex items-center">
      <div className="tabs flex" role="group" aria-label={zh ? '推荐' : 'Recommendations'}>
        <button aria-pressed={!home} onClick={() => setTab('discover')}>
          <Compass /> {zh ? '探索广州' : 'Discover Guangzhou'}
        </button>
        <button aria-pressed={home} onClick={() => setTab('home')}>
          <Heart /> {zh ? '附近餐厅' : 'Nearby Venues'}
        </button>
      </div>
    </div>
    <UnifiedFilterBar zh={zh} spec={catalog.religionFilters ?? bundledReligionSpec}
      profile={profile} cuisineIds={catalog.cuisines.map(c => c.id)}
      venues={home ? { homeCountry: user.homeCountry, homeCountryOnly } : undefined}
      applied={{ filters, cuisines: taste.cuisines, radiusKm }} panel={panel} open={open}
      apply={next => {
        setReview(false)
        setFilters(() => appliedFilters(next.filters))
        taste.setCuisines(next.cuisines)
        if (next.radiusKm !== radiusKm) setRadiusKm(next.radiusKm)
      }} />
    <CatalogDiscover {...shared} active={!home} userId={user.id} openFilters={open} />
    {home && <CatalogVenuesPage {...shared} user={user} review={review} setReview={setReview}
      homeCountryOnly={homeCountryOnly} setHomeCountryOnly={setHomeCountryOnly} />}
  </div>
}

function FixtureResults({ user, zh, tab, setTab, taste, discover }: Props) {
  const { result, profile, day, data, dataVersion } = useEligibility()
  const [local, setLocal] = useState<string[]>(discover?.restore?.cuisines ?? [])
  const restore = user.id === taste.returnTo?.userId && taste.returnTo.cuisines.join() === taste.cuisines.join()
    ? taste.returnTo : undefined
  const [review, setReview] = useListReview(restore)
  useLayoutEffect(() => {
    if (taste.tasteReview) taste.tasteReview.current = review
  }, [taste.tasteReview, review])
  const home = tab === 'home'
  const cuisineIds = useMemo(() => cuisineOptions(data), [data, dataVersion])
  return <div className={home ? 'home-feed taste-of-home' : 'home-feed discover-page'}>
    <div className="toolbar flex items-center">
      <div className="tabs flex" role="group" aria-label={zh ? '推荐' : 'Recommendations'}>
        <button aria-pressed={!home} onClick={() => setTab('discover')}>
          <Compass /> {zh ? '探索广州' : 'Discover Guangzhou'}
        </button>
        <button aria-pressed={home} onClick={() => setTab('home')}>
          <Heart /> {zh ? '家乡味道' : 'Taste of Home'}
        </button>
      </div>
      {home
        ? <CuisineFilter page="taste" zh={zh} options={cuisineIds} cuisines={taste.cuisines} setCuisines={next => {
            setReview(false)
            taste.setCuisines(next)
          }} />
        : <CuisineFilter page="discover" zh={zh} options={cuisineIds} cuisines={local} setCuisines={setLocal} />}
    </div>
    <Discover active={!home} result={result} data={data} zh={zh} cuisines={local} profile={profile} day={day}
      userId={user.id} visit={discover} />
    {home && <TasteOfHomePage user={user} result={result} zh={zh} mock={data.restaurants.some(r => r.mock)}
      cuisines={taste.cuisines} review={review} setReview={setReview} />}
  </div>
}
