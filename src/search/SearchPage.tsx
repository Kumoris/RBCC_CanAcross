import type { CatalogMeta } from '../api/catalogApi'
import { CatalogSearchResults } from './CatalogSearchResults'
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleHelp, Mic, Search, SearchX, X } from 'lucide-react'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { DishCard } from '../discover/DiscoverPage'
import { DishDetails } from '../discover/DishDetails'
import { dishKey } from '../discover/adapter'
import { checkEligibility } from '../eligibility/check'
import { filtersFromProfile, type SharedCatalogFilters } from '../discover/filters/model'
import { useUserLocation, type RadiusKm } from '../location/LocationProvider'
import { useEligibility, useEligibilitySession } from '../eligibility/EligibilityProvider'
import { RestaurantCard } from '../taste-of-home/RestaurantCard'
import { InterpretedFilters } from './InterpretedFilters'
import { examples, type ParsedSearchIntent } from './mockIntentParser'
import { intentFilters, searchPlaceholder, searchProfile } from './searchIntent'
import { filterControls, PersistentFilters, SearchFilterBar, SearchNavigation } from './SearchFilters'
import { clearFilters, noFilters, searchCatalog, summary, type DishHit, type SearchFilters, type Tab } from './search'
import { useVoiceInput } from './useVoiceInput'
import './search.css'

export type SearchVisit = {
  key: string
  userId: string
  query: string
  tab: Tab
  filters: SearchFilters
  scroll: number
  draft?: string
  dietary?: SharedCatalogFilters
  radiusKm?: RadiusKm
  alternate?: boolean
}

type Props = {
  catalog?: CatalogMeta | null
  zh: boolean
  userId: string
  visit: RefObject<SearchVisit | null>
  initialDietary?: SharedCatalogFilters
}

export function SearchPage({ catalog, zh, userId, visit, initialDietary }: Props) {
  const { key, state } = useLocation()
  const navigate = useNavigate()
  const { profile } = useEligibilitySession()
  const saved = useUserLocation()
  const location = zh ? saved.location.labelZh : saved.location.labelEn
  const [restore] = useState(() => visit.current?.key === key && visit.current.userId === userId ? visit.current : null)
  const [query, setQuery] = useState(restore?.query ?? '')
  const [draft, setDraft] = useState(restore?.draft ?? query)
  const [tab, setTab] = useState<Tab>(restore?.tab ?? 'all')
  const [alternate, setAlternate] = useState(restore?.alternate ?? false)
  const [filters, change] = useState(restore?.filters ?? noFilters)
  const [dietary, setDietary] = useState(() => restore?.dietary ?? initialDietary ?? filtersFromProfile(profile))
  const [radiusKm, setRadiusKm] = useState(restore?.radiusKm === undefined ? saved.radiusKm : restore.radiusKm)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const pending = useRef<AbortController | null>(null)
  const t = (en: string, cn: string) => zh ? cn : en
  const voice = useVoiceInput(zh, text => { setDraft(text); void submit(text) }, setDraft)
  const voiceLabel = voice.listening ? t('Finish and search', '完成并搜索') : t('Voice input', '语音输入')
  const failed = !filters.interpreted && /\b(allerg\w*|without|avoid|no|vegan|vegetarian|halal|kosher)\b|过敏|不吃|不要|忌口|素食|清真/i.test(query)

  function edit(value: string) {
    voice.cancel()
    pending.current?.abort()
    request.current++
    setDraft(value)
    if (!value.trim()) {
      setQuery('')
      change(noFilters)
      setTab('all')
    }
  }

  async function submit(value: string) {
    voice.cancel()
    if (!value.trim()) return input.current?.focus()
    const id = ++request.current
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    let parsed: (ParsedSearchIntent & { sortBy?: 'distance' }) | null = null
    try {
      const response = await fetch('/api/v1/search/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value, locale: zh ? 'zh' : 'en' }),
        signal: controller.signal,
      })
      if (response.ok) parsed = await response.json()
    } catch {
      // Use the existing keyword search when interpretation is unavailable.
    } finally {
      if (pending.current === controller) pending.current = null
    }
    if (id !== request.current) return
    if (parsed?.sortBy === 'distance') setAlternate(false)
    setQuery(value.trim())
    if (parsed || filters.interpreted) {
      setTab(parsed?.intent ?? 'all')
      change(parsed ? intentFilters(parsed, !!catalog) : noFilters)
    }
    if (window.matchMedia('(pointer: coarse)').matches) input.current?.blur()
  }

  function clearSearch() {
    edit('')
    input.current?.focus()
  }

  useLayoutEffect(() => {
    if (!restore && window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
    window.scrollTo(0, restore?.scroll ?? 0)
    return () => { request.current++; pending.current?.abort() }
  }, [restore])
  // Keep only this history entry's search, without writing dietary choices to history.
  useLayoutEffect(() => {
    const snapshot = { key, userId, draft, query, tab, filters, dietary, radiusKm, alternate, scroll: window.scrollY }
    visit.current = snapshot
    return () => { snapshot.scroll = window.scrollY }
  }, [visit, key, userId, draft, query, tab, filters, dietary, radiusKm, alternate])

  const props = { zh, userId, query, tab, filters, change, clearSearch, setTab, alternate, setAlternate,
    dietary, radiusKm: filters.interpreted?.radiusKm ?? radiusKm }
  return <div className="home-feed search-page">
    <h1 className="sr-only">{t('Search', '搜索')}</h1>
    <div className="search-entry" role="search">
      <button aria-label={t('Back', '返回')} onClick={() => state?.fromHome ? navigate(-1) : navigate('/', { replace: true })}>
        <ArrowLeft size={22} />
      </button>
      <div className="search-field">
        <Search size={22} aria-hidden="true" />
        <input type="search" ref={input} value={draft} onChange={event => edit(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') void submit(draft)
            if (event.key === 'Escape' && draft) clearSearch()
          }}
          placeholder={searchPlaceholder(zh)} aria-label={searchPlaceholder(zh)} autoComplete="off" />
        {draft && <button onClick={clearSearch} aria-label={t('Clear search', '清空搜索')}>
          <X size={19} />
        </button>}
        <button className="voice-button" aria-label={voiceLabel} title={voiceLabel}
          aria-pressed={voice.listening} onClick={voice.toggle}>
          <Mic size={22} />
        </button>
        <button className="search-submit" aria-label={t('Search', '搜索')} onClick={() => submit(draft)}>
          <Search size={20} /><span>{t('Search', '搜索')}</span>
        </button>
      </div>
    </div>
    <PersistentFilters catalog={catalog} profile={profile} zh={zh} dietary={dietary} setDietary={setDietary}
      radiusKm={props.radiusKm} setRadiusKm={value => {
        if (filters.interpreted?.radiusKm != null) {
          change({ ...filters, interpreted: { ...filters.interpreted, radiusKm: undefined } })
        }
        setRadiusKm(value)
      }} />
    {voice.message && <p className="intent-warning" role="status">{voice.message}</p>}
    {failed && <p className="intent-warning" role="status">
      {t("Couldn't interpret this request. Try a shorter keyword or one of the examples.", '未能识别该需求，请尝试更短的关键词或示例。')}
      {' '}{t('No additional dietary requirements were applied.', '未应用额外的饮食要求。')}
    </p>}
    {!query.trim() ? <section className="search-examples">
      <h2>{t('Try asking', '试试这样问')}</h2>
      {examples(location, zh).map(suggestion =>
        <button key={suggestion} onClick={() => { edit(suggestion); input.current?.focus() }}>
          <ArrowUpRight size={19} aria-hidden="true" />
          {suggestion}
          <span aria-hidden="true">{t('Use suggestion', '使用建议')}</span>
        </button>)}
    </section> : catalog ? <CatalogSearchResults {...props} catalog={catalog} restore={restore} />
      : <FixtureResults {...props} />}
  </div>
}

export type ResultsProps = {
  zh: boolean
  userId: string
  query: string
  tab: Tab
  filters: SearchFilters
  change: (filters: SearchFilters) => void
  dietary: SharedCatalogFilters
  radiusKm: RadiusKm
  alternate: boolean
  setAlternate: (value: boolean) => void
  clearSearch: () => void
  setTab: (tab: Tab) => void
}

function FixtureResults({ zh, userId, query, tab, filters, change, dietary, radiusKm, alternate, setAlternate, clearSearch, setTab }: ResultsProps) {
  const { data, dataVersion, profile, day } = useEligibility()
  const [selected, select] = useState<string>()
  const { interpreted } = filters
  const controls = filterControls(data, zh, filters, change)
  const result = useMemo(() => {
    const effective = searchProfile(profile, interpreted, dietary)
    return checkEligibility(effective, { data, asOf: day })
  }, [profile, interpreted, dietary, data, day])
  const ingredients = useMemo(() => new Map(data.ingredients.map(i => [i.id, i])), [data, dataVersion])
  const results = useMemo(() => searchCatalog(result, ingredients, query, filters, { radiusKm, nearest: !alternate }),
    [result, ingredients, query, filters, radiusKm, alternate])
  const { counts, pending, empty } = summary(results, tab)
  const keyword = interpreted?.search ?? query.trim()
  const browse = result.criteria.mode === 'browse'
  const clear = () => change(clearFilters(filters, tab))
  const t = (en: string, cn: string) => zh ? cn : en
  const labels = { all: t('All', '全部'), dishes: t('Dishes', '菜品'), restaurants: t('Restaurants', '餐厅') }

  const distance = (row: DishHit) => row.dish.mock && row.restaurant.mock ? previewDistanceMeters[row.restaurantId] : undefined
  const detail = selected && [...results.dishes.matches, ...results.dishes.pending].find(row => dishKey(row) === selected)
  function group(type: 'dishes' | 'restaurants', status: 'matches' | 'pending') {
    const total = results[type][status].length
    if (!total || tab !== 'all' && tab !== type) return null
    const limit = tab === 'all' && (results.hasKeyword || type === 'restaurants') ? 3 : total
    return <section className={'search-group ' + (type === 'dishes' ? 'discover-page' : 'taste-of-home')}>
      {tab === 'all' && <div className="search-title">
        <h2>{labels[type]}</h2>
        {total > limit && <button onClick={() => { setTab(type); window.scrollTo(0, 0) }}
          aria-label={t('View all ' + labels[type].toLowerCase(), '查看全部' + labels[type])}>
          {t('View all', '查看全部')}<ArrowRight size={16} />
        </button>}
      </div>}
      <div className="cards grid sm:grid-cols-2 lg:grid-cols-3">
        {type === 'dishes' ? results.dishes[status].slice(0, limit).map(row =>
          <DishCard key={dishKey(row)} item={row} zh={zh} browse={browse} familiar={[]}
            distanceMeters={distance(row)} open={() => select(dishKey(row))} />)
          : results.restaurants[status].slice(0, limit).map(row =>
            <RestaurantCard key={row.restaurantId} item={row} zh={zh} browse={browse} userId={userId}
              signatureOnly={row.signatureOnly} cuisines={filters.cuisines} />)}
      </div>
    </section>
  }

  return <>
    <SearchNavigation {...{ zh, tab, setTab, counts, alternate, setAlternate }} />
    {interpreted && <InterpretedFilters zh={zh} controls={controls} filters={filters} change={change} clear={clearSearch} />}
    <SearchFilterBar tab={tab} zh={zh} data={data} filters={filters} controls={controls} clear={clear} />
    <div role="status" aria-atomic="true">
      {empty && empty !== 'pending' ? <div className="empty-results">
        <SearchX size={30} />
        <h2>{empty === 'keyword' && !results.hasKeyword ? t('No listings available yet.', '暂无收录。')
          : empty === 'keyword' ? t('No results found for “' + keyword + '”.', '未找到与“' + keyword + '”相关的结果。')
          : empty === 'diet' ? t('We found matching results, but none meet your dietary requirements.', '找到了相关结果，但均不符合你的饮食要求。')
          : t('No results match your current filters.', '暂无符合当前筛选条件的结果。')}</h2>
        {results.hasKeyword && empty === 'keyword' && <p>{t('Try another dish or restaurant name.', '请尝试其他菜品或餐厅名称。')}</p>}
      </div> : <>
        <span className="sr-only">{labels[tab]} · {counts[tab]}</span>
        <p className="scope">
          {data.restaurants.some(r => r.mock) && t('Mock data for demos only. ', '模拟数据，仅供演示。')}
          {browse && t('Browsing without dietary checks. ', '仅浏览，尚未核对饮食要求。')}
          {empty === 'pending' && t('Matching results require further verification.', '相关结果需要进一步核实。')}
        </p>
      </>}
    </div>
    {group('dishes', 'matches')}
    {group('restaurants', 'matches')}
    {!!pending && <section className="search-pending">
      <h2><CircleHelp size={21} />{t('Needs Confirmation', '待核实')} ({pending})</h2>
      {group('dishes', 'pending')}
      {group('restaurants', 'pending')}
    </section>}
    {detail && <DishDetails item={detail} restaurant={detail.restaurant} ingredients={ingredients}
      criteria={result.criteria} distanceMeters={distance(detail)} zh={zh} extras={[]} close={() => select(undefined)}
      userId={userId} cuisines={filters.cuisines} review={detail.status === 'NEEDS_CONFIRMATION'} />}
  </>
}
