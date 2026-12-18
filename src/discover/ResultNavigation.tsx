import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type Props<Sort extends string> = {
  children?: ReactNode
  zh: boolean
  browse: boolean
  counts?: { matched: number; pending: number }
  pending: boolean
  setPending: (pending: boolean) => void
  sortBy: 'distance' | Sort
  alternate: Sort
  setSortBy: (sort: 'distance' | Sort) => void
}

export function ResultNavigation<Sort extends 'venue_count' | 'dish_count'>({
  children, zh, browse, counts, pending, setPending, sortBy, alternate, setSortBy,
}: Props<Sort>) {
  const matched = counts?.matched ?? '–'
  return <div className="fit-result-row">
    <div className="fit-tabs" role="group" aria-label={zh ? '匹配状态' : 'Match status'} aria-live="polite">
      {browse ? <span>{zh ? '仅浏览' : 'Browsing'} ({matched})</span> : <>
        <button aria-pressed={!pending} onClick={() => setPending(false)}>
          {zh ? '符合条件' : 'Matches'} ({matched})
        </button>
        <button aria-pressed={pending} disabled={!counts?.pending && !pending} onClick={() => setPending(true)}>
          {zh ? '待核实' : 'Needs confirmation'} ({counts?.pending ?? '–'})
        </button>
      </>}
    </div>
    {children}
    <ResultSort zh={zh} alternate={alternate} sortBy={sortBy} setSortBy={setSortBy} />
  </div>
}

export function ResultSort<Sort extends 'venue_count' | 'dish_count'>({
  zh, sortBy, alternate, setSortBy,
}: Pick<Props<Sort>, 'zh' | 'sortBy' | 'alternate' | 'setSortBy'>) {
  const dishes = alternate === 'venue_count'
  const nearest = zh ? '距离最近' : 'Nearest'
  const other = dishes ? (zh ? '在售餐厅最多' : 'Most venues') : (zh ? '已收录菜品最多' : 'Most dishes')
  const sortLabel = dishes ? (zh ? '菜品排序方式' : 'Sort dishes') : (zh ? '餐厅排序方式' : 'Sort restaurants')
  return <label className="fit-sort">
    <span>{zh ? '排序方式' : 'Sort by:'}</span>
    <strong>{sortBy === 'distance' ? nearest : other}</strong>
    <ChevronDown size={16} />
    <select aria-label={sortLabel} value={sortBy}
      onChange={e => setSortBy(e.target.value === alternate ? alternate : 'distance')}>
      <option value="distance">{nearest}</option>
      <option value={alternate}>{other}</option>
    </select>
  </label>
}
