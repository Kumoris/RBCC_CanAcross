import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { queryDishes, queryVenues, type DishesQueryResponse, type VenuesQueryResponse } from '../api/catalogApi'
import { tasteKeys, type SharedCatalogFilters } from '../discover/filters/model'
import { useEligibilitySession } from '../eligibility/EligibilityProvider'
import { useUserLocation, type RadiusKm } from '../location/LocationProvider'
import { catalogSearchParams } from '../search/catalogSearch'
import { intentFilters } from '../search/searchIntent'
import type { ParsedSearchIntent } from '../search/mockIntentParser'
import { ChatResults, type ResultPage } from './ChatResults'
import './chat.css'

import { clearDeviceChats, listChats, readChat, writeChat, type ChatSummary } from './chatHistory'

type SelectionPlan = { count: number; rank: string; excludedCuisines?: string[] }
type Lookup = {
  params: ReturnType<typeof catalogSearchParams>
  position: { lat: number; lon: number; radiusKm: RadiusKm; sortBy: 'distance' }
  intent: ParsedSearchIntent['intent']
  userId: string
}
export type Message = { role: 'user' | 'assistant'; text: string; selection?: SelectionPlan; pendingKey?: string; result?: ResultPage; lookup?: Lookup }
type Props = { userId: string; setDraft: (value: string) => void; dietary: SharedCatalogFilters; radiusKm: RadiusKm }

async function loadResults(lookup: Lookup, offset: number, pageSignal: AbortSignal): Promise<ResultPage> {
  const { params, position, intent } = lookup
  const paging = { ...position, offset, limit: 10 }
  const pages = await Promise.all([
    intent === 'restaurants' ? null : queryDishes({ ...params.dishes, ...paging }, pageSignal),
    intent === 'dishes' ? null : queryVenues({ ...params.venues, ...paging }, pageSignal),
  ] as const)
  return formatResults(lookup, pages, offset, paging.limit)
}

function formatResults({ params, position, userId }: Lookup, pages: [DishesQueryResponse | null, VenuesQueryResponse | null], offset: number, limit: number): ResultPage {
  const [dishes, venues] = pages
  const items = [
    ...(dishes?.items.map(item => ({ kind: 'dish' as const, item, browse: dishes.criteria.mode === 'browse' })) ?? []),
    ...(venues?.items.map(item => ({ kind: 'venue' as const, item, browse: venues.criteria.mode === 'browse',
      restricted: venues.criteria.mode === 'restricted' })) ?? []),
  ]
  return { items, detail: { ...params.dishes, userId, radiusOverride: position.radiusKm },
    total: pages.reduce((sum, page) => sum + (page?.pagination.total ?? 0), 0),
    next: pages.some(page => page?.pagination.hasMore) ? offset + limit : null }
}

export function useSearchChat({ userId, setDraft, dietary, radiusKm }: Props) {
  const thread = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const previous = useRef<ParsedSearchIntent | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { profile } = useEligibilitySession()
  const { location } = useUserLocation()
  const [history, setHistory] = useState<ChatSummary[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [storageError, setStorageError] = useState('')
  const version = useRef(0)
  useEffect(() => {
    let current = true
    const refresh = () => listChats(userId).then(rows => { if (current) setHistory(rows) })
      .catch(() => { if (current) setStorageError('Chat history is unavailable in this browser.') })
    void refresh()
    window.addEventListener('focus', refresh)
    return () => { current = false; window.removeEventListener('focus', refresh); version.current++ }
  }, [userId])

  const historyChannel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('canacross-search-history')
    historyChannel.current = channel
    channel.onmessage = event => {
      if (event.data === 'cleared') {
        reset()
        setHistory([])
        setDraft('')
        setStorageError('')
      }
    }
    return () => { channel.close(); historyChannel.current = null }
  }, [userId, setDraft])

  async function clearHistory() {
    request.current?.abort()
    try {
      await clearDeviceChats()
      reset()
      setHistory([])
      setStorageError('')
      historyChannel.current?.postMessage('cleared')
      return true
    } catch {
      setBusy(false)
      request.current = null
      setStorageError('Could not clear chat history. Please try again.')
      return false
    }
  }
  async function reopen(id: string) {
    reset()
    const generation = version.current
    setBusy(true)
    try {
      const saved = await readChat(userId, id)
      if (generation !== version.current || !saved) return
      setActiveId(id)
      setMessages(saved.messages)
      previous.current = saved.previous
    } catch {
      if (generation === version.current) setError('Could not open this conversation.')
    } finally {
      if (generation === version.current) setBusy(false)
    }
  }
  function reset() {
    version.current++
    setActiveId(null)
    request.current?.abort()
    request.current = null
    previous.current = null
    setMessages([])
    setError('')
    setBusy(false)
  }

  useLayoutEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (thread.current) thread.current.scrollTop = thread.current.scrollHeight }, [messages, busy, error])

  async function send(value: string) {
    const text = value.trim()
    if (!text || text.length > 1000 || request.current) return
    const id = activeId ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
    setActiveId(id)
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(true)
    setError('')
    setDraft('')
    setMessages([...messages, { role: 'user', text }])
    try {
      const response = await fetch('/api/v1/search/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal, body: JSON.stringify({ text, locale: 'en', previous: previous.current, pendingKey: messages.at(-1)?.pendingKey, selection: messages.at(-1)?.selection,
          context: { ...catalogSearchParams(profile, '', intentFilters({ intent: 'all' }, true), dietary).dishes,
            lat: location.latWgs84, lon: location.lonWgs84, radiusKm,
            locationSource: location.source,
            ...Object.fromEntries(tasteKeys.filter(key => dietary.explicitTaste?.includes(key)).map(key => [key, dietary[key]])),
            profileTaste: Object.fromEntries(tasteKeys.filter(key => !dietary.explicitTaste?.includes(key)).map(key => [key, dietary[key]])) },
          history: messages.slice(-6).map(m => ({ role: m.role, text: ([m.text, m.result?.items[0]?.item.nameEn].filter(Boolean).join(' ')).slice(0, 400) })) }) })
      if (!response.ok) throw new Error('Chat unavailable')
      const { reply, filters, pages, searchState, pendingKey, selection, selectedIds } = await response.json() as { reply: string; pendingKey?: string; selection?: SelectionPlan; selectedIds?: string[]; searchState?: ParsedSearchIntent | null; filters: ParsedSearchIntent | null; pages: [DishesQueryResponse | null, VenuesQueryResponse | null] }
      const lines = [reply]
      const answer: Message = { role: 'assistant', text: reply, pendingKey, selection }
      if (filters) {
        const params = catalogSearchParams(profile, text, intentFilters(filters, true), dietary)
        const position = { lat: location.latWgs84, lon: location.lonWgs84, radiusKm: filters.radiusKm ?? radiusKm, sortBy: 'distance' as const }
        answer.lookup = { params, position, intent: filters.intent, userId }
        answer.result = formatResults(answer.lookup, pages, 0, 10)
        if (selectedIds) {
          const order = new Map(selectedIds.map((id, index) => [id, index]))
          const index = (row: ResultPage['items'][number]) => order.get(row.kind === 'dish' ? row.item.dishId : row.item.venueId) ?? Infinity
          answer.result.items.sort((a,b) => index(a) - index(b))
        }
        if (filters.unsupportedRequirements?.length) lines.push('Filters not applied: ' + filters.unsupportedRequirements.join(', '))
      }
      answer.text = lines.join('\n')
      if (!signal.aborted) {
        previous.current = searchState ?? filters ?? previous.current
        const completed: Message[] = [...messages, { role: 'user', text }, answer]
        setMessages(completed)
        const summary = { id, userId, title: completed[0].text, updated: Date.now() }
        try {
          await writeChat(summary, completed, previous.current)
          setHistory(rows => [summary, ...rows.filter(row => row.id !== id)].sort((a,b) => b.updated - a.updated))
          setStorageError('')
        } catch {
          setStorageError('This conversation could not be saved in this browser.')
        }
      }
    } catch {
      if (!signal.aborted) {
        setMessages(messages)
        setDraft(text)
        setError('Search unavailable. Please try sending again.')
      }
    } finally {
      if (!signal.aborted) { request.current = null; setBusy(false) }
    }
  }
  const conversation = <>
    <div className="ca-chat-thread" ref={thread} role="log" aria-live="polite">
      {!messages.length && <p className="assistant">What would you like to eat, and how far would you like to go?</p>}
      {messages.map((m, i) => <Fragment key={activeId + ":" + i}><p className={m.role}>{m.text}</p>
        {m.result && m.result.total > 0 && m.lookup && <ChatResults first={m.result} load={(offset, signal) => loadResults(m.lookup!, offset, signal)} />}
      </Fragment>)}
      {busy && <p className="assistant">Searching…</p>}
    </div>
    {error && <p className="ca-chat-error" role="status">{error}</p>}
  </>
  return { conversation, send, busy, reset, history, activeId, reopen, clearHistory, storageError }
}
