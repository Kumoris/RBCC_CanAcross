import { SaveButton } from '../saved/useSavedDishes'
import { useRef, useState } from 'react'
import { ChevronDown, ChevronRight, ClipboardList, Search, X } from 'lucide-react'
import type { DishDetailRecord, PublishedVenueResponse, TasteTags, VenueDetailResponse } from '../api/catalogApi'
import { Photo, statusIcon, statusName } from '../restaurant/presentation'

const previewSize = 6
const groups = ['all', 'MATCHED', 'NEEDS_CONFIRMATION', 'EXCLUDED'] as const
type Group = typeof groups[number]
type Props = {
  detail: VenueDetailResponse | PublishedVenueResponse
  zh: boolean
  onSelect: (dish: DishDetailRecord) => void
}

export type MenuRow = Pick<DishDetailRecord, 'dishId' | 'nameEn' | 'nameZh' | 'status'> & {
  image?: string
  venueId?: string
  price?: string | number
  description: string
  statusLabel?: string
  reason?: string
  select: () => void
}

export function tasteDescription(taste: TasteTags, zh: boolean) {
  const tags = zh
    ? [taste.intensityZh, ...taste.flavorPreferencesZh, taste.spicinessZh]
    : [taste.intensityEn, ...taste.flavorPreferencesEn, taste.spicinessEn]
  return tags.filter(Boolean).join(' · ')
}

export function menuResults<T extends Pick<MenuRow, 'nameEn' | 'nameZh' | 'status'>>(dishes: T[], query: string, group: Group, expanded: boolean) {
  const term = query.trim().toLowerCase()
  // Searching always spans the restaurant. Clearing restores the previous group and preview.
  const results = term
    ? dishes.filter(d => d.nameEn?.toLowerCase().includes(term) || d.nameZh?.includes(term))
    : group === 'all' ? dishes : dishes.filter(d => d.status === group)
  const canExpand = !term && results.length > previewSize
  return {
    count: results.length, canExpand,
    visible: canExpand && !expanded ? results.slice(0, previewSize) : results,
  }
}

function MenuItem({ dish, zh, restricted }: { dish: MenuRow; zh: boolean; restricted: boolean }) {
  const { nameEn, nameZh, status } = dish
  const Icon = statusIcon[status]
  return (
    <div className="venue-dish" data-item={dish.dishId} data-match={status}>
      <button className="open-dish" aria-label={zh ? nameZh || nameEn : nameEn || nameZh} aria-haspopup="dialog" onClick={dish.select} />
      <span className="venue-thumb"><Photo src={dish.image} food />
        <SaveButton dishId={dish.dishId} venueId={dish.venueId} name={nameEn || nameZh} />
      </span>
      <span className="venue-dish-copy">
        <strong>{zh ? nameZh || nameEn : nameEn || nameZh}{dish.price && <span> · {dish.price}</span>}</strong>
        {nameEn && nameZh && nameEn !== nameZh && <span lang={zh ? 'en' : 'zh-CN'}>{zh ? nameEn : nameZh}</span>}
        {dish.description && <span className="venue-taste">{dish.description}</span>}
        {restricted && <span className="venue-check">
          <Icon size={16} aria-hidden="true" />
          <span>
            <b>{dish.statusLabel ?? statusName(status, zh)}</b>
            {dish.reason && ' · ' + dish.reason}
          </span>
        </span>}
      </span>
      <ChevronRight size={19} aria-hidden="true" />
    </div>
  )
}

export function CatalogVenueMenu({ detail, zh, onSelect }: Props) {
  const dishes = detail.dishes.map(dish => {
    const reason = dish.conflicts[0] ?? dish.pendingChecks[0]
    const merchant = dish.source === 'merchant'
    return {
      dishId: dish.dishId, venueId: detail.venue.venueId, nameEn: dish.nameEn, nameZh: dish.nameZh, status: dish.status,
      price: dish.dishPriceRmb == null ? undefined : '¥' + dish.dishPriceRmb.toFixed(2),
      image: dish.dishImage ?? undefined,
      description: merchant ? dish.merchantFacts?.ingredients?.status === 'confirmed' ? dish.merchantFacts.ingredients.value : ''
        : tasteDescription(dish.tasteTags, zh),
      reason: merchant && dish.status === 'MATCHED' ? (zh ? '已核实信息未见冲突' : 'No conflict in verified facts')
        : dish.status === 'MATCHED'
        ? (zh ? '参考配方符合要求，点单前请向门店核实。' : 'Based on the usual recipe. Confirm with staff.')
        : zh ? reason?.messageZh : reason?.messageEn,
      select: () => onSelect(dish),
    }
  })
  return <DesktopMenu dishes={dishes} zh={zh} restricted={detail.criteria.mode === 'restricted'}
    notice={'source' in detail && detail.source==='merchant' ? (zh?'商家发布 · 价格按份显示':'Published by the restaurant · Prices per serving') : undefined}/>
}

export function DesktopMenu({ dishes, zh, restricted, notice }: {
  dishes: MenuRow[]
  zh: boolean
  restricted: boolean
  notice?: string
}) {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [group, setGroup] = useState<Group>('all')
  const input = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const searching = !!query.trim()
  const { visible, count, canExpand } = menuResults(dishes, query, restricted ? group : 'all', expanded)
  const searchLabel = zh ? '搜索本店菜单' : 'Search this menu'
  const total = dishes.length
  const note = searching || (restricted && group !== 'all')
    ? zh ? `共 ${total} 道菜，找到 ${count} 道` : `${count} of ${total} dishes`
    : zh ? `已收录 ${total} 道菜，实际供应以门店为准。`
      : `${total === 1 ? '1 dish' : total + ' dishes'} in our database. Availability may vary.`

  return (
    <section className="venue-menu" aria-labelledby="venue-menu-title">
      <div className="venue-menu-header">
        <div>
          <h2 id="venue-menu-title">{zh ? `菜单（${total}）` : `Menu (${total})`}</h2>
          {total > 0 && <p role="status">{notice && !searching && group === 'all' ? notice : note}</p>}
        </div>
        {total > 0 && <div className="venue-search" role="search" aria-label={searchLabel}>
          <Search size={19} aria-hidden="true" />
          <input ref={input} type="search" value={query} aria-label={searchLabel} placeholder={searchLabel}
            onChange={event => setQuery(event.target.value)} />
          {query && <button type="button" aria-label={zh ? '清空搜索' : 'Clear menu search'}
            onClick={() => { setQuery(''); input.current?.focus() }}><X size={18} /></button>}
        </div>}
      </div>

      {restricted && total > 0 && !searching && (
        <div className="venue-groups" role="group" aria-label={zh ? '按匹配状态查看菜品' : 'Filter dishes by match'}>
          {groups.map(option => (
            <button type="button" key={option} aria-pressed={group === option}
              onClick={() => { setGroup(option); setExpanded(false) }}>
              {option === 'all' ? (zh ? '全部' : 'All') : statusName(option, zh)}
              <span>{option === 'all' ? total : dishes.filter(d => d.status === option).length}</span>
            </button>
          ))}
        </div>
      )}

      {count === 0 && <p className="venue-empty">
        <ClipboardList size={20} />
        {!total ? (zh ? '暂未收录这家店的菜品。' : 'We don’t have any dishes listed for this restaurant yet.')
          : searching ? (zh ? '未找到相关菜品，请尝试其他菜名。' : 'No dishes found. Try another dish name.')
            : (zh ? '该分组下暂无菜品。' : 'No dishes in this group.')}
      </p>}
      <div className="venue-grid" id="venue-dishes" ref={grid}>
        {visible.map(dish => <MenuItem key={dish.dishId} dish={dish} restricted={restricted} zh={zh} />)}
      </div>
      {canExpand && <button type="button" className="venue-outline venue-expand" aria-expanded={expanded}
        aria-controls="venue-dishes" onClick={event => {
          const control = event.currentTarget
          setExpanded(!expanded)
          requestAnimationFrame(() => {
            const target = expanded ? control : grid.current?.querySelectorAll<HTMLButtonElement>('.open-dish')[previewSize]
            target?.focus({ preventScroll: true })
            target?.scrollIntoView({ block: 'nearest' })
          })
        }}>
        {expanded ? (zh ? '收起菜单' : 'Show less') : (zh ? `显示全部 ${count} 道菜` : `Show all ${count} dishes`)}
        <ChevronDown size={18} aria-hidden="true" />
      </button>}
    </section>
  )
}
