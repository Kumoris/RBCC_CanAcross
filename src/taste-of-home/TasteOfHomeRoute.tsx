import { Suspense, useMemo } from 'react'
import { HomeTabs } from '../HomeTabs'
import { CuisineFilter, type Filters } from '../CuisineFilter'
import type { TasteMatches } from './dining'
import type { Persona } from '../profile/persona'
import { useListReview, type TasteList } from '../restaurant/navigation'
import { TasteData } from './TasteLayout'
import { TasteOfHomePage } from './TasteOfHomePage'

type Props = {
  user: Persona
  zh: boolean
  taste: Filters & { returnTo?: TasteList }
}

export function TasteOfHomeRoute(props: Props) {
  // Mount the list restoration effect together with the lazy directory, never its loading state.
  return <Suspense fallback={<p className="taste-loading" role="status">
    {props.zh ? '正在加载餐厅…' : 'Loading restaurants…'}
  </p>}>
    <TasteData>{({ result }) => <Feed {...props} result={result} />}</TasteData>
  </Suspense>
}

function Feed({ user, zh, taste, result }: Props & { result: TasteMatches }) {
  const { cuisines, setCuisines, returnTo } = taste
  const restore = returnTo?.userId === user.id && returnTo.cuisines.join() === cuisines.join() ? returnTo : undefined
  const [review, setReview] = useListReview(restore)
  function filter(next: string[]) {
    setReview(undefined)
    setCuisines(next)
  }
  const { options, mock } = useMemo(() => {
    const venues = [...result.matchedRestaurants, ...result.pendingRestaurants, ...result.excludedRestaurants]
    return {
      options: [...new Set(venues.flatMap(v => v.restaurant.cuisineTags ?? []))].sort(),
      mock: venues.some(v => v.restaurant.mock),
    }
  }, [result])

  return <div className="home-feed taste-of-home hometown-feed">
    <HomeTabs active="taste-of-home" userId={user.id} zh={zh}>
      <CuisineFilter page="taste" zh={zh} options={options} cuisines={cuisines} setCuisines={filter} />
    </HomeTabs>
    <TasteOfHomePage key={JSON.stringify([cuisines, review])} user={user} result={result} zh={zh}
      mock={mock} cuisines={cuisines} review={review} restoreId={restore?.restaurantId}
      setReview={setReview} clearCuisines={() => filter([])} />
  </div>
}
