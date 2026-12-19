import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { useEligibility, useEligibilitySession, useGuangzhouDay } from '../eligibility/EligibilityProvider'
import { HomeTabs } from '../HomeTabs'
import { DishPhotoError } from '../restaurant/presentation'
import type { TasteRequest, TasteResult } from './guangzhou'

const City = createContext<TasteResult | null>(null)

export function useTasteSnapshot(enabled: boolean, view: TasteRequest['view'] = 'taste') {
  const { userId, profile } = useEligibilitySession()
  const day = useGuangzhouDay()
  const { restaurantMatching, crossCulturalRecommendation, answers } = profile
  // Recalculate once for a burst of failed thumbnails. A new visit retries them.
  const [unavailableImages, setUnavailable] = useState<string[]>([])
  const [failures, setFailures] = useState<string[]>([])
  const reportFailure = useCallback((src: string) => {
    setFailures(previous => previous.includes(src) ? previous : [...previous, src])
  }, [])
  useEffect(() => {
    if (!failures.length) return
    const timer = setTimeout(() => setUnavailable(failures), 150)
    return () => clearTimeout(timer)
  }, [failures])
  // A language or avatar edit does not invalidate a decision. In particular
  // navigation between list and menu never starts a second round of matching.
  const request = JSON.stringify({ day, restaurantMatching, crossCulturalRecommendation,
    completed: answers.completed, view, unavailableImages } satisfies TasteRequest)
  const [retry, setRetry] = useState(0)
  const [snapshot, setSnapshot] = useState<{ request: string; userId: string; value: TasteResult | null }>()
  const mock = import.meta.env.VITE_CATALOG === 'mock'
  useEffect(() => {
    if (mock || !enabled) return
    let active = true
    const worker = new Worker(new URL('./taste.worker.ts', import.meta.url), { type: 'module' })
    function done(value: TasteResult | null) {
      if (active) setSnapshot({ request, userId, value })
      worker.terminate()
    }
    worker.onmessage = event => done(event.data)
    worker.onerror = () => done(null)
    worker.postMessage(JSON.parse(request))
    return () => {
      active = false
      worker.terminate()
    }
  }, [request, userId, retry, mock, enabled])

  const value = snapshot?.request === request && snapshot.userId === userId ? snapshot.value : undefined
  return { value, mock, userId, reportFailure, reload: () => { setSnapshot(undefined); setRetry(n => n + 1) } }
}

export function TasteLayout({ zh }: { zh: boolean }) {
  const { value, mock, userId, reload, reportFailure } = useTasteSnapshot(true)
  if (mock) return <Outlet />
  if (value) return <City.Provider value={value}>
    <DishPhotoError.Provider value={reportFailure}><Outlet /></DishPhotoError.Provider>
  </City.Provider>
  return <div className="home-feed taste-of-home hometown-feed">
    <HomeTabs active="taste-of-home" userId={userId} zh={zh} />
    <div className="taste-loading" role="status">
      {value === undefined ? zh ? '正在核对广州餐厅菜单…' : 'Checking Guangzhou menus…' : <>
        {zh ? '广州餐厅数据暂时无法加载。' : 'Guangzhou restaurants are unavailable.'}
        <button onClick={reload}>{zh ? '重试' : 'Retry'}</button>
      </>}
    </div>
  </div>
}

// Old demo links and explicit mock mode retain the original in-memory session.
type Render = { children: (snapshot: TasteResult) => ReactNode }
function Demo({ children }: Render) {
  const { data, result, day } = useEligibility()
  return children({ ingredients: data.ingredients, result, day })
}
export function TasteData({ children }: Render) {
  const city = useContext(City)
  return city ? children(city) : <Demo>{children}</Demo>
}
