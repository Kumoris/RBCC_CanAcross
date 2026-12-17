import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpDown, BadgeCheck, ChevronRight, CircleHelp, Globe, Info, MapPin, Settings, Star, Store, Utensils } from 'lucide-react'
import { queryVenues, type VenueSummary, type VenuesQueryResponse } from '../api/catalogApi'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import { cuisineName } from '../matching/catalog'
import type { Profile } from '../profile/guide'
import type { Persona } from '../profile/persona'
import { useOpenRestaurant } from '../restaurant/navigation'
import { Photo } from '../restaurant/presentation'
import { hasActiveDishFilters, type SharedCatalogFilters } from '../UnifiedFilterBar'
import './taste-of-home.css'

const PAGE_SIZE = 24

function CatalogRestaurantCard({ item, zh, browse, hasDietaryRules, hasFilters, userId, cuisines }: {
  item: VenueSummary
  zh: boolean
  browse: boolean
  hasDietaryRules: boolean
  hasFilters: boolean
  userId: string
  cuisines: string[]
}) {
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const unverifiedSafeMatch = !browse && hasDietaryRules && item.status === 'MATCHED' && item.halalStatus !== 'certified'
  const link = useOpenRestaurant(item.venueId, userId, cuisines, pending)

  const footerLabel = browse
    ? (hasFilters
        ? (zh ? `${item.matchedDishCount} 道菜符合口味/分类筛选` : `${item.matchedDishCount} matching filtered dishes`)
        : (zh ? `共 ${item.totalDishCount} 道标准菜` : `${item.totalDishCount} recorded dishes`))
    : pending
      ? (zh
          ? (item.pendingDishCount > 0 ? `${item.pendingDishCount} 道菜需核实` : '部分认证/信息待核实')
          : (item.pendingDishCount > 0 ? `${item.pendingDishCount} dishes to confirm` : 'Confirmation needed'))
      : (zh
          ? `${item.matchedDishCount} 道菜符合全部筛选条件`
          : `${item.matchedDishCount} ${item.matchedDishCount === 1 ? 'matching dish' : 'matching dishes'}`)

  return (
    <a {...link} className="card restaurant" data-status={browse ? 'BROWSE' : item.status} data-venue={item.venueId}>
      <div className="photo">
        <Photo src={item.coverPhoto} />
        {(item.signageBadges.length > 0 || item.badges.length > 0 || unverifiedSafeMatch) && (
          <div className="venue-photo-badges">
            {item.signageBadges.length > 0 && (
              <span className="venue-photo-pill signage-l2">
                <BadgeCheck size={14} aria-hidden="true" />
                {item.signageBadges.map(b => (zh ? b.zh : b.en)).join(' · ')}
              </span>
            )}
            {!item.signageBadges.length && item.badges.length > 0 && (
              <span className="venue-photo-pill authority">
                <BadgeCheck size={14} aria-hidden="true" />
                {item.badges[0]}
              </span>
            )}
            {unverifiedSafeMatch && (
              <span className="venue-photo-pill unverified-match">
                <Info size={13} aria-hidden="true" />
                {zh ? '常规做法推定 · 暂无门店实证' : 'Recipe-based · Unverified'}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="info">
        <div className="venue-card-head">
          <h2>{zh ? item.nameZh : item.nameEn}</h2>
          <span className="dish-distance-badge">
            <MapPin size={13} aria-hidden="true" />
            {formatDistance(item.distanceMeters, zh)}
          </span>
        </div>
        <p className="meta venue-meta-rich">
          <span>{zh ? item.cuisineZh : item.cuisineEn}</span>
          <span>·</span>
          <span>{item.district}{item.businessArea ? `·${item.businessArea}` : ''}</span>
          <span>·</span>
          <strong>¥{Math.round(item.priceRmb)}/{zh ? '人' : 'pp'}</strong>
          <span>·</span>
          <span className="venue-rating"><Star size={13} aria-hidden="true" />{item.rating.toFixed(1)}</span>
        </p>
      </div>

      <footer>
        {pending ? <CircleHelp size={17} /> : <Utensils size={17} />}
        <span>{footerLabel}</span>
        <ChevronRight size={17} />
      </footer>
    </a>
  )
}

type Props = {
  user: Persona
  profile: Profile
  zh: boolean
  cuisines: string[]
  sharedFilters: SharedCatalogFilters
  review: boolean
  setReview: (next: boolean) => void
}

export function CatalogVenuesPage({ user, profile, zh, cuisines, sharedFilters, review, setReview }: Props) {
  const { location, radiusKm } = useUserLocation()
  const [homeCountryOnly, setHomeCountryOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'distance' | 'dish_count'>('distance')
  const [data, setData] = useState<VenuesQueryResponse | null>(null)
  const [items, setItems] = useState<VenueSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const statusTab = review ? 'pending' : 'matched'
  const hasDishFilter = hasActiveDishFilters(sharedFilters)

  const queryParams = useMemo(() => ({
    profile,
    pausedNeeds: sharedFilters.pausedNeeds,
    extras: sharedFilters.extras,
    religionTabooIds: sharedFilters.religionTabooIds,
    overrideVeg: sharedFilters.veg,
    overrideVegExtra: sharedFilters.vegExtra,
    overrideAllergens: sharedFilters.allergens,
    lat: location.latWgs84,
    lon: location.lonWgs84,
    radiusKm,
    cuisines,
    menuCategories: sharedFilters.menuCategories,
    intensity: sharedFilters.intensity,
    flavorPreferences: sharedFilters.flavorPreferences,
    spiciness: sharedFilters.spiciness,
    homeCountryOnly,
    homeCountry: user.homeCountry,
    statusTab: statusTab as 'matched' | 'pending',
    sortBy,
  }), [profile, sharedFilters, location.latWgs84, location.lonWgs84, radiusKm, cuisines, homeCountryOnly, user.homeCountry, statusTab, sortBy])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    queryVenues({ ...queryParams, offset: 0, limit: PAGE_SIZE }, controller.signal)
      .then(res => {
        setData(res)
        setItems(res.items)
        setLoading(false)
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Failed to load restaurants')
        setLoading(false)
      })
    return () => controller.abort()
  }, [queryParams])

  async function loadMore() {
    if (!data?.pagination.hasMore || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await queryVenues({ ...queryParams, offset: items.length, limit: PAGE_SIZE })
      setData(res)
      setItems(prev => [...prev, ...res.items])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more restaurants')
    } finally {
      setLoadingMore(false)
    }
  }

  const browse = data?.criteria.mode === 'browse'
  const hasDietaryRules = data?.criteria.mode === 'restricted'
  const matchedCount = data?.counts.matched ?? 0
  const pendingCount = data?.counts.pending ?? 0
  const showPending = !browse && review && pendingCount > 0

  return (
    <section aria-live="polite">
      {user.homeCountry && (
        <div className="venues-control-bar">
          <div className="region-toggle" role="group" aria-label={zh ? '菜系范围' : 'Cuisine scope'}>
            <button type="button" aria-pressed={!homeCountryOnly} onClick={() => setHomeCountryOnly(false)}>
              {zh ? '全部附近餐厅' : 'All nearby'}
            </button>
            <button type="button" aria-pressed={homeCountryOnly} onClick={() => setHomeCountryOnly(true)}>
              <Globe size={14} aria-hidden="true" />
              {zh ? `匹配${user.country}风味` : `${user.country} cuisines`}
            </button>
          </div>
        </div>
      )}

      <div className="match-line">
        {browse ? (
          <span>
            {zh
              ? `仅浏览（未核对饮食限制）· 共 ${matchedCount} 家符合筛选条件的门店`
              : `Browsing · ${matchedCount} matching nearby restaurants`}
          </span>
        ) : (
          <div className="status-picker">
            <button type="button" aria-pressed={!showPending} onClick={() => setReview(false)}>
              {zh ? '符合条件' : 'Matches'} · {matchedCount}
            </button>
            {pendingCount > 0 && (
              <button type="button" aria-pressed={showPending} onClick={() => setReview(true)}>
                {zh ? '待核实 / 招牌线索' : 'To confirm'} · {pendingCount}
              </button>
            )}
          </div>
        )}
        <div className="match-line-right">
          <div className="catalog-sort-bar" role="group" aria-label={zh ? '餐厅排序方式' : 'Sort restaurants'}>
            <ArrowUpDown size={13} aria-hidden="true" />
            <button type="button" aria-pressed={sortBy === 'distance'} onClick={() => setSortBy('distance')}>
              {zh ? '距离最近' : 'Nearest'}
            </button>
            <button type="button" aria-pressed={sortBy === 'dish_count'} onClick={() => setSortBy('dish_count')}>
              {zh ? '已收录菜品最多' : 'Most dishes'}
            </button>
          </div>
          <Link to="/settings"><Settings size={15} />{zh ? '修改偏好' : 'Preferences'}</Link>
        </div>
      </div>

      <p className="scope">
        {cuisines.length > 0 && <strong>{cuisines.map(id => cuisineName(id, zh)).join(' / ')} · </strong>}
        {sortBy === 'dish_count'
          ? (zh
              ? `与「探索广州」同步使用同一套筛选条件，已按${radiusKm ? `「${location.labelZh}」${radiusKm} km 内` : '全广州'}餐厅已收录菜品数由多到少排序。`
              : `Using the same unified filters as Discover Guangzhou, sorted by most recorded dishes${radiusKm ? ` within ${radiusKm} km of ${location.labelEn}` : ' across Guangzhou'}.`)
          : (zh
              ? `与「探索广州」同步使用同一套筛选条件，已按距「${location.labelZh}」由近到远排序${radiusKm ? `（半径 ${radiusKm} km）` : '（全广州精选门店）'}。`
              : `Using the same unified filters as Discover Guangzhou, sorted nearest-first from ${location.labelEn}${radiusKm ? ` (within ${radiusKm} km)` : ' (all Guangzhou curated venues)'}.`)}
      </p>

      {error && <p className="sheet-error" role="alert">{error}</p>}

      {loading && !items.length ? (
        <div className="empty-results">
          <p>{zh ? '正在按距离加载附近餐厅…' : 'Loading nearby restaurants…'}</p>
        </div>
      ) : items.length > 0 ? <>
        <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => (
            <CatalogRestaurantCard
              key={item.venueId}
              item={item}
              zh={zh}
              browse={browse}
              hasDietaryRules={hasDietaryRules}
              hasFilters={hasDishFilter}
              userId={user.id}
              cuisines={cuisines}
            />
          ))}
        </div>
        {data?.pagination.hasMore && (
          <div className="load-more-wrap">
            <button type="button" className="load-more-btn" disabled={loadingMore} onClick={loadMore}>
              {loadingMore
                ? (zh ? '加载中…' : 'Loading…')
                : (zh
                    ? `加载更多餐厅（已显示 ${items.length} / ${data.pagination.total}）`
                    : `Load more restaurants (${items.length} / ${data.pagination.total})`)}
            </button>
          </div>
        )}
      </> : (
        <div className="empty-results">
          <Store size={25} />
          <h2>{zh ? '当前距离与筛选条件下暂无匹配餐厅' : 'No matching restaurants for these filters'}</h2>
          <p>
            {zh
              ? '可尝试扩大附近距离、清空口味/分类筛选，或切换查看「待核实 / 招牌线索」门店。'
              : 'Try widening the distance radius, clearing taste/category filters, or checking “To confirm”.'}
          </p>
          {!browse && pendingCount > 0 && !review && (
            <button type="button" onClick={() => setReview(true)}>
              {zh ? `查看待核实 / 招牌线索门店（${pendingCount}）` : `View venues to confirm (${pendingCount})`}
            </button>
          )}
          {homeCountryOnly && (
            <button type="button" onClick={() => setHomeCountryOnly(false)}>
              {zh ? '切换查看全部附近餐厅' : 'Show all nearby restaurants'}
            </button>
          )}
          <Link to="/settings">{zh ? '查看饮食偏好' : 'Review preferences'}</Link>
        </div>
      )}
    </section>
  )
}
