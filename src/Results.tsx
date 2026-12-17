import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'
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
}

// This shell owns the tabs, never either page's candidate list. Keep the
// Discover selection across tab switches, scoped to this user's home visit.
export function Results({ user, zh, tab, setTab, taste, discover }: Props) {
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
