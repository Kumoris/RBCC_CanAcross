import { useCatalogPage } from '../api/useCatalogPage'
import { Photo } from '../restaurant/presentation'
import { memo, useEffect, useMemo, useState } from 'react'
import { catalogParams, type SectionId } from './filters/model'
import { ChevronDown, CircleHelp, MapPin, SearchX, Sparkles, Store } from 'lucide-react'
import { queryDishes, type DishCardItem } from '../api/catalogApi'
import { formatDistance, RADIUS_OPTIONS_KM, useUserLocation } from '../location/LocationProvider'
import type { Profile } from '../profile/guide'
import type { SharedCatalogFilters } from '../UnifiedFilterBar'
import { DishDetailSheet } from './DishDetailSheet'
import './discover-page.css'


type Props = {
  userId: string
  openFilters: (section: SectionId) => void
  active: boolean
  zh: boolean
  cuisines: string[]
  profile: Profile
  sharedFilters: SharedCatalogFilters
}

export const CatalogDiscover = memo(function CatalogDiscover({ userId, active, zh, cuisines, profile, sharedFilters, openFilters }: Props) {
  const { location, radiusKm, setRadiusKm } = useUserLocation()
  const [statusTab, setStatusTab] = useState<'matched' | 'pending'>('matched')
  const [sortBy, setSortBy] = useState<'distance' | 'venue_count'>('distance')
  const [selectedDish, setSelectedDish] = useState<DishCardItem | null>(null)

  const queryParams = useMemo(() => ({
    ...catalogParams(profile, location, { filters: sharedFilters, radiusKm, cuisines }),
    onlyWithVerifiedImage: true,
    statusTab,
    sortBy,
  }), [profile, sharedFilters, location.latWgs84, location.lonWgs84, radiusKm, cuisines, statusTab, sortBy])

  const { data, loading, error, loadingMore, loadMore } = useCatalogPage(queryDishes, queryParams, active)
  const items = data?.items ?? []
  useEffect(() => {
    if (data && !data.counts.pending) setStatusTab('matched')
  }, [data])

  if (!active) return null

  const browse = data?.criteria.mode === 'browse'
  const showPending = !browse && statusTab === 'pending'
  const matchedCount = data?.counts.matched ?? '–'
  const pendingCount = data?.counts.pending ?? 0
  const nextRadius = RADIUS_OPTIONS_KM[RADIUS_OPTIONS_KM.indexOf(radiusKm) + 1]
  const scope = radiusKm ? zh ? `${radiusKm} km 内` : `within ${radiusKm} km` : zh ? '全广州' : 'across Guangzhou'
  const canConfirm = !browse && pendingCount > 0 && !showPending

  return <>
    <section className="fit-results" aria-busy={loading}>
      <div className="fit-result-row">
        <div className="fit-tabs" role="group" aria-label={zh ? '匹配状态' : 'Match status'} aria-live="polite">
          {browse ? <span>{zh ? '仅浏览' : 'Browsing'} ({matchedCount})</span> : <>
            <button aria-pressed={!showPending} onClick={() => setStatusTab('matched')}>
              {zh ? '符合条件' : 'Matches'} ({matchedCount})
            </button>
            <button aria-pressed={showPending} disabled={!pendingCount && !showPending} onClick={() => setStatusTab('pending')}>
              {zh ? '待核实' : 'To confirm'} ({data ? pendingCount : '–'})
            </button>
          </>}
        </div>
        <label className="fit-sort">
          <span>{zh ? '排序方式' : 'Sort by:'}</span>
          <strong>{sortBy === 'distance' ? zh ? '距离最近' : 'Nearest' : zh ? '在售餐厅最多' : 'Most venues'}</strong>
          <ChevronDown size={16} />
          <select aria-label={zh ? '菜品排序方式' : 'Sort dishes'} value={sortBy}
            onChange={e => setSortBy(e.target.value === 'distance' ? 'distance' : 'venue_count')}>
            <option value="distance">{zh ? '距离最近' : 'Nearest'}</option>
            <option value="venue_count">{zh ? '在售餐厅最多' : 'Most venues'}</option>
          </select>
        </label>
      </div>
      <p className="fit-scope">
        <MapPin size={14} />{zh ? location.labelZh : location.labelEn} · {scope} · {zh ? '仅展示有实拍图的菜品' : 'Verified photos only'}
        {showPending && <span>{zh ? '请向餐厅核实配料或制作方式。' : 'Confirm ingredients or preparation with the restaurant.'}</span>}
      </p>
      {error && <p className="sheet-error" role="alert">{error}</p>}

      {loading ? (
        <div className="fit-empty" role="status">{zh ? '正在查找附近菜品…' : 'Finding nearby dishes…'}</div>
      ) : items.length > 0 ? <>
        <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => <CatalogDishCard key={item.dishId} item={item} zh={zh} browse={browse}
            open={() => setSelectedDish(item)} />)}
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
      </> : data && !showPending && (
        <div className="fit-empty">
          <SearchX size={30} />
          <h2>{zh ? scope + (canConfirm ? '暂无已确认符合条件的菜品' : '暂无匹配菜品')
            : (canConfirm ? 'No confirmed matches ' : 'No matching dishes ') + scope}</h2>
          <p>{canConfirm
            ? zh ? `${pendingCount} 道菜可能符合需求，部分配料或制作信息仍需核实。`
              : `${pendingCount} ${pendingCount === 1 ? 'dish' : 'dishes'} may match your needs, but some details still need confirmation.`
            : zh ? '可调整口味或菜系，保留饮食要求。' : 'Try a different taste or cuisine while keeping your dietary needs.'}</p>
          <div>
            {canConfirm && <button className="fit-primary" onClick={() => setStatusTab('pending')}>
              {zh ? `查看 ${pendingCount} 道待核实菜品` : `View ${pendingCount} ${pendingCount === 1 ? 'dish' : 'dishes'} to confirm`}
            </button>}
            {nextRadius !== undefined && <button onClick={() => setRadiusKm(nextRadius)}>
              {nextRadius ? zh ? `扩大至 ${nextRadius} km` : `Expand to ${nextRadius} km` : zh ? '扩大至全广州' : 'Search all Guangzhou'}
            </button>}
            {!canConfirm && <button onClick={() => openFilters(cuisines.length ? 'cuisine' : 'taste')}>
              {cuisines.length ? zh ? '调整菜系' : 'Adjust cuisine' : zh ? '调整口味' : 'Adjust taste'}
            </button>}
          </div>
        </div>
      )}
    </section>

    {selectedDish && (
      <DishDetailSheet userId={userId} cuisines={cuisines}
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


export function CatalogDishCard({ item, zh, browse, open }: {
  item: DishCardItem; zh: boolean; browse: boolean; open: () => void
}) {
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const topNote = item.pendingChecks[0]
  return (
    <article
      className="card dish-card dish-card-clickable"
      data-status={browse ? 'BROWSE' : item.status}
      data-dish={item.dishId}
      tabIndex={0}
      role="button"
      onClick={() => open()}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}
    >
      <div className="photo">
        {item.dishImage ? (
          <img src={item.dishImage} alt={zh ? item.nameZh : item.nameEn} loading="lazy" />
        ) : <Photo food />}
      </div>
      <div className="info">
        <div className="dish-title">
          <div className="dish-names">
            <h2>{zh ? item.nameZh : (item.nameEn || item.nameZh)}</h2>
            {item.nameEn && item.nameEn !== item.nameZh && <small>{zh ? item.nameEn : item.nameZh}</small>}
          </div>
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
}
