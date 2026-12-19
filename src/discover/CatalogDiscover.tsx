import { SaveButton } from '../saved/useSavedDishes'
import { useCatalogPage } from '../api/useCatalogPage'
import { Photo } from '../restaurant/presentation'
import { memo, useEffect, useMemo, useState } from 'react'
import { allergenName, catalogParams, type SectionId } from './filters/model'
import { ChevronDown, ChevronUp, CircleHelp, Info, MapPin, SearchX, Sparkles, Store } from 'lucide-react'
import { queryDishes, type DishCardItem } from '../api/catalogApi'
import { formatDistance, RADIUS_OPTIONS_KM, useUserLocation } from '../location/LocationProvider'
import type { Profile } from '../profile/guide'
import type { SharedCatalogFilters } from '../UnifiedFilterBar'
import { label } from '../profile/options'
import { ResultNavigation } from './ResultNavigation'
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
  const [expanded, setExpanded] = useState(false)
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
  const pendingCount = data?.counts.pending ?? 0
  const nextRadius = RADIUS_OPTIONS_KM[RADIUS_OPTIONS_KM.indexOf(radiusKm) + 1]
  const scope = radiusKm ? zh ? `${radiusKm} km 内` : `within ${radiusKm} km` : zh ? '全广州' : 'across Guangzhou'
  const canConfirm = !browse && pendingCount > 0 && !showPending

  const Arrow = expanded ? ChevronUp : ChevronDown
  const toggleLabel = expanded ? (zh ? '收起菜品' : 'Show fewer dishes') : (zh ? '展开全部菜品' : 'View all dishes')

  return <>
    <section className="fit-results" aria-busy={loading} data-expanded={expanded}>
      <ResultNavigation zh={zh} browse={browse} counts={data?.counts} pending={showPending}
        setPending={pending => setStatusTab(pending ? 'pending' : 'matched')}
        sortBy={sortBy} alternate="venue_count" setSortBy={setSortBy}>
        {!loading && items.length > 1 && <button type="button" className="dish-grid-toggle"
          aria-label={toggleLabel} title={toggleLabel} aria-expanded={expanded} aria-controls="city-dishes"
          onClick={() => setExpanded(!expanded)}>
          <Arrow size={19} aria-hidden="true" />
        </button>}
      </ResultNavigation>
      {showPending && data && <p className="fit-scope">
        <Info size={18} aria-hidden="true" />
        {data.counts.matched === 0
          ? (zh ? '暂无已确认匹配的菜品。点餐前请核实配料。' : 'No confirmed matches. Ask about ingredients before ordering.')
          : (zh ? '请向餐厅核实配料或制作方式。' : 'Confirm ingredients or preparation with the restaurant.')}
      </p>}
      {error && <p className="sheet-error" role="alert">{error}</p>}

      {loading ? (
        <div className="fit-empty" role="status">{zh ? '正在查找附近菜品…' : 'Finding nearby dishes…'}</div>
      ) : items.length > 0 ? <>
        <div id="city-dishes" className="cards grid sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => <CatalogDishCard discovery key={item.dishId} item={item} zh={zh} browse={browse}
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
        dishId={selectedDish.dishId} venueId={selectedDish.nearestVenue?.venueId}
        nearbyVenueCount={selectedDish.nearbyVenueCount}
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

type CardData = Pick<DishCardItem, 'dishId' | 'nameEn' | 'nameZh' | 'dishImage' | 'tasteTags' |
  'status' | 'pendingChecks' | 'flavorBridgeNotes' | 'flavorBridgeNotesZh' | 'nearbyVenueCount'> & {
  nearestVenue?: Pick<NonNullable<DishCardItem['nearestVenue']>, 'venueId' | 'nameEn' | 'nameZh'> | null
  nearestVenueDistanceMeters?: number
}

type DetailsProps = { item: CardData; zh: boolean; pending: boolean }

function DiscoveryDetails({ item, zh, pending }: DetailsProps) {
  const { nameZh, nameEn, tasteTags, nearestVenue } = item
  const title = zh ? nameZh : nameEn || nameZh
  const translation = nameEn && nameEn !== nameZh ? (zh ? nameEn : nameZh) : ''
  const metadata = zh
    ? [translation, tasteTags.intensityZh, ...tasteTags.flavorPreferencesZh, tasteTags.spicinessZh]
    : [translation, tasteTags.intensityEn, ...tasteTags.flavorPreferencesEn, tasteTags.spicinessEn]
  const distance = formatDistance(item.nearestVenueDistanceMeters, zh)
  const restaurant = zh ? nearestVenue?.nameZh : nearestVenue?.nameEn || nearestVenue?.nameZh
  const allergens = item.pendingChecks.flatMap(check =>
    check.ruleType === 'allergen' && check.ingredientId ? [label(allergenName(check.ingredientId), zh)] : [])
  const details = item.pendingChecks.map(check => zh ? check.messageZh : check.messageEn).join(' ')
  const warning = allergens.length
    ? (zh ? allergens.join('、') + '待核实' : allergens.join(', ') + ' unconfirmed')
    : (zh ? '配料或制作方式待核实' : 'Ingredients need confirmation')
  return <>
    <div className="info">
      <h2>{title}</h2>
      <p className="discovery-meta">{metadata.filter(Boolean).join(' · ')}</p>
      {pending && <p className="discovery-check" title={details}>
        <Info size={17} aria-hidden="true" />{warning}
      </p>}
    </div>
    <div className="dish-restaurant">
      <Store size={17} aria-hidden="true" />
      <span className="truncate" title={restaurant}>{restaurant}</span>
      {distance && <span className="dish-location"><MapPin size={17} aria-hidden="true" />{distance}</span>}
    </div>
  </>
}

export function CatalogDishCard({ item, zh, browse, open, discovery = false, saved }: {
  saved?: { venueId?: string; price?: number; check: React.ReactNode }
  discovery?: boolean
  item: CardData; zh: boolean; browse: boolean; open: () => void
}) {
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const Details = discovery ? DiscoveryDetails : SearchDetails
  return (
    <article
      className="card dish-card dish-card-clickable"
      data-status={browse ? 'BROWSE' : item.status}
      data-dish={item.dishId}
    >
      <button className="open-dish" aria-haspopup="dialog" onClick={open}
        aria-label={(zh ? '查看详情 · ' : 'View details · ') + (zh ? item.nameZh : item.nameEn || item.nameZh)} />
      <div className="photo">
        <SaveButton dishId={item.dishId} venueId={saved ? saved.venueId : item.nearestVenue?.venueId} name={item.nameEn || item.nameZh} />
        {item.dishImage ? (
          <img src={item.dishImage} alt={zh ? item.nameZh : item.nameEn} loading="lazy" />
        ) : <Photo food />}
      </div>
      <Details item={item} zh={zh} pending={!saved && pending} />
      {saved?.price != null && <span className="saved-price">¥{saved.price.toFixed(2)}</span>}
      {saved?.check}
    </article>
  )
}

function SearchDetails({ item, zh, pending }: DetailsProps) {
  const topNote = item.pendingChecks[0]
  const distance = formatDistance(item.nearestVenueDistanceMeters, zh)
  return <>
    <div className="info">
      <div className="dish-title">
        <div className="dish-names">
          <h2>{zh ? item.nameZh : (item.nameEn || item.nameZh)}</h2>
          {item.nameEn && item.nameEn !== item.nameZh && <small>{zh ? item.nameEn : item.nameZh}</small>}
        </div>
        {distance && <span className="dish-distance-badge">
          <MapPin size={13} aria-hidden="true" />
          {distance}
        </span>}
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
        {item.nearestVenue ? zh ? item.nearestVenue.nameZh : item.nearestVenue.nameEn || item.nearestVenue.nameZh : 'Standard recipe'}
      </span>
      {item.nearbyVenueCount > 0 && <span className="dish-location">
        {zh ? `附近 ${item.nearbyVenueCount} 店` : `${item.nearbyVenueCount} nearby`}
      </span>}
    </div>
  </>
}
