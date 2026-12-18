import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CircleHelp } from 'lucide-react'
import { queryDishes, queryVenues, type CatalogMeta, type DishCardItem } from '../api/catalogApi'
import { useCatalogPage } from '../api/useCatalogPage'
import { CatalogDishCard } from '../discover/CatalogDiscover'
import { DishDetailSheet } from '../discover/DishDetailSheet'
import { useEligibilitySession } from '../eligibility/EligibilityProvider'
import { DistanceFilter } from '../location/DistanceFilter'
import { useUserLocation } from '../location/LocationProvider'
import { CatalogRestaurantCard } from '../taste-of-home/CatalogVenuesPage'
import { catalogSearchParams } from './catalogSearch'
import { InterpretedFilters } from './InterpretedFilters'
import { clearFilters, type Tab } from './search'
import { filterControls, SearchFilterBar } from './SearchFilters'
import type { ResultsProps, SearchVisit } from './SearchPage'

export function CatalogSearchResults({ catalog, restore, zh, userId, query, tab, filters, change, asking, clearSearch, setTab }:
  ResultsProps & { catalog: CatalogMeta; restore: SearchVisit | null }) {
  const { data, profile } = useEligibilitySession()
  const { location, radiusKm, setRadiusKm } = useUserLocation()
  const [selected, select] = useState<DishCardItem>()
  const { interpreted } = filters
  const controls = filterControls(data, zh, filters, change, catalog)
  const t = (en: string, cn: string) => zh ? cn : en
  const labels = { all: t('All', '全部'), dishes: t('Dishes', '菜品'), restaurants: t('Restaurants', '餐厅') }
  const params = useMemo(() => {
    const search = catalogSearchParams(profile, query, filters)
    const position = { lat: location.latWgs84, lon: location.lonWgs84, radiusKm: filters.interpreted?.radiusKm ?? radiusKm }
    return { dishes: { ...search.dishes, ...position }, venues: { ...search.venues, ...position } }
  }, [profile, query, filters, location, radiusKm])
  const dishes = useCatalogPage(queryDishes, params.dishes, !asking, 180)
  const venues = useCatalogPage(queryVenues, params.venues, !asking, 180)
  const food = dishes.data
  const places = venues.data
  const counts = { dishes: food?.pagination.total ?? 0, restaurants: places?.pagination.total ?? 0,
    all: (food?.pagination.total ?? 0) + (places?.pagination.total ?? 0) }
  const pending = (tab === 'restaurants' ? 0 : food?.counts.pending ?? 0) + (tab === 'dishes' ? 0 : places?.counts.pending ?? 0)
  const browse = food?.criteria.mode === 'browse'
  const loading = dishes.loading || venues.loading
  const error = dishes.error || venues.error
  const returning = useRef(restore)
  useLayoutEffect(() => {
    const previous = returning.current
    if (!previous || loading || error) return
    if (previous.filters === filters && previous.query === query && previous.tab === tab) {
      window.scrollTo(0, previous.scroll)
      const page = tab === 'dishes' ? dishes : venues
      if (tab !== 'all' && window.scrollY + 1 < previous.scroll && page.data?.pagination.hasMore) {
        page.loadMore()
        return
      }
    }
    returning.current = null
  }, [loading, error, food, places, query, tab, filters])

  function group(type: 'dishes' | 'restaurants', review: boolean) {
    if (!food || !places || (tab !== 'all' && tab !== type)) return null
    const isDish = type === 'dishes'
    const page = isDish ? dishes : venues
    const rows = page.data!
    const total = review ? rows.counts.pending : rows.counts.matched
    const limit = tab === 'all' ? 3 : rows.items.length
    const matches = (item: { status: string }) => (item.status === 'NEEDS_CONFIRMATION') === review
    if (!total || !rows.items.some(matches)) return null
    return <section className={'search-group ' + (isDish ? 'discover-page' : 'taste-of-home')}>
      <div className="search-title">
        <h2>{labels[type]}</h2>
        {tab === 'all' && counts[type] > 3 && <button onClick={() => { setTab(type); window.scrollTo(0, 0) }}>
          {t('View all', '查看全部')}<ArrowRight size={16} />
        </button>}
      </div>
      <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
        {isDish ? food.items.filter(matches).slice(0, limit).map(item =>
          <CatalogDishCard key={item.dishId} item={item} zh={zh} browse={browse} open={() => select(item)} />)
          : places.items.filter(matches).slice(0, limit).map(item =>
            <CatalogRestaurantCard key={item.venueId} item={item} zh={zh} browse={browse}
              hasDietaryRules={places.criteria.mode === 'restricted'} hasFilters={!!interpreted} userId={userId} cuisines={filters.cuisines} />)}
      </div>
    </section>
  }

  const next = tab === 'dishes' ? dishes : venues
  return <>
    {interpreted && <InterpretedFilters live zh={zh} controls={controls} filters={filters} change={change} clear={clearSearch} />}
    <div className="tabs flex search-tabs" role="group" aria-label={t('Search results', '搜索结果')}>
      {(['all', 'dishes', 'restaurants'] as Tab[]).map(id =>
        <button key={id} aria-pressed={!asking && tab === id} onClick={() => setTab(id)}>
          {labels[id]}{!asking && !loading && !error && ' (' + counts[id] + ')'}
        </button>)}
    </div>
    <SearchFilterBar catalog={catalog} tab={tab} zh={zh} data={data} profile={profile} browse={browse}
      filters={filters} controls={controls} clear={() => change(clearFilters(filters, tab))} />
    <DistanceFilter zh={zh} override={interpreted?.radiusKm} onOverride={value => {
      if (interpreted?.radiusKm != null) change({ ...filters, interpreted: { ...interpreted, radiusKm: undefined } })
      setRadiusKm(value)
    }} />
    <p className="scope">{zh ? location.labelZh : location.labelEn} · {t('Nearest first', '按距离排序')}</p>
    {!asking && (error ? <p role="alert">{t('Search unavailable. Try again.', '搜索失败，请重试。')}</p>
      : loading ? <p role="status">{t('Searching…', '搜索中…')}</p> : <>
        {!counts[tab] && <p className="empty-results" role="status">
          {t('No results. Try a wider radius or fewer filters.', '暂无结果，请扩大距离或减少筛选条件。')}
        </p>}
        {browse && <p className="scope">{t('Browsing without dietary checks.', '仅浏览，尚未核对饮食要求。')}</p>}
        {group('dishes', false)}
        {group('restaurants', false)}
        {!!pending && <section className="search-pending">
          <h2><CircleHelp size={21} />{t('Needs Confirmation', '待核实')} ({pending})</h2>
          {group('dishes', true)}
          {group('restaurants', true)}
        </section>}
        {tab !== 'all' && next.data?.pagination.hasMore && <div className="load-more-wrap">
          <button className="load-more-btn" disabled={next.loadingMore} onClick={next.loadMore}>
            {t('Load more', '加载更多')} ({next.data.items.length} / {counts[tab]})
          </button>
        </div>}
      </>)}
    {selected && <DishDetailSheet userId={userId} dishId={selected.dishId} profile={profile}
      extras={params.dishes.extras} overrideAllergens={params.dishes.overrideAllergens}
      radiusOverride={interpreted?.radiusKm} cuisines={params.dishes.cuisines}
      nearbyVenueCount={selected.nearbyVenueCount}
      fallbackPhoto={selected.dishImage ?? undefined} zh={zh} browse={browse} showNearbyVenues close={() => select(undefined)} />}
  </>
}
