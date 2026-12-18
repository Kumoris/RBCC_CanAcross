import { useMemo } from 'react'
import { HomeTabs } from '../HomeTabs'
import { CuisineFilter, type Filters } from '../CuisineFilter'
import type { MatchingResult } from '../matching'
import type { Persona } from '../profile/persona'
import { useListReview, type TasteList } from '../restaurant/navigation'
import { TasteData } from './TasteLayout'
import { TasteOfHomePage } from './TasteOfHomePage'

type Props = {
  user: Persona
  zh: boolean
  taste: Filters & { returnTo?: TasteList; allRegions?: boolean; setAllRegions?: (next: boolean) => void }
}

export function TasteOfHomeRoute(props: Props) {
  return <TasteData>{({ result }) => <Feed {...props} result={result} />}</TasteData>
}

function Feed({ user, zh, taste, result }: Props & { result: MatchingResult }) {
  const { cuisines, setCuisines, returnTo, allRegions = false, setAllRegions } = taste
  const restore = returnTo?.userId === user.id && returnTo.cuisines.join() === cuisines.join()
    && !!returnTo.allRegions === allRegions ? returnTo : undefined
  const [review, setReview] = useListReview(restore)
  const { options, mock } = useMemo(() => {
    const venues = [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]
    return {
      options: [...new Set(venues.flatMap(v => v.restaurant.cuisineTags ?? []))].sort(),
      mock: venues.some(v => v.restaurant.mock),
    }
  }, [result])

  return <div className="home-feed taste-of-home hometown-feed">
    <HomeTabs active="taste-of-home" userId={user.id} zh={zh}>
      <CuisineFilter page="taste" zh={zh} options={options} cuisines={cuisines} setCuisines={next => {
        setReview(undefined)
        setCuisines(next)
      }} />
    </HomeTabs>
    <TasteOfHomePage key={JSON.stringify([cuisines, allRegions, review])} user={user} result={result} zh={zh}
      mock={mock} cuisines={cuisines} review={review} setReview={setReview} restoreId={restore?.restaurantId}
      allRegions={allRegions} toggleRegion={() => { setReview(undefined); setAllRegions?.(!allRegions) }} />
  </div>
}
