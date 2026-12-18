import { useState } from 'react'
import { ArrowRight, SlidersHorizontal, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cuisineName } from '../matching/catalog'
import type { MatchingResult, RestaurantResult } from '../matching/types'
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
  const regionToggle = !mock && user.homeCountry && <button className="taste-region" onClick={toggleRegion}>
    {country ? zh ? '查看全部地区' : 'Show all regions' : zh ? '仅看家乡菜系' : 'Home cuisines only'}
  </button>
  const renderCard = (item: RestaurantResult) => <RestaurantCard key={item.restaurantId} item={item}
    zh={zh} browse={browse} userId={user.id} cuisines={cuisines} allRegions={allRegions} />
  const empty = zh ? '该地区暂无收录' : 'No listings in this region'

  return <>
    {browse ? <section aria-live="polite">
      <Link className="taste-setup" to="/settings">
        <SlidersHorizontal size={19} aria-hidden="true" />
        <span>{zh ? '尚未设置饮食要求，添加后可为你匹配合适的餐厅。'
          : 'Add your dietary preferences to find restaurants that suit your needs.'}</span>
        <strong>{zh ? '去设置' : 'Set preferences'} <ArrowRight size={16} aria-hidden="true" /></strong>
      </Link>
      <p className="scope">
        <strong>{filters.join(' / ')} · </strong>
        {mock ? (zh ? '模拟数据，仅供演示。' : 'Mock data for demos only.')
          : (zh ? '标准菜谱，未经门店核实。' : 'Standard recipes. Not verified by the restaurants.')}
        {regionToggle}
      </p>
      {visible.length ? <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
        {visible.slice(0, limit).map(renderCard)}
      </div> : <div className="empty-results"><Store size={25} aria-hidden="true" /><h2>{empty}</h2></div>}
    </section> : <ResultList zh={zh} mock={mock} browse={false} filters={filters}
      matches={matches} pending={pending} review={showPending} setReview={setReview} limit={limit}
      empty={empty} render={renderCard} notice={mock ? undefined : <>
        {zh ? '按标准菜谱匹配，未经门店核实。' : 'Based on standard recipes. Not verified by the restaurants.'}
        {!!result.criteria.allergens.length && (zh ? '请确认过敏原及交叉接触风险。' : ' Confirm allergens and cross-contact with staff.')}
        {regionToggle}
      </>} />}
    {limit < visible.length && <button className="taste-more" onClick={() => setLimit(limit + pageSize)}>
      {zh ? '加载更多餐厅' : 'More restaurants'} · {limit} / {visible.length}
    </button>}
  </>
}
