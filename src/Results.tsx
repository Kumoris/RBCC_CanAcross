import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, ChevronRight, CircleHelp, MapPin, Settings, SlidersHorizontal,
  Store, Utensils, X } from 'lucide-react'
import { catalog, tasteOfHome } from './lib/guide'
import { cuisineName, normalizeKey } from './matching/catalog'
import type { MatchingResult, RestaurantResult } from './matching'
import type { Persona } from './profile/persona'
import { useListReview, useOpenRestaurant, type TasteList } from './restaurant/navigation'
import { Photo, restaurantName, venueMeta } from './restaurant/presentation'

const cuisineIds = [...new Set(catalog.restaurants.flatMap(r => r.cuisineTags ?? []).map(normalizeKey).filter(Boolean))].sort()

export type Filters = { cuisines: string[]; setCuisines: (next: string[]) => void }
export function CuisineFilter({ cuisines, setCuisines, zh }: Filters & { zh: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button className="filters ml-auto" aria-label={zh ? '筛选菜系' : 'Filter cuisines'}
      onClick={() => dialog.current?.showModal()}>
      <SlidersHorizontal size={17} /><span className="hidden sm:inline">{zh ? '菜系' : 'Cuisines'}</span>
      {!!cuisines.length && <strong>{cuisines.length}</strong>}
    </button>
    <dialog className="profile-modal" ref={dialog} aria-labelledby="filter-heading"
      onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
      <form method="dialog">
        <div className="edit-top">
          <h2 id="filter-heading">{zh ? '本次浏览的菜系' : 'Cuisines for this visit'}</h2>
          <button aria-label={zh ? '关闭' : 'Close'}><X size={20} /></button>
        </div>
        <div className="edit-body">
          <div className="pick-list">
            {cuisineIds.map(id => <button type="button" key={id} aria-pressed={cuisines.includes(id)}
              onClick={() => setCuisines(cuisines.includes(id) ? cuisines.filter(v => v !== id) : [...cuisines, id])}>
              {cuisineName(id, zh)}
            </button>)}
          </div>
          <p>{zh ? '选中任一菜系即可。此筛选仅用于家乡味道。' :
            'Any selected cuisine can match. This filter applies to Taste of Home.'}</p>
        </div>
        <div className="edit-actions">
          <button type="button" onClick={() => setCuisines([])}>{zh ? '不限菜系' : 'All cuisines'}</button>
          <button type="submit">{zh ? '查看结果' : 'Show results'}</button>
        </div>
      </form>
    </dialog>
  </>
}

type Presentation = { zh: boolean; browse: boolean }
function RestaurantCard({ item, zh, browse, userId, cuisines }: Presentation & {
  item: RestaurantResult; userId: string; cuisines: string[]
}) {
  const { restaurant: r, matchedDishCount: count } = item
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const link = useOpenRestaurant(r.id, userId, cuisines, pending)
  const meta = venueMeta(r, zh)
  const label = browse ? zh ? '查看餐厅' : 'View restaurant' : pending ? zh ? '部分信息需要核实' : 'Confirmation needed'
    : zh ? count + ' 道菜符合条件' : count + (count === 1 ? ' matching dish' : ' matching dishes')
  const certs = item.matchedRules.filter(rule => rule.ruleType === 'certification')
    .map(rule => rule.ruleId === 'HALAL_CERTIFICATION' ? zh ? '清真' : 'Halal' : zh ? '犹太洁食' : 'Kosher')
  return <a {...link} className="card restaurant" data-status={browse ? 'BROWSE' : item.status} data-venue={r.id}>
    <div className="photo">
      <Photo src={r.image} />
      {!!certs.length && <span className="badge"><BadgeCheck size={16} />{certs.join(' · ')}</span>}
    </div>
    <div className="info">
      <h2>{restaurantName(r, zh)} {r.mock && <span className="demo">Mock</span>}</h2>
      <p className="translation">{restaurantName(r, !zh)}</p>
      {!!meta.length && <p className="meta">{r.district && <MapPin size={16} />}{meta.join(' · ')}</p>}
    </div>
    <footer>{pending ? <CircleHelp size={17} /> : <Utensils size={17} />}
      {item.dishes.length ? label : zh ? '暂无菜单资料' : 'Menu unavailable'}<ChevronRight size={17} />
    </footer>
  </a>
}

type ResultProps = { result: MatchingResult; user: Persona; zh: boolean; returnTo?: TasteList }
export function Results({ result, user, zh, returnTo }: ResultProps) {
  const restore = user.id === returnTo?.userId &&
    returnTo.cuisines.join() === result.criteria.requiredCuisines.join() ? returnTo : undefined
  const [review, setReview] = useListReview(restore)
  const t = (en: string, cn: string) => zh ? cn : en
  const browse = result.criteria.mode === 'browse'
  const places = (pending: boolean) => browse
    ? [...tasteOfHome(result, user.homeCountry), ...tasteOfHome(result, user.homeCountry, true)]
    : tasteOfHome(result, user.homeCountry, pending)
  const lists = (pending: boolean) => places(pending).map(item => <RestaurantCard key={item.restaurantId} {...{ item, zh, browse }} userId={user.id} cuisines={result.criteria.requiredCuisines} />)
  const normal = lists(browse)
  const pending = browse ? [] : lists(true)
  const display = review && pending.length ? pending : normal
  const filters = result.criteria.requiredCuisines.map(id => cuisineName(id, zh))
  filters.unshift(user.homeCountry ? user.country : t('All regions', '全部地区'))
  return <section aria-live="polite">
    <div className="match-line">
      {browse ? <span>{t('Browsing without dietary checks', '仅浏览，尚未核对饮食要求')}</span> :
        <div className="status-picker">
          <button aria-pressed={display === normal} onClick={() => setReview(false)}>
            {t('Matches', '符合条件')} · {normal.length}
          </button>
          {!!pending.length && <button aria-pressed={display === pending} onClick={() => setReview(true)}>
            {t('To confirm', '待核实')} · {pending.length}
          </button>}
        </div>}
      <Link to="/settings"><Settings size={15} />{t('Preferences', '修改偏好')}</Link>
    </div>
    <p className="scope">
      {filters.length > 0 && <strong>{filters.join(' / ')} · </strong>}
      {catalog.restaurants.some(r => r.mock) && t('Mock data for demos only. ', '模拟数据，仅供演示。')}
      {t('Confirm details with staff.', '请与商家确认实际情况。')}
    </p>
    {display.length ? <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">{display}</div> :
      <div className="empty-results">
        <Store size={25} />
        <h2>{browse ? t('No listings in this region', '该地区暂无收录')
          : t('No matches for these requirements', '暂无符合全部条件的结果')}</h2>
        {pending.length > 0 && <button onClick={() => setReview(true)}>{t('See what needs confirmation', '查看待核实的原因')}</button>}
        <Link to="/settings">{t('Review preferences', '查看饮食偏好')}</Link>
      </div>}
  </section>
}
