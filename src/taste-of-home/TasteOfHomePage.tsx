import { lazy, useMemo, useState } from 'react'
import { ArrowRight, SlidersHorizontal, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cuisineName } from '../matching/catalog'
import type { TasteMatches } from './dining'
import type { Persona } from '../profile/persona'
import { ResultList } from '../ResultList'
import { RestaurantCard } from './RestaurantCard'
import { BranchGroupCard } from './BranchGroupCard'
import { groupBranches, tasteSections, type BranchGroup } from './restaurantResults'
import './taste-of-home.css'

type Props = {
  user: Persona
  result: TasteMatches
  zh: boolean
  cuisines: string[]
  mock: boolean
  review?: boolean
  setReview: (next: boolean) => void
  restoreId?: string
  clearCuisines?: () => void
}

const pageSize = 24
const DiningDirectory = lazy(() => import('./DiningDirectory').then(m => ({ default: m.DiningDirectory })))

export function TasteOfHomePage({ user, result, zh, cuisines, mock, review, setReview, restoreId,
  clearCuisines }: Props) {
  const browse = result.criteria.mode === 'browse'
  const filters = cuisines.map(id => cuisineName(id, zh))
  const { matches, pending, featured, alternatives } = useMemo(() => {
    const sections = tasteSections(result, user.homeCountry, cuisines)
    const rows = result.dining ? sections.alternatives
      : browse ? [...sections.matches, ...sections.pending] : sections.matches
    return { ...sections,
      matches: groupBranches(rows),
      pending: browse ? [] : groupBranches(sections.pending),
    }
  }, [result, user.homeCountry, cuisines, browse])
  if (!mock) filters.unshift(zh ? '广州全市' : 'All Guangzhou')
  const type = result.criteria.requiredVenueType
  if (type) filters.push(type === 'vegan' ? zh ? '整店纯素' : 'Vegan only' : zh ? '整店素食' : 'Vegetarian only')
  const showPending = !browse && !!pending.length && (review ?? !matches.length)
  const visible = showPending ? pending : matches
  // The target may be a non-leading branch. Mount its page and disclosure
  // before useListReview restores focus and the original scroll position.
  const [restoreIndex] = useState(() => restoreId
    ? visible.findIndex(group => group.branches.some(item => item.restaurantId === restoreId)) : -1)
  const [limit, setLimit] = useState(pageSize * (1 + Math.floor(Math.max(0, restoreIndex) / pageSize)))
  const cardProps = { zh, browse, userId: user.id, cuisines }
  const renderCard = (group: BranchGroup) => {
    const first = group.branches[0]
    return group.branches.length === 1
      ? <RestaurantCard key={first.restaurantId} item={first} {...cardProps} showEvidence />
      : <BranchGroupCard key={first.restaurantId} group={group} restoreId={restoreId} {...cardProps} />
  }
  const more = limit < visible.length && <button className="taste-more" onClick={() => setLimit(limit + pageSize)}>
    {zh ? '加载更多餐厅' : 'More restaurants'} · {limit} / {visible.length}{zh ? ' 组' : ' groups'}
  </button>
  const grid = () => <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
    {visible.slice(0, limit).map(renderCard)}
  </div>
  const hasAllergies = !!result.criteria.allergens.length
  if (result.dining) {
    return <DiningDirectory items={featured} scope={result.dining} {...cardProps} clearCuisines={clearCuisines}
      alternativeCount={alternatives.length} restoreAlternative={restoreIndex >= 0} hasAllergies={hasAllergies}
      renderAlternatives={() => <>{grid()}{more}</>} />
  }
  const empty = zh ? '暂无符合筛选条件的餐厅' : 'No restaurants match these filters'
  const recipeNote = zh ? '菜品依据参考菜谱，未经门店核实。' : 'Based on reference recipes. Not verified by the restaurants.'
  const clearFilter = !visible.length && !!cuisines.length && clearCuisines &&
    <button className="taste-clear-cuisines" onClick={clearCuisines}>{zh ? '清除菜系筛选' : 'Clear cuisine filters'}</button>

  return <>
    {browse ? <section aria-live="polite">
      <Link className="taste-setup" to="/settings">
        <SlidersHorizontal size={19} aria-hidden="true" />
        <span>{zh ? '尚未设置饮食要求，添加后可为你匹配合适的餐厅。'
          : 'Add your dietary preferences to find restaurants that suit your needs.'}</span>
        <strong>{zh ? '去设置' : 'Set preferences'} <ArrowRight size={16} aria-hidden="true" /></strong>
      </Link>
      <p className="scope">
        {!!filters.length && <strong>{filters.join(' / ')} · </strong>}
        {mock ? (zh ? '模拟数据，仅供演示。' : 'Mock data for demos only.') : recipeNote}
        {clearFilter}
      </p>
      {visible.length ? grid() : <div className="empty-results"><Store size={25} aria-hidden="true" /><h2>{empty}</h2></div>}
    </section> : <ResultList zh={zh} mock={mock} browse={false} filters={filters}
      matches={matches} pending={pending} review={showPending} setReview={setReview} limit={limit}
      empty={empty} render={renderCard} notice={mock ? undefined : <>
        {result.criteria.mode === 'unrestricted' && (zh ? '已选择无饮食限制。' : 'No restrictions selected. ')}
        {showPending
          ? zh ? '以下门店尚未确认符合要求。' : 'These restaurants still need confirmation.'
          : recipeNote}
        {hasAllergies && (zh ? '请确认过敏原及交叉接触风险。' : ' Confirm allergens and cross-contact with staff.')}
        {clearFilter}
      </>} />}
    {more}
  </>
}
