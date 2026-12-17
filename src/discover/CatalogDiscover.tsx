import { memo, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpDown, CircleHelp, Info, MapPin, Settings, Sparkles, Store } from 'lucide-react'
import { queryDishes, type DishCardItem, type DishesQueryResponse } from '../api/catalogApi'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import { cuisineName } from '../matching/catalog'
import type { Profile } from '../profile/guide'
import type { SharedCatalogFilters } from '../UnifiedFilterBar'
import { DishDetailSheet } from './DishDetailSheet'
import './discover-page.css'

const PAGE_SIZE = 24

type Props = {
  active: boolean
  zh: boolean
  cuisines: string[]
  profile: Profile
  sharedFilters: SharedCatalogFilters
}

export const CatalogDiscover = memo(function CatalogDiscover({ active, zh, cuisines, profile, sharedFilters }: Props) {
  const { location, radiusKm } = useUserLocation()
  const [statusTab, setStatusTab] = useState<'matched' | 'pending'>('matched')
  const [sortBy, setSortBy] = useState<'distance' | 'venue_count'>('distance')
  const [selectedDish, setSelectedDish] = useState<DishCardItem | null>(null)

  const [data, setData] = useState<DishesQueryResponse | null>(null)
  const [items, setItems] = useState<DishCardItem[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const queryParams = useMemo(() => ({
    profile,
    pausedNeeds: sharedFilters.pausedNeeds,
    extras: sharedFilters.extras,
    religionTabooIds: sharedFilters.religionTabooIds,
    overrideVeg: sharedFilters.veg,
    overrideVegExtra: sharedFilters.vegExtra,
    overrideAllergens: sharedFilters.allergens,
    onlyWithVerifiedImage: true,
    lat: location.latWgs84,
    lon: location.lonWgs84,
    radiusKm,
    cuisines,
    menuCategories: sharedFilters.menuCategories,
    intensity: sharedFilters.intensity,
    flavorPreferences: sharedFilters.flavorPreferences,
    spiciness: sharedFilters.spiciness,
    statusTab,
    sortBy,
  }), [profile, sharedFilters, location.latWgs84, location.lonWgs84, radiusKm, cuisines, statusTab, sortBy])

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    queryDishes({ ...queryParams, offset: 0, limit: PAGE_SIZE }, controller.signal)
      .then(res => {
        setData(res)
        setItems(res.items)
        setLoading(false)
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Failed to load dishes')
        setLoading(false)
      })
    return () => controller.abort()
  }, [active, queryParams])

  async function loadMore() {
    if (!data?.pagination.hasMore || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await queryDishes({ ...queryParams, offset: items.length, limit: PAGE_SIZE })
      setData(res)
      setItems(prev => [...prev, ...res.items])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more dishes')
    } finally {
      setLoadingMore(false)
    }
  }

  if (!active) return null

  const browse = data?.criteria.mode === 'browse'
  const showPending = !browse && statusTab === 'pending'
  const matchedCount = data?.counts.matched ?? 0
  const pendingCount = data?.counts.pending ?? 0

  return <>
    <section aria-live="polite">
      <div className="match-line">
        {browse ? (
          <span>
            {zh
              ? `仅浏览（未核对饮食限制）· 共 ${matchedCount} 道广州标准菜`
              : `Browsing · ${matchedCount} Guangzhou dishes available`}
          </span>
        ) : (
          <div className="status-picker">
            <button type="button" aria-pressed={!showPending} onClick={() => setStatusTab('matched')}>
              {zh ? '符合条件' : 'Matches'} · {matchedCount}
            </button>
            {pendingCount > 0 && (
              <button type="button" aria-pressed={showPending} onClick={() => setStatusTab('pending')}>
                {zh ? '待核实 / 可调整' : 'To confirm'} · {pendingCount}
              </button>
            )}
          </div>
        )}
        <div className="match-line-right">
          <div className="catalog-sort-bar" role="group" aria-label={zh ? '菜品排序方式' : 'Sort dishes'}>
            <ArrowUpDown size={13} aria-hidden="true" />
            <button type="button" aria-pressed={sortBy === 'distance'} onClick={() => setSortBy('distance')}>
              {zh ? '距离最近' : 'Nearest'}
            </button>
            <button type="button" aria-pressed={sortBy === 'venue_count'} onClick={() => setSortBy('venue_count')}>
              {zh ? '在售餐厅最多' : 'Most venues'}
            </button>
          </div>
          <Link to="/settings"><Settings size={15} />{zh ? '修改偏好' : 'Preferences'}</Link>
        </div>
      </div>

      <p className="scope">
        {cuisines.length > 0 && <strong>{cuisines.map(id => cuisineName(id, zh)).join(' / ')} · </strong>}
        <span className="dish-notice">
          <Info size={14} aria-hidden="true" />
          {sortBy === 'venue_count'
            ? (zh
                ? `当前仅展示已配齐实拍菜品图的广州经典菜，已按${radiusKm ? `「${location.labelZh}」${radiusKm} km 内` : '全广州'}在售餐厅数量由多到少排序。`
                : `Showing dishes with verified photos, sorted by most serving venues${radiusKm ? ` within ${radiusKm} km of ${location.labelEn}` : ' across Guangzhou'}.`)
            : (zh
                ? `当前仅展示已配齐实拍菜品图的广州经典菜，按距「${location.labelZh}」最近在售门店由近到远排序${radiusKm ? `（半径 ${radiusKm} km）` : '（全广州）'}。`
                : `Showing dishes with verified dish photos only, sorted nearest-first from ${location.labelEn}${radiusKm ? ` (within ${radiusKm} km)` : ' (all Guangzhou)'}.`)}
        </span>
      </p>

      {error && <p className="sheet-error" role="alert">{error}</p>}

      {loading && !items.length ? (
        <div className="empty-results">
          <p>{zh ? '正在按距离检索附近广州美食…' : 'Loading nearby Guangzhou dishes…'}</p>
        </div>
      ) : items.length > 0 ? <>
        <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => {
            const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
            const topNote = item.pendingChecks[0]
            return (
              <article
                key={item.dishId}
                className="card dish-card dish-card-clickable"
                data-status={browse ? 'BROWSE' : item.status}
                data-dish={item.dishId}
                tabIndex={0}
                role="button"
                onClick={() => setSelectedDish(item)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDish(item) } }}
              >
                <div className="photo">
                  {item.dishImage && (
                    <img src={item.dishImage} alt={zh ? item.nameZh : item.nameEn} loading="lazy" />
                  )}
                </div>
                <div className="info">
                  <div className="dish-title">
                    <h2>{zh ? item.nameZh : (item.nameEn || item.nameZh)}</h2>
                    <span className="dish-distance-badge">
                      <MapPin size={13} aria-hidden="true" />
                      {formatDistance(item.nearestVenueDistanceMeters, zh)}
                    </span>
                  </div>

                  <div className="dish-attributes">
                    <span className="dish-tag intensity-tag">
                      {zh ? item.tasteTags.intensityZh : item.tasteTags.intensityEn}
                    </span>
                    {item.tasteTags.flavorPreferences.map((fp, idx) => (
                      <span className="dish-tag" key={fp}>
                        {zh ? item.tasteTags.flavorPreferencesZh[idx] : item.tasteTags.flavorPreferencesEn[idx]}
                      </span>
                    ))}
                    <span className={'dish-tag ' + (item.tasteTags.spiciness === 'spicy' ? 'spicy-tag' : 'mild-tag')}>
                      {zh ? item.tasteTags.spicinessZh : item.tasteTags.spicinessEn}
                    </span>
                  </div>

                  {pending && topNote && (
                    <p className="dish-pending-hint">
                      <CircleHelp size={14} aria-hidden="true" />
                      <span>{zh ? topNote.messageZh : topNote.messageEn}</span>
                    </p>
                  )}

                  {!pending && item.flavorBridgeNotes && (
                    <p className="comparison">
                      <Sparkles size={14} aria-hidden="true" />
                      <span className="line-clamp-2">{zh ? (item.flavorBridgeNotesZh || item.flavorBridgeNotes) : item.flavorBridgeNotes}</span>
                    </p>
                  )}
                </div>

                <div className="dish-restaurant">
                  <Store size={15} aria-hidden="true" />
                  <span className="truncate" title={item.nearestVenue?.nameZh}>
                    {zh ? item.nearestVenue?.nameZh : item.nearestVenue?.nameEn}
                  </span>
                  <span className="dish-location">
                    {zh ? `附近 ${item.nearbyVenueCount} 店` : `${item.nearbyVenueCount} nearby`}
                  </span>
                </div>
              </article>
            )
          })}
        </div>

        {data?.pagination.hasMore && (
          <div className="load-more-wrap">
            <button type="button" className="load-more-btn" disabled={loadingMore} onClick={loadMore}>
              {loadingMore
                ? (zh ? '加载中…' : 'Loading…')
                : (zh
                    ? `加载更多菜品（已显示 ${items.length} / ${data.pagination.total}）`
                    : `Load more dishes (${items.length} / ${data.pagination.total})`)}
            </button>
          </div>
        )}
      </> : (
        <div className="empty-results">
          <Store size={25} />
          <h2>{zh ? '当前范围与条件下暂无匹配菜品' : 'No matching dishes in this radius'}</h2>
          <p>{zh ? '可尝试扩大附近距离半径、清空筛选条件，或查看「待核实」菜品。' : 'Try widening the distance radius, clearing filters, or checking “To confirm”.'}</p>
          {!browse && pendingCount > 0 && statusTab === 'matched' && (
            <button type="button" onClick={() => setStatusTab('pending')}>
              {zh ? `查看待核实菜品（${pendingCount}）` : `See dishes to confirm (${pendingCount})`}
            </button>
          )}
          <Link to="/settings">{zh ? '查看饮食偏好' : 'Review preferences'}</Link>
        </div>
      )}
    </section>

    {selectedDish && (
      <DishDetailSheet
        dishId={selectedDish.dishId}
        fallbackPhoto={selectedDish.dishImage ?? undefined}
        profile={profile}
        pausedNeeds={sharedFilters.pausedNeeds}
        extras={sharedFilters.extras}
        religionTabooIds={sharedFilters.religionTabooIds}
        overrideVeg={sharedFilters.veg}
        overrideVegExtra={sharedFilters.vegExtra}
        overrideAllergens={sharedFilters.allergens}
        zh={zh}
        browse={browse}
        showNearbyVenues
        close={() => setSelectedDish(null)}
      />
    )}
  </>
})
