import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { CatalogMeta } from './api/catalogApi'
import { CuisineFilter } from './CuisineFilter'
import { cuisineOptions } from './data/catalog'
import { CatalogDiscover } from './discover/CatalogDiscover'
import { Discover } from './discover/Discover'
import { appliedFilters, bundledReligionSpec, type SectionId } from './discover/filters/model'
import { useEligibility } from './eligibility/EligibilityProvider'
import { HomeTabs } from './HomeTabs'
import { useUserLocation } from './location/LocationProvider'
import type { Profile } from './profile/guide'
import type { Persona } from './profile/persona'
import type { DiscoverVisit, TasteList } from './restaurant/navigation'
import { CatalogVenuesPage } from './taste-of-home/CatalogVenuesPage'
import { UnifiedFilterBar, type SharedCatalogFilters } from './UnifiedFilterBar'

type Props = {
  user: Persona
  zh: boolean
  discover?: DiscoverVisit
  live?: {
    catalog: Pick<CatalogMeta, 'cuisines' | 'religionFilters'>
    profile: Profile
    filters: SharedCatalogFilters
    setFilters: (update: (prev: SharedCatalogFilters) => SharedCatalogFilters) => void
    restore?: TasteList
  }
}

// One Guangzhou query context, two result sections with independent ordering.
export function Results(props: Props) {
  const { user, zh, live } = props
  const [review, setReview] = useState(live?.restore?.review ?? false)
  const [cuisines, setCuisines] = useState<string[]>(live?.restore?.cuisines ?? [])
  const [panel, open] = useState<SectionId>()
  const [expanded, setExpanded] = useState(false)
  const [homeCountryOnly, setHomeCountryOnly] = useState(false)
  const { radiusKm, setRadiusKm } = useUserLocation()
  const { key, hash } = useLocation()
  const previous = useRef<{ key: string; scroll: number } | null>(null)
  const nearby = useRef<HTMLElement>(null)
  // Activity detaches effects while away, preserving sort order and loaded pages.
  useLayoutEffect(() => {
    if (!live) return
    const section = nearby.current
    const feed = section?.parentElement
    let observer: MutationObserver | undefined
    if (previous.current?.key === key) window.scrollTo(0, previous.current.scroll)
    else if (hash === '#nearby' && feed && section) {
      // The dish row changes height while both catalog requests are pending.
      const jump = () => {
        if (feed.querySelector('[aria-busy=true]')) return
        observer?.disconnect()
        observer = undefined
        section.scrollIntoView()
      }
      observer = new MutationObserver(jump)
      observer.observe(feed, { subtree: true, attributeFilter: ['aria-busy'] })
      jump()
    }
    return () => {
      if (observer) observer.disconnect()
      else previous.current = { key, scroll: window.scrollY }
    }
  }, [key, hash, !!live])
  if (!live) return <FixtureResults {...props} />
  const { catalog, profile, filters, setFilters } = live
  const shared = { profile, zh, cuisines, sharedFilters: filters }
  const Arrow = expanded ? ChevronUp : ChevronDown
  return <div className="home-feed guangzhou-feed">
    <HomeTabs active="discover" userId={user.id} zh={zh} />
    <UnifiedFilterBar zh={zh} spec={catalog.religionFilters ?? bundledReligionSpec}
      profile={profile} cuisineIds={catalog.cuisines.map(c => c.id)}
      venues={{ homeCountry: user.homeCountry, homeCountryOnly }}
      applied={{ filters, cuisines, radiusKm }} panel={panel} open={open}
      apply={next => {
        setReview(false)
        setFilters(() => appliedFilters(next.filters))
        setCuisines(next.cuisines)
        if (next.radiusKm !== radiusKm) setRadiusKm(next.radiusKm)
      }} />
    <section className="discover-page city-dishes" data-expanded={expanded} aria-labelledby="city-dishes-title">
      <div className="city-heading">
        <h2 id="city-dishes-title">{zh ? '附近菜品' : 'Nearby Dishes'}</h2>
        <button aria-expanded={expanded} aria-controls="city-dishes" onClick={() => setExpanded(!expanded)}>
          {expanded ? zh ? '收起' : 'Show less' : zh ? '展开全部' : 'View all dishes'} <Arrow size={17} />
        </button>
      </div>
      <div id="city-dishes">
        <CatalogDiscover {...shared} active userId={user.id} openFilters={open} />
      </div>
    </section>
    <section id="nearby" ref={nearby} className="taste-of-home nearby-feed" aria-labelledby="nearby-title">
      <h2 id="nearby-title">{zh ? '附近餐厅' : 'Nearby Venues'}</h2>
      <CatalogVenuesPage {...shared} user={user} review={review} setReview={setReview}
        homeCountryOnly={homeCountryOnly} setHomeCountryOnly={setHomeCountryOnly} />
    </section>
  </div>
}

function FixtureResults({ user, zh, discover }: Props) {
  const { result, profile, day, data, dataVersion } = useEligibility()
  const [local, setLocal] = useState<string[]>(discover?.restore?.cuisines ?? [])
  const cuisineIds = useMemo(() => cuisineOptions(data), [data, dataVersion])
  return <div className="home-feed discover-page">
    <HomeTabs active="discover" userId={user.id} zh={zh}>
      <CuisineFilter page="discover" zh={zh} options={cuisineIds} cuisines={local} setCuisines={setLocal} />
    </HomeTabs>
    <Discover active result={result} data={data} zh={zh} cuisines={local} profile={profile} day={day}
      userId={user.id} visit={discover} />
    <p id="nearby" className="scope" role="status">{zh ? '广州目录暂不可用，无法显示附近餐厅。' : 'Nearby venues are unavailable while the Guangzhou catalog is offline.'}</p>
  </div>
}
