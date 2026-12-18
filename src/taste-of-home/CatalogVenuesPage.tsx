import { useCatalogPage } from '../api/useCatalogPage'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, ChevronRight, CircleHelp, Globe, Info, MapPin, Star, Store, Utensils } from 'lucide-react'
import { queryVenues, type VenueSummary } from '../api/catalogApi'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import { ResultNavigation } from '../discover/ResultNavigation'
import type { Profile } from '../profile/guide'
import type { Persona } from '../profile/persona'
import { useOpenRestaurant } from '../restaurant/navigation'
import { Photo } from '../restaurant/presentation'
import { catalogParams } from '../discover/filters/model'
import { hasActiveDishFilters, type SharedCatalogFilters } from '../UnifiedFilterBar'
import './taste-of-home.css'


export function CatalogRestaurantCard({ item, zh, browse, hasDietaryRules, hasFilters, userId, cuisines }: {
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
          <div className="dish-names">
            <h2>{zh ? item.nameZh : item.nameEn}</h2>
            {item.nameEn !== item.nameZh && <small>{zh ? item.nameEn : item.nameZh}</small>}
          </div>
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
  homeCountryOnly: boolean
  setHomeCountryOnly: (next: boolean) => void
  review: boolean
  setReview: (next: boolean) => void
}

export function CatalogVenuesPage({ user, profile, zh, cuisines, sharedFilters, review, setReview, homeCountryOnly, setHomeCountryOnly }: Props) {
  const { location, radiusKm } = useUserLocation()
  const [sortBy, setSortBy] = useState<'distance' | 'dish_count'>('distance')
  const statusTab = review ? 'pending' : 'matched'
  const hasDishFilter = hasActiveDishFilters(sharedFilters)

  const queryParams = useMemo(() => ({
    ...catalogParams(profile, location, { filters: sharedFilters, radiusKm, cuisines }),
    homeCountryOnly,
    homeCountry: user.homeCountry,
    statusTab: statusTab as 'matched' | 'pending',
    sortBy,
  }), [profile, sharedFilters, location.latWgs84, location.lonWgs84, radiusKm, cuisines, homeCountryOnly, user.homeCountry, statusTab, sortBy])

  const { data, loading, error, loadingMore, loadMore } = useCatalogPage(queryVenues, queryParams)
  const items = data?.items ?? []
  useEffect(() => {
    if (data && !data.counts.pending) setReview(false)
  }, [data])

  const browse = data?.criteria.mode === 'browse'
  const hasDietaryRules = data?.criteria.mode === 'restricted'
  const pendingCount = data?.counts.pending ?? 0
  const showPending = !browse && review && pendingCount > 0

  return (
    <section className="fit-results" aria-live="polite" aria-busy={loading}>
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

      <ResultNavigation zh={zh} browse={browse} counts={data?.counts} pending={showPending} setPending={setReview}
        sortBy={sortBy} alternate="dish_count" setSortBy={setSortBy} />
      {showPending && <p className="fit-scope">
        <Info size={16} />{zh ? '招牌线索不代表已认证，请向餐厅核实。' : 'Signage alone does not confirm certification. Check with the restaurant.'}
      </p>}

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
              : 'Try widening the distance radius, clearing taste/category filters, or checking “Needs confirmation”.'}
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
