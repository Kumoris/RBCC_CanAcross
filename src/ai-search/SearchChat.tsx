import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, Mic, Sparkles } from 'lucide-react'
import { queryDishes, queryVenues } from '../api/catalogApi'
import type { SharedCatalogFilters } from '../discover/filters/model'
import { useEligibilitySession } from '../eligibility/EligibilityProvider'
import { useUserLocation, type RadiusKm } from '../location/LocationProvider'
import { catalogSearchParams } from '../search/catalogSearch'
import { intentFilters } from '../search/searchIntent'
import type { ParsedSearchIntent } from '../search/mockIntentParser'
import { useVoiceInput } from '../search/useVoiceInput'
import './chat.css'

type Message = { role: 'user' | 'assistant'; text: string }
type Props = { zh: boolean; dietary: SharedCatalogFilters; radiusKm: RadiusKm; leave: () => void }

export function SearchChat({ zh, dietary, radiusKm, leave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const previous = useRef<ParsedSearchIntent | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { profile } = useEligibilitySession()
  const { location } = useUserLocation()
  const t = (en: string, cn: string) => zh ? cn : en
  const voice = useVoiceInput(zh, text => void send(text), setDraft)

  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => { node.close(); request.current?.abort() }
  }, [])
  useEffect(() => { if (thread.current) thread.current.scrollTop = thread.current.scrollHeight }, [messages, busy, error])

  async function send(value: string) {
    const text = value.trim()
    if (!text || text.length > 1000 || request.current) return
    voice.cancel()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(true)
    setError('')
    setDraft('')
    setMessages([...messages, { role: 'user', text }])
    try {
      const response = await fetch('/api/v1/search/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal, body: JSON.stringify({ text, locale: zh ? 'zh' : 'en', previous: previous.current,
          history: messages.slice(-6).map(m => ({ role: m.role, text: m.text.slice(0, 400) })) }) })
      if (!response.ok) throw new Error('Chat unavailable')
      const { reply, filters } = await response.json() as { reply: string; filters: ParsedSearchIntent | null }
      const lines = [reply]
      if (filters) {
        const params = catalogSearchParams(profile, text, intentFilters(filters, true), dietary)
        const position = { lat: location.latWgs84, lon: location.lonWgs84, radiusKm: filters.radiusKm ?? radiusKm, limit: 3, sortBy: 'distance' as const }
        const pages = await Promise.all([
          filters.intent === 'restaurants' ? null : queryDishes({ ...params.dishes, ...position }, signal),
          filters.intent === 'dishes' ? null : queryVenues({ ...params.venues, ...position }, signal),
        ])
        let total = 0
        for (const [index, page] of pages.entries()) {
          if (!page?.items.length) continue
          total += page.pagination.total
          lines.push((index ? t('Restaurants', '餐厅') : t('Dishes', '菜品')) + ' · ' + page.pagination.total)
          for (const row of page.items) lines.push('• ' + (zh ? row.nameZh : row.nameEn) +
            (row.status === 'NEEDS_CONFIRMATION' ? t(' (needs confirmation)', '（待核实）') : ''))
        }
        if (!total) lines.push(t('No catalog matches. Would you like to change the cuisine or distance?', '目录中没有匹配结果。想换个菜系或调整距离吗？'))
        if (filters.unsupportedRequirements?.length) lines.push(t('Filters not applied: ', '未应用的条件：') + filters.unsupportedRequirements.join('、'))
        previous.current = filters
      }
      if (!signal.aborted) setMessages(items => [...items, { role: 'assistant', text: lines.join('\n') }])
    } catch {
      if (!signal.aborted) {
        setMessages(messages)
        setDraft(text)
        setError(t('Search unavailable. Please try sending again.', '本次搜索未完成，请重新发送。'))
      }
    } finally {
      if (!signal.aborted) { request.current = null; setBusy(false) }
    }
  }
  return <dialog className="ca-chat" ref={dialog} aria-labelledby="chat-title" onCancel={e => { e.preventDefault(); leave() }}>
    <header><h1 id="chat-title">{t('CanAcross search', 'CanAcross 搜索')}</h1>
      <button className="ca-ai-toggle active" aria-pressed="true" onClick={leave}><Sparkles size={16}/>{t('AI mode', 'AI模式')}</button>
    </header>
    <div className="ca-chat-thread" ref={thread} role="log" aria-live="polite">
      {!messages.length && <p className="assistant">{t('What would you like to eat, and how far would you like to go?', '想吃什么？可以告诉我口味和想去的距离。')}</p>}
      {messages.map((m, i) => <p className={m.role} key={i}>{m.text}</p>)}
      {busy && <p className="assistant">{t('Searching…', '正在查询…')}</p>}
    </div>
    <footer>{(error || voice.message) && <p role="status">{error || voice.message}</p>}
      <form onSubmit={e => { e.preventDefault(); void send(draft) }}>
        <input autoFocus aria-label={t('Message', '消息')} placeholder={t('Ask about food or restaurants…', '询问菜品或餐厅…')} maxLength={1000}
          value={draft} disabled={busy} onChange={e => { voice.cancel(); setDraft(e.target.value) }} />
        <button type="button" disabled={busy} aria-pressed={voice.listening} aria-label={voice.listening ? t('Finish and search','完成并搜索') : t('Voice input','语音输入')} onClick={voice.toggle}><Mic size={19}/></button>
        <button className="send" disabled={busy || !draft.trim()} aria-label={t('Send','发送')}><ArrowUp size={20}/></button>
      </form>
    </footer>
  </dialog>
}
