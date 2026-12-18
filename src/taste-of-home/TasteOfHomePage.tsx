import { useState } from 'react'
import { cuisineName } from '../matching/catalog'
import type { MatchingResult } from '../matching/types'
import type { Persona } from '../profile/persona'
import { ResultList } from '../ResultList'
import { RestaurantCard } from './RestaurantCard'
import { tasteOfHome } from './restaurantResults'
import './taste-of-home.css'

type Props = {
  user: Persona
  result: MatchingResult
  zh: boolean
  cuisines: string[]
  mock: boolean
  review?: boolean
  setReview: (next: boolean) => void
  restoreId?: string
  allRegions: boolean
  toggleRegion: () => void
}

const pageSize = 24

export function TasteOfHomePage({ user, result, zh, cuisines, mock, review, setReview, restoreId, allRegions, toggleRegion }: Props) {
  const browse = result.criteria.mode === 'browse'
  const country = allRegions ? '' : user.homeCountry
  const filters = cuisines.map(id => cuisineName(id, zh))
  filters.unshift(country ? user.country : zh ? '全部地区' : 'All regions')
  const matches = tasteOfHome(result, country, false, cuisines)
  const pending = tasteOfHome(result, country, true, cuisines)
  const showPending = !browse && !!pending.length && (review ?? !matches.length)
  const visible = browse ? [...matches, ...pending] : showPending ? pending : matches
  const [limit, setLimit] = useState(() => {
    const index = visible.findIndex(item => item.restaurantId === restoreId)
    return pageSize * (1 + Math.floor(Math.max(0, index) / pageSize))
  })
  const notice = mock ? undefined : <>
    {zh ? '按标准菜谱匹配，未经门店核实。' : 'Based on standard recipes. Not verified by the restaurants.'}
    {!!result.criteria.allergens.length && (zh ? '请确认过敏原及交叉接触风险。' : ' Confirm allergens and cross-contact with staff.')}
    {user.homeCountry && <button className="taste-region" onClick={toggleRegion}>
      {country ? zh ? '查看全部地区' : 'Show all regions' : zh ? '仅看家乡菜系' : 'Home cuisines only'}
    </button>}
  </>
  return <>
    <ResultList zh={zh} mock={mock} browse={browse} filters={filters} notice={notice}
      matches={matches} pending={pending} review={showPending} setReview={setReview} limit={limit}
      empty={zh ? '该地区暂无收录' : 'No listings in this region'}
      render={item => <RestaurantCard key={item.restaurantId} item={item} zh={zh} browse={browse}
        userId={user.id} cuisines={cuisines} allRegions={allRegions} />} />
    {limit < visible.length && <button className="taste-more" onClick={() => setLimit(limit + pageSize)}>
      {zh ? '加载更多餐厅' : 'More restaurants'} · {limit} / {visible.length}
    </button>}
  </>
}
