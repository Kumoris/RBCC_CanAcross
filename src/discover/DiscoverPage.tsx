import { useState } from 'react'
import { ResultList } from '../ResultList'
import { BadgeCheck, ChevronDown, CircleCheck, CircleHelp, FileText, Sparkles, Store, Utensils } from 'lucide-react'
import confidenceLabels from '../data/confidence.json'
import { cuisineName } from '../matching/catalog'
import type { Catalog, MatchingResult } from '../matching/types'
import { dishKey, type DiscoverCandidate, type DiscoverFilter, type pendingDishes } from './adapter'
import type { Ranker } from './ranking'
import { useDiscover } from './useDiscover'
import './discover-page.css'

type DishPick = DiscoverCandidate | ReturnType<typeof pendingDishes>[number]

function DishCard({ item, zh, browse, familiar }: {
  item: DishPick; zh: boolean; browse: boolean; familiar: string[]
}) {
  const { dish, restaurant, confidence } = item
  const pending = item.status === 'NEEDS_CONFIRMATION'
  const checks = 'pendingChecks' in item ? [...item.pendingChecks, ...item.matchedRules] : item.matchedRules
  const comparison = !browse && !pending && dish.familiarComparisons?.find(c =>
    familiar.some(f => c.text.toLowerCase().includes(f)))?.text
  const Icon = confidence ? { merchant_confirmed: BadgeCheck, brand_disclosed: FileText, ai_inferred: Sparkles }[confidence] : FileText
  const source = confidence && (zh ? { merchant_confirmed: '餐厅提供', brand_disclosed: '品牌披露', ai_inferred: '推测配料' }[confidence]
    : confidenceLabels[confidence])
  return <article className="card" data-status={browse ? 'BROWSE' : item.status} data-venue={restaurant.id} data-dish={dish.id}>
    <div className="photo">
      {dish.image && <img src={dish.image} alt="" loading="lazy" />}
      {source && <span className={'badge ' + confidence}><Icon size={16} />{source}</span>}
    </div>
    <div className="info">
      <h2>{zh ? dish.nameZh : dish.nameEn}</h2>
      <p className="translation">{zh ? dish.nameEn : dish.nameZh}</p>
      <p className="meta"><Store size={16} />{zh ? restaurant.nameZh : restaurant.nameEn}</p>
      {comparison && <p className="comparison"><Sparkles size={15} />{comparison}</p>}
    </div>
    {browse ? <footer><Utensils size={16} />{zh ? '仅供浏览 · 未核对饮食要求' : 'Browsing · Dietary needs unchecked'}</footer>
      : <details>
        <summary>
          {pending ? <CircleHelp size={17} /> : <CircleCheck size={17} />}
          {pending ? zh ? checks[0].messageZh : checks[0].messageEn
            : zh ? '符合所选条件 · 查看依据' : 'Matches your filters · View checks'}
          <ChevronDown size={16} />
        </summary>
        <ul className="checks">
          {checks.map((r, i) => <li key={i}>{zh ? r.messageZh : r.messageEn}</li>)}
        </ul>
      </details>}
  </article>
}

type Props = {
  result: MatchingResult
  data: Catalog
  zh: boolean
  cuisines: string[]
  filter?: DiscoverFilter
  rank?: Ranker
}

export function DiscoverPage({ result, data, zh, cuisines, filter, rank }: Props) {
  const { matches, pending } = useDiscover(result, data, cuisines, { filter, rank })
  const [review, setReview] = useState(false)
  const browse = result.criteria.mode === 'browse'
  const familiar = result.criteria.preferences.familiar.map(label => label.split(' · ').at(-1)!.toLowerCase())
  return <ResultList<DishPick> zh={zh} browse={browse} review={review} setReview={setReview}
    mock={data.restaurants.some(r => r.mock)} filters={cuisines.map(id => cuisineName(id, zh))}
    matches={matches} pending={pending} empty={zh ? '暂无符合筛选条件的菜品' : 'No dishes for these filters'}
    render={item => <DishCard key={dishKey(item)} item={item} zh={zh} browse={browse} familiar={familiar} />} />
}
