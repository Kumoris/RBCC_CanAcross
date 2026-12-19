import { SaveButton } from '../saved/useSavedDishes'
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, MapPin, Star, Utensils, X } from 'lucide-react'
import type { DishDetailRecord, DishDetailResponse, VenueSummary } from '../api/catalogApi'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import { Photo } from '../restaurant/presentation'
import { DietaryCompatibility, RecipeDetails } from './DishDietaryDetails'
import { ResultSort } from './ResultNavigation'

type VenueProps = {
  zh: boolean
  openVenue: (venue: VenueSummary) => void
}
type Props = VenueProps & {
  dish?: DishDetailRecord
  venueId?: string
  detail: DishDetailResponse | null
  photo?: string
  browse: boolean
  close: () => void
  error: string
  actionSlot?: ReactNode
}

function DishOverview({ dish, zh, photo, title, listing, venueId }: { venueId?: string; listing: boolean; dish: DishDetailRecord; zh: boolean; photo?: string; title: string }) {
  const translation = zh ? dish.nameEn : dish.nameZh
  const taste = dish.tasteTags
  const score = taste.factors?.composite_score ?? taste.compositeScore
  const description = zh ? dish.flavorBridgeNotesZh || dish.flavorBridgeNotes : dish.flavorBridgeNotes
  return <section className="dish-overview">
    <div className="dish-picture">
      <Photo src={photo} food />
      <SaveButton dishId={dish.dishId} venueId={venueId} name={dish.nameEn || dish.nameZh} />
    </div>
    <div>
      <h2 id={listing ? undefined : 'rd-dish-title'}>{title}</h2>
      {translation && translation !== title && <p lang={zh ? 'en' : 'zh'}>{translation}</p>}
      {zh && dish.aliases.length > 1 && <p>常见别名：{dish.aliases.slice(0, 4).join('、')}</p>}
      <div className="dish-flavours">
        <span className="dish-intensity">
          {zh ? '口味' + taste.intensityZh : taste.intensityEn + ' Intensity'}
          {score != null && ' ' + score.toFixed(1) + '/10'}
        </span>
        {(zh ? taste.flavorPreferencesZh : taste.flavorPreferencesEn).map(label => <span key={label}>{label}</span>)}
        <span className={taste.spiciness}>{zh ? taste.spicinessZh : taste.spicinessEn}</span>
      </div>
      {description && <p className="dish-notes">{description}</p>}
    </div>
  </section>
}

const districtNames: Record<string, string> = {
  天河区: 'Tianhe', 越秀区: 'Yuexiu', 荔湾区: 'Liwan', 海珠区: 'Haizhu', 番禺区: 'Panyu',
  白云区: 'Baiyun', 南沙区: 'Nansha', 黄埔区: 'Huangpu', 花都区: 'Huadu', 从化区: 'Conghua', 增城区: 'Zengcheng',
}

function RestaurantRow({ venue, zh, openVenue, preview }: VenueProps & { venue: VenueSummary; preview?: boolean }) {
  const name = zh ? venue.nameZh : venue.nameEn || venue.nameZh
  const branch = name.match(/^(.+?)\s*[（(]([^()（）]+)[）)]$/)
  const distance = formatDistance(venue.distanceMeters, zh)
  const area = !zh && districtNames[venue.district]
    ? districtNames[venue.district] + ' District' : venue.district || venue.businessArea
  return <button type="button" className="dish-restaurant-row" onClick={() => openVenue(venue)}>
    <span>
      <strong>{branch?.[1] || name}</strong>
      {branch && <span className="dish-branch">{branch[2]}</span>}
      <span className="dish-restaurant-meta">
        {preview && distance && <span>{distance}</span>}
        {area && <span>{area}</span>}
        {Number.isFinite(venue.priceRmb) && venue.priceRmb > 0 &&
          <span>¥{Math.round(venue.priceRmb)}/{zh ? '人' : 'person'}</span>}
        {Number.isFinite(venue.rating) && venue.rating > 0 && <span>
          <Star aria-hidden="true" size={14} fill="currentColor" />
          <span className="sr-only">{zh ? '评分' : 'Rating '}</span>{venue.rating.toFixed(1)}
        </span>}
      </span>
    </span>
    {!preview && distance && <span className="dish-distance">{distance}</span>}
    <ChevronRight size={19} aria-hidden="true" />
  </button>
}

function RestaurantList({ venues, count, zh, openVenue }: VenueProps & { venues: VenueSummary[]; count: string }) {
  const [sort, setSort] = useState<'distance' | 'dish_count'>('distance')
  // The service already orders by distance and venue ID, including city-wide fallback.
  const rows = sort === 'distance' ? venues : [...venues].sort((a, b) =>
    b.totalDishCount - a.totalDishCount || b.matchedDishCount - a.matchedDishCount)
  return <div className="dish-list">
    <div className="dish-list-tools">
      <span>{count}</span>
      <ResultSort zh={zh} sortBy={sort} alternate="dish_count" setSortBy={setSort} />
    </div>
    <ul>{rows.map(venue => <li key={venue.venueId}>
      <RestaurantRow venue={venue} zh={zh} openVenue={openVenue} />
    </li>)}</ul>
  </div>
}

function cycleFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab' || event.defaultPrevented) return
  if (event.target instanceof Element && event.target.closest('dialog') !== event.currentTarget.closest('dialog')) return
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, select:enabled, a[href]')]
    .filter(element => element.getClientRects().length)
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target.focus()
  }
}

export default function DesktopDishDetails({ dish, venueId, detail, photo, zh, browse, openVenue, close, actionSlot, error }: Props) {
  const { location } = useUserLocation()
  // Keep long lists within the current frame, but let short lists fit their content.
  const [listMaxHeight, setListMaxHeight] = useState<number>()
  const listing = listMaxHeight !== undefined
  const frame = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const viewAll = useRef<HTMLButtonElement>(null)
  const savedScroll = useRef<number | undefined>(undefined)
  const title = dish && (zh ? dish.nameZh || dish.nameEn : dish.nameEn || dish.nameZh)
  const venues = detail?.nearbyVenues ?? []
  const total = venues.length
  const count = zh ? `${total} 家餐厅` : `${total} ${total === 1 ? 'restaurant' : 'restaurants'}`
  const place = zh ? location.labelZh : location.labelEn || location.labelZh
  const summary = [
    place && (zh ? place + '附近' : 'Near ' + place),
    detail?.servingCounts.showingFallbackCityWide && (zh ? '范围内无结果，展示全市餐厅' : 'None within range · Showing citywide results'),
    zh ? '按距离从近到远' : 'Nearest first',
  ].filter(Boolean).join(' · ')

  useLayoutEffect(() => {
    if (!scroll.current || savedScroll.current === undefined) return
    scroll.current.scrollTop = listing ? 0 : savedScroll.current
    const target = listing ? heading.current : viewAll.current
    target?.focus({ preventScroll: true })
  }, [listing])

  return <div className="dish-window" ref={frame} onKeyDown={cycleFocus}
    style={{ maxHeight: listing ? `min(88vh, ${listMaxHeight}px)` : undefined }}>
    <div className="dish-top">
      {listing ? <>
        <button type="button" aria-label={zh ? '返回菜品详情' : 'Back to dish details'} onClick={() => setListMaxHeight(undefined)}>
          <ArrowLeft size={21} aria-hidden="true" />
        </button>
        <div>
          <h2 id="rd-dish-title" ref={heading} tabIndex={-1}>{zh ? '供应这道菜的餐厅' : 'Restaurants serving this dish'}</h2>
          <p>{title}</p>
        </div>
      </> : <div className="dish-kicker">
        <Utensils size={17} aria-hidden="true" />{zh ? '菜品详情' : 'Dish details'}
      </div>}
      <button type="button" className="dish-close" autoFocus aria-label={zh ? '关闭' : 'Close'} onClick={close}>
        <X size={21} aria-hidden="true" />
      </button>
    </div>
    <div className="dish-viewport" ref={scroll}>
      <div className="dish-summary" hidden={listing}>
        {!dish && <p id="rd-dish-title" role={error ? 'alert' : 'status'}>
          {error || (zh ? '正在加载菜品详情…' : 'Loading dish details…')}
        </p>}
        {dish && title && <>
          <DishOverview venueId={venueId} listing={listing} dish={dish} zh={zh} title={title} photo={photo} />
          <DietaryCompatibility dish={dish} browse={browse} zh={zh} />
          <RecipeDetails dish={dish} zh={zh} />
          {actionSlot}
          {detail && <section className="dish-places">
            <div><h3>{zh ? '去哪吃' : 'Where to eat'}</h3><span>{count}</span></div>
            {venues.length ? <>
              <p><MapPin size={15} aria-hidden="true" />
                {summary}
              </p>
              <RestaurantRow venue={venues[0]} zh={zh} openVenue={openVenue} preview />
              {total > 1 && <button type="button" className="dish-view-all" ref={viewAll}
                onClick={() => {
                  savedScroll.current = scroll.current?.scrollTop
                  setListMaxHeight(frame.current?.offsetHeight)
                }}>
                {zh ? '查看全部 ' + count : 'View all ' + count}<ArrowRight size={18} aria-hidden="true" />
              </button>}
            </> : <p>{zh ? '暂未找到供应这道菜的餐厅。' : 'No restaurants found serving this dish.'}</p>}
          </section>}
        </>}
      </div>
      {listing && <RestaurantList venues={venues} count={count} zh={zh} openVenue={openVenue} />}
    </div>
  </div>
}
