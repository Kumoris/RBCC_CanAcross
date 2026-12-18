import { Settings, Store } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export type Review = { review: boolean; setReview: (next: boolean) => void }
type Props<T> = Review & {
  zh: boolean
  mock: boolean
  browse: boolean
  filters: string[]
  notice?: ReactNode
  matches: T[]
  pending: T[]
  empty: string
  limit?: number
  render: (item: T) => ReactNode
}

// Presentation only. Each page supplies its own lists and local state.
export function ResultList<T>({ zh, mock, browse, filters, notice, matches, pending, review, setReview, empty, render, limit }: Props<T>) {
  const t = (en: string, cn: string) => zh ? cn : en
  const showPending = review && pending.length > 0 && !browse
  const display = browse ? [...matches, ...pending] : showPending ? pending : matches
  return <section aria-live="polite">
    <div className="match-line">
      {browse ? <span>{t('Browsing without dietary checks', '仅浏览，尚未核对饮食要求')}</span> :
        <div className="status-picker">
          <button aria-pressed={!showPending} onClick={() => setReview(false)}>
            {t('Matches', '符合条件')} · {matches.length}
          </button>
          {!!pending.length && <button aria-pressed={showPending} onClick={() => setReview(true)}>
            {t('To confirm', '待核实')} · {pending.length}
          </button>}
        </div>}
      <Link to="/settings"><Settings size={15} />{t('Preferences', '修改偏好')}</Link>
    </div>
    <p className="scope">
      {filters.length > 0 && <strong>{filters.join(' / ')} · </strong>}
      {mock && t('Mock data for demos only. ', '模拟数据，仅供演示。')}
      {notice ?? t('Confirm details with staff.', '请与商家确认实际情况。')}
    </p>
    {display.length ? <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">{(limit ? display.slice(0, limit) : display).map(render)}</div> :
      <div className="empty-results">
        <Store size={25} />
        <h2>{browse ? empty : t('No matches for these requirements', '暂无符合全部条件的结果')}</h2>
        {!browse && pending.length > 0 && <button onClick={() => setReview(true)}>{t('See what needs confirmation', '查看待核实的原因')}</button>}
        <Link to="/settings">{t('Review preferences', '查看饮食偏好')}</Link>
      </div>}
  </section>
}
