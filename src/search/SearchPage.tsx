import type { CatalogMeta } from '../api/catalogApi'
import { CatalogSearchResults } from './CatalogSearchResults'
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CircleHelp, Mic, Search, SearchX, Sparkles, X } from 'lucide-react'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { DishCard } from '../discover/DiscoverPage'
import { DishDetails } from '../discover/DishDetails'
import { dishKey } from '../discover/adapter'
import { checkEligibility } from '../eligibility/check'
import { useEligibility } from '../eligibility/EligibilityProvider'
import { RestaurantCard } from '../taste-of-home/RestaurantCard'
import { InterpretedFilters } from './InterpretedFilters'
import { examples, parseSearchIntent } from './mockIntentParser'
import { intentFilters, searchPlaceholder, searchProfile } from './searchIntent'
import { filterControls, SearchFilterBar } from './SearchFilters'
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
  browsing?: boolean
}

type Props = { catalog?: CatalogMeta | null; zh: boolean; userId: string; visit: RefObject<SearchVisit | null> }

export function SearchPage({ catalog, zh, userId, visit }: Props) {
  const { key, state } = useLocation()
  const navigate = useNavigate()
  const [restore] = useState(() => visit.current?.key === key && visit.current.userId === userId ? visit.current : null)
  const [query, setQuery] = useState(restore?.query ?? '')
  const [tab, setTab] = useState<Tab>(restore?.tab ?? 'all')
  const [filters, change] = useState(restore?.filters ?? noFilters)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [browsing, setBrowsing] = useState(restore?.browsing ?? false)
  const [failed, setFailed] = useState(false)
  const { interpreted } = filters
  const asking = !query.trim() && tab === 'all' && !browsing
  const t = (en: string, cn: string) => zh ? cn : en

  const voice = useVoiceInput(zh, text => {
    edit(text)
    void interpret(text, false)
  })
  const voiceLabel = voice.listening ? t('Cancel voice input', '取消语音输入') : t('Voice input', '语音输入')

  function edit(value: string) {
    voice.cancel()
    request.current++
    setQuery(value)
    setBrowsing(false)
    setFailed(false)
    if (interpreted || !value.trim()) {
      change(noFilters)
      setTab('all')
    }
  }

  async function interpret(value: string, explicit: boolean) {
    voice.cancel()
    const id = ++request.current
    const parsed = await parseSearchIntent(value)
    if (id !== request.current) return
    if (!parsed) {
      // A warning only. Unrecognized text never creates dietary filters.
      if (explicit || /\b(allerg\w*|without|avoid|no|vegan|vegetarian|halal|kosher)\b|过敏|不吃|不要|忌口|素食|清真/i.test(value)) {
        setFailed(true)
      }
      return
    }
    setFailed(false)
    setQuery(value)
    setTab(parsed.intent)
    change(intentFilters(parsed, !!catalog))
  }

  function clearSearch() {
    edit('')
    input.current?.focus()
  }

  useLayoutEffect(() => {
    if (!restore) input.current?.focus({ preventScroll: true })
    window.scrollTo(0, restore?.scroll ?? 0)
    return () => { request.current++ }
  }, [restore])
  // Keep one in-memory snapshot, scoped to this history entry and persona.
  useLayoutEffect(() => {
    const snapshot = { key, userId, query, tab, filters, browsing, scroll: window.scrollY }
    visit.current = snapshot
    return () => { snapshot.scroll = window.scrollY }
  }, [visit, key, userId, query, tab, filters, browsing])

  const props = { zh, userId, query, tab, filters, change, asking, clearSearch,
    setTab: (value: Tab) => { setTab(value); setBrowsing(true) } }
  return <div className="home-feed search-page">
    <h1 className="sr-only">{t('Search', '搜索')}</h1>
    <div className="search-entry" role="search">
      <button aria-label={t('Back', '返回')} onClick={() => state?.fromHome ? navigate(-1) : navigate('/', { replace: true })}>
        <ArrowLeft size={22} />
      </button>
      <div className="search-field">
        <Search size={20} aria-hidden="true" />
        <input type="search" ref={input} value={query} onChange={event => edit(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) void interpret(query, false)
            if (event.key === 'Escape' && !event.nativeEvent.isComposing && query) clearSearch()
          }}
          placeholder={searchPlaceholder(zh)} aria-label={searchPlaceholder(zh)} autoComplete="off" />
        {query && <button onClick={clearSearch} aria-label={t('Clear search', '清空搜索')}>
          <X size={19} />
        </button>}
        {query.trim() ? <button className="interpret-button" onClick={() => interpret(query, true)}
          aria-label={t('Interpret search', '识别需求')} title={t('Interpret search', '识别需求')}>
          <Sparkles size={20} />
        </button> : <button className="voice-button" aria-label={voiceLabel} title={voiceLabel}
          aria-pressed={voice.listening} onClick={voice.toggle}>
          <Mic size={20} />
        </button>}
      </div>
    </div>
    {voice.message && <p className="intent-warning" role="status">{voice.message}</p>}
    {asking && <section className="search-examples">
      <h2>{t('Try asking', '试试这样问')}</h2>
      {examples.map(([en, cn]) => <button key={en} onClick={() => interpret(t(en, cn), true)}>
        {t(en, cn)}
      </button>)}
    </section>}
    {failed && <p className="intent-warning" role="status">
      {t("Couldn't interpret this request. Try a shorter keyword or one of the examples.", '未能识别该需求，请尝试更短的关键词或示例。')}
      {' '}{t('No additional dietary requirements were applied.', '未应用额外的饮食要求。')}
    </p>}
    {catalog ? <CatalogSearchResults {...props} catalog={catalog} restore={restore} />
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
  asking: boolean
  clearSearch: () => void
  setTab: (tab: Tab) => void
}

function FixtureResults({ zh, userId, query, tab, filters, change, asking, clearSearch, setTab }: ResultsProps) {
  const { result: saved, data, dataVersion, profile, day } = useEligibility()
  const [selected, select] = useState<string>()
  const { interpreted } = filters
  const controls = filterControls(data, zh, filters, change)
  const result = useMemo(() => {
    const effective = searchProfile(profile, interpreted)
    return effective === profile ? saved : checkEligibility(effective, { data, asOf: day })
  }, [profile, interpreted, saved, data, day])
  const ingredients = useMemo(() => new Map(data.ingredients.map(i => [i.id, i])), [data, dataVersion])
  const results = useMemo(() => searchCatalog(result, ingredients, query, filters), [result, ingredients, query, filters])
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
      <div className="search-title">
        <h2>{labels[type]}</h2>
        {total > limit && <button onClick={() => { setTab(type); window.scrollTo(0, 0) }}
          aria-label={t('View all ' + labels[type].toLowerCase(), '查看全部' + labels[type])}>
          {t('View all', '查看全部')}<ArrowRight size={16} />
        </button>}
      </div>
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
    {interpreted && <InterpretedFilters zh={zh} controls={controls} filters={filters} change={change} clear={clearSearch} />}
    <div className="tabs flex search-tabs" role="group" aria-label={t('Search results', '搜索结果')}>
      {(['all', 'dishes', 'restaurants'] as const).map(id =>
        <button key={id} aria-pressed={!asking && tab === id} onClick={() => setTab(id)}>
          {labels[id]} ({counts[id]})
        </button>)}
    </div>
    <SearchFilterBar tab={tab} zh={zh} data={data} profile={profile} browse={saved.criteria.mode === 'browse'}
      filters={filters} controls={controls} clear={clear} />
    {!asking && <>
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
    </>}
    {detail && <DishDetails item={detail} restaurant={detail.restaurant} ingredients={ingredients}
      criteria={result.criteria} distanceMeters={distance(detail)} zh={zh} extras={[]} close={() => select(undefined)}
      userId={userId} cuisines={filters.cuisines} review={detail.status === 'NEEDS_CONFIRMATION'} />}
  </>
}
