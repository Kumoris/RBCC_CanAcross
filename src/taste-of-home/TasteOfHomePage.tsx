import { cuisineName } from '../matching/catalog'
import type { MatchingResult } from '../matching/types'
import type { Persona } from '../profile/persona'
import { ResultList, type Review } from '../ResultList'
import { RestaurantCard } from './RestaurantCard'
import { tasteOfHome } from './restaurantResults'
import './taste-of-home.css'

type Props = Review & {
  user: Persona
  result: MatchingResult
  zh: boolean
  cuisines: string[]
  mock: boolean
}

export function TasteOfHomePage({ user, result, zh, cuisines, ...view }: Props) {
  const browse = result.criteria.mode === 'browse'
  const filters = cuisines.map(id => cuisineName(id, zh))
  filters.unshift(user.homeCountry ? user.country : zh ? '全部地区' : 'All regions')
  return <ResultList {...view} zh={zh} browse={browse} filters={filters}
    matches={tasteOfHome(result, user.homeCountry, false, cuisines)}
    pending={tasteOfHome(result, user.homeCountry, true, cuisines)}
    empty={zh ? '该地区暂无收录' : 'No listings in this region'}
    render={item => <RestaurantCard key={item.restaurantId} item={item} zh={zh} browse={browse} userId={user.id} cuisines={cuisines} />} />
}
