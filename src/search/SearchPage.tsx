import type { CatalogMeta } from '../api/catalogApi'
import { CatalogSearchResults } from './CatalogSearchResults'
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { examples } from './mockIntentParser'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleHelp, PanelLeftOpen, PanelLeftClose, Mic, Search, SearchX, X } from 'lucide-react'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { DishCard } from '../discover/DiscoverPage'
import { DishDetails } from '../discover/DishDetails'
import { dishKey } from '../discover/adapter'
import { checkEligibility } from '../eligibility/check'
import { trackTasteChanges, filtersFromProfile, type SharedCatalogFilters } from '../discover/filters/model'
import { useUserLocation, type RadiusKm } from '../location/LocationProvider'
import { useEligibility, useEligibilitySession } from '../eligibility/EligibilityProvider'
import { RestaurantCard } from '../taste-of-home/RestaurantCard'
import { InterpretedFilters } from './InterpretedFilters'
import { useSearchChat } from '../ai-search/SearchChat'
import { searchPlaceholder, searchProfile } from './searchIntent'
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
  const { key, state, search } = useLocation()
  const aiMode = new URLSearchParams(search).get('mode') === 'ai'
  const navigate = useNavigate()
  const { profile } = useEligibilitySession()
  const saved = useUserLocation()
  const [restore] = useState(() => visit.current?.key === key && visit.current.userId === userId ? visit.current : null)
  const [query, setQuery] = useState(restore?.query ?? '')
  const [draft, setDraft] = useState(restore?.draft ?? query)
  const [tab, setTab] = useState<Tab>(restore?.tab ?? 'all')
  const [alternate, setAlternate] = useState(restore?.alternate ?? false)
  const [filters, change] = useState(restore?.filters ?? noFilters)
  const [dietary, setDietary] = useState(() => restore?.dietary ?? initialDietary ?? filtersFromProfile(profile))
  const [radiusKm, setRadiusKm] = useState(restore?.radiusKm === undefined ? saved.radiusKm : restore.radiusKm)
  const chat = useSearchChat({ userId, dietary, radiusKm, setDraft })
  const [conversationOpen, setConversationOpen] = useState(false)
  const [searchTab, setSearchTab] = useState(false)
  const [keyword, setKeyword] = useState('')
  const keywordInput = useRef<HTMLInputElement>(null)
  const historyMenu = useRef<HTMLDetailsElement>(null)
  const openHistoryOnMount = useRef(false)
  const modal = aiMode && conversationOpen
  const input = useRef<HTMLInputElement>(null)
  const t = (en: string, cn: string) => zh ? cn : en
  const voice = useVoiceInput(zh, text => { setDraft(text); void submit(text) }, setDraft)
  const voiceLabel = voice.listening ? t('Finish and search', '完成并搜索') : t('Voice input', '语音输入')
  const keywordVoice = useVoiceInput(zh, searchKeyword, setKeyword)
  useLayoutEffect(() => {
    if (modal && openHistoryOnMount.current && historyMenu.current) {
      openHistoryOnMount.current = false
      historyMenu.current.open = true
      historyMenu.current.querySelector('summary')?.focus()
    }
  }, [modal])

  function selectHistory(id?: string) {
    selectChatTab(false)
    setDraft('')
    setKeyword(chat.history.find(row => row.id === id)?.title ?? '')
    if (id) void chat.reopen(id)
    else chat.reset()
    input.current?.focus()
  }

  function searchKeyword(value: string) {
    if (!value.trim()) return
    setKeyword(value.trim())
    setQuery(value.trim())
    if (filters.interpreted) { change(noFilters); setTab('all') }
  }

  function selectChatTab(showSearch: boolean) {
    voice.cancel()
    keywordVoice.cancel()
    if (showSearch && !searchTab) searchKeyword(keyword)
    setSearchTab(showSearch)
    if (!showSearch) input.current?.focus()
  }

  function edit(value: string) {
    voice.cancel()
    setDraft(value)
    if (!aiMode && !value.trim()) {
      setQuery('')
      change(noFilters)
      setTab('all')
    }
  }

  function submit(value: string) {
    voice.cancel()
    if (!value.trim()) return input.current?.focus()
    if (aiMode) {
      if (value.trim().length > 1000 || chat.busy) return
      if (!conversationOpen || !chat.activeId) setKeyword(value.trim())
      setSearchTab(false)
      setConversationOpen(true)
      void chat.send(value)
      return
    }
    setQuery(value.trim())
    if (filters.interpreted) { change(noFilters); setTab('all') }
    if (window.matchMedia('(pointer: coarse)').matches) input.current?.blur()
  }

  function switchMode(active: boolean) {
    voice.cancel()
    keywordVoice.cancel()
    setSearchTab(false)
    setConversationOpen(false)
    chat.reset()
    navigate(active ? '/search?mode=ai' : '/search', { replace: true, state, preventScrollReset: true })
  }

  function clearSearch() {
    if (modal && searchTab) {
      updateKeyword('')
      keywordInput.current?.focus()
    } else {
      edit('')
      input.current?.focus()
    }
  }

  useLayoutEffect(() => {
    if (searchTab) keywordInput.current?.focus({ preventScroll: true })
  }, [searchTab])

  useLayoutEffect(() => {
    if (!restore && window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
    window.scrollTo(0, restore?.scroll ?? 0)
  }, [restore])
  // Keep only this history entry's search, without writing dietary choices to history.
  useLayoutEffect(() => {
    const snapshot = { key, userId, draft, query, tab, filters, dietary, radiusKm, alternate, scroll: window.scrollY }
    visit.current = snapshot
    return () => { snapshot.scroll = window.scrollY }
  }, [visit, key, userId, draft, query, tab, filters, dietary, radiusKm, alternate])

  function updateKeyword(value: string) {
    keywordVoice.cancel()
    setKeyword(value)
    if (!value.trim()) {
      setQuery('')
      change(noFilters)
      setTab('all')
    }
  }

  function searchField(ordinary: boolean) {
    const activeAI = !ordinary && aiMode
    const text = ordinary ? keyword : draft
    const mic = ordinary ? keywordVoice : voice
    const fieldRef = ordinary ? keywordInput : input
    const micLabel = ordinary ? (mic.listening ? t('Finish and search', '完成并搜索') : t('Voice input', '语音输入')) : voiceLabel
    const readyToSend = activeAI && text.trim().length > 0
    const update = ordinary ? updateKeyword : edit
    const send = ordinary ? searchKeyword : submit
    function clearField() { update(''); fieldRef.current?.focus() }
    return <div className="search-field ca-shared-field">
        <input type="search" enterKeyHint={activeAI ? "send" : "search"} disabled={activeAI && chat.busy} maxLength={activeAI ? 1000 : undefined} ref={fieldRef} value={text} onChange={event => update(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') { event.preventDefault(); send(text) }
            if (event.key === 'Escape' && text) { event.preventDefault(); clearField() }
          }}
          placeholder={activeAI ? t("Ask about food or restaurants…", "询问菜品或餐厅…") : searchPlaceholder(zh)} aria-label={activeAI ? t("Message", "消息") : searchPlaceholder(zh)} autoComplete="off" />
        {text && <button onClick={clearField} aria-label={t('Clear search', '清空搜索')}>
          <X size={19} />
        </button>}
        <button className="voice-button" disabled={activeAI && chat.busy} aria-label={micLabel} title={micLabel}
          aria-pressed={mic.listening} onClick={() => { (ordinary ? voice : keywordVoice).cancel(); mic.toggle() }}>
          <Mic size={22} />
        </button>
        <button className="ca-ai-toggle" aria-pressed={activeAI} title={readyToSend ? t('Send to AI Search', '发送给 AI Search') : 'AI Search'}
          onClick={() => readyToSend ? send(text) : (ordinary ? selectChatTab(false) : switchMode(!activeAI))}>
          {!readyToSend && <Search size={16} aria-hidden="true" />}
          AI Search
          {readyToSend && <ArrowRight size={16} aria-hidden="true" />}
        </button>
        </div>
  }
  const props = { zh, userId, query, tab, filters, change, clearSearch, setTab, alternate, setAlternate,
    dietary, radiusKm: filters.interpreted?.radiusKm ?? radiusKm }
  const ordinaryResults = <>
      <PersistentFilters catalog={catalog} profile={profile} zh={zh} dietary={dietary} setDietary={next => setDietary(prev => trackTasteChanges(prev, next))}
        radiusKm={props.radiusKm} setRadiusKm={value => {
          if (filters.interpreted?.radiusKm != null) {
            change({ ...filters, interpreted: { ...filters.interpreted, radiusKm: undefined } })
          }
          setRadiusKm(value)
        }} />
      {!modal && voice.message && <p className="intent-warning" role="status">{voice.message}</p>}
      {!query.trim() ? <section className="search-examples">
        <h2>{t('Try asking', '试试这样问')}</h2>
        {examples(zh ? saved.location.labelZh : saved.location.labelEn, zh).map(suggestion =>
          <button key={suggestion} onClick={() => { if (searchTab) { updateKeyword(suggestion); keywordInput.current?.focus() } else { edit(suggestion); input.current?.focus() } }}>
            <ArrowUpRight size={19} aria-hidden="true" />
            {suggestion}
            <span aria-hidden="true">{t('Use suggestion', '使用建议')}</span>
          </button>)}
      </section> : catalog ? <CatalogSearchResults {...props} catalog={catalog} restore={restore} />
        : <FixtureResults {...props} />}
  </>
  return <div className="home-feed search-page" data-ai-mode={aiMode || undefined} data-chat-open={modal || undefined}>
    <h1 className="sr-only">{t('Search', '搜索')}</h1>
    <div className="ca-mode-row">
    <div className="search-entry" role="search" inert={aiMode}>
      <button aria-label={t('Back', '返回')} onClick={() => state?.fromHome ? navigate(-1) : navigate('/', { replace: true })}>
        <ArrowLeft size={22} />
      </button>
    </div>
    <dialog open className={modal ? 'ca-chat' : 'ca-mode-inline'} aria-label="AI Search"
      onKeyDown={event => {
        if (aiMode && !historyMenu.current?.open && event.key === 'Escape' && !event.defaultPrevented &&
            (event.target as Element).closest('dialog') === event.currentTarget) {
          event.preventDefault()
          switchMode(false)
        }
      }}>
      {modal && <>
          <details ref={historyMenu} className="ca-chat-menu">
            <summary aria-label={t('Toggle history sidebar', '展开或收起历史侧边栏')} title={t('Toggle history sidebar', '展开或收起历史侧边栏')}>
              <PanelLeftOpen className="ca-expand-icon" size={21} aria-hidden="true" />
              <PanelLeftClose className="ca-collapse-icon" size={21} aria-hidden="true" />
            </summary>
            <div className="ca-chat-menu-panel">
              <button onClick={() => selectHistory()}>{t('New chat', '新对话')}</button>
              <h2>{t('Chat history', '历史对话')}</h2>
              {chat.history.map(row => <button key={row.id} title={row.title}
                aria-current={chat.activeId === row.id ? 'page' : undefined}
                onClick={() => selectHistory(row.id)}>{row.title}</button>)}
              {!chat.history.length && <p>{t('No saved conversations yet.', '还没有已保存的对话。')}</p>}
            </div>
            <button className="ca-clear-history" onClick={async () => {
              if (!window.confirm(t('Clear all saved Agent conversations and recommendations in this browser?', '清空此浏览器保存的所有 Agent 对话和推荐记录？'))) return
              if (await chat.clearHistory()) {
                selectChatTab(false)
                setDraft('')
                setKeyword('')
              }
            }}>{t('Clear device history', '清空设备历史')}</button>
          </details>
        <div className="ca-chat-topbar">
          {searchTab && <div className="ca-keyword-entry search-entry" role="search">
            {searchField(true)}
            {keywordVoice.message && <small role="status">{keywordVoice.message}</small>}
          </div>}
          <div className="ca-view-tabs" role="navigation" aria-label="Search modes">
            <button aria-current={!searchTab ? "page" : undefined} onClick={() => selectChatTab(false)}>AI Mode</button>
            <button aria-current={searchTab ? "page" : undefined} onClick={() => selectChatTab(true)}>Search</button>
            {!searchTab && <button className="ca-return-search" aria-label={t('Return to search results', '返回搜索结果')}
              title={t('Return to search results', '返回搜索结果')} onClick={() => selectChatTab(true)}>
              <ArrowRight size={21} aria-hidden="true" />
            </button>}
          </div>
        </div>
      </>}
      {!(modal && searchTab) && <header className="ca-mode-nav search-entry">
        {searchField(false)}
      </header>}
      {aiMode && !modal && chat.history.length > 0 && <button className="ca-history-launch" onClick={() => {
        openHistoryOnMount.current = true
        setConversationOpen(true)
      }}>{t('Chat history', '历史对话')}</button>}
      {modal && chat.storageError && <small role="status">{chat.storageError}</small>}
      {modal && (searchTab
        ? <div className="ca-ordinary-results">{ordinaryResults}</div>
        : chat.conversation)}
      {modal && !searchTab && voice.message && <p role="status">{voice.message}</p>}
    </dialog>
    </div>
    {!modal && <div className="search-background" inert={aiMode}>{ordinaryResults}</div>}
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
