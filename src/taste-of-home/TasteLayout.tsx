import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { useEligibility, useEligibilitySession, useGuangzhouDay } from '../eligibility/EligibilityProvider'
import { HomeTabs } from '../HomeTabs'
import type { TasteRequest, TasteResult } from './guangzhou'

const City = createContext<TasteResult | null>(null)

export function TasteLayout({ zh }: { zh: boolean }) {
  const { userId, profile } = useEligibilitySession()
  const day = useGuangzhouDay()
  const { restaurantMatching, crossCulturalRecommendation, answers } = profile
  // A language or avatar edit does not invalidate a decision. In particular
  // navigation between list and menu never starts a second round of matching.
  const request = JSON.stringify({ day, restaurantMatching, crossCulturalRecommendation,
    completed: answers.completed } satisfies TasteRequest)
  const [retry, setRetry] = useState(0)
  const [snapshot, setSnapshot] = useState<{ request: string; userId: string; value: TasteResult | null }>()
  const mock = import.meta.env.VITE_CATALOG === 'mock'
  useEffect(() => {
    if (mock) return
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
  }, [request, userId, retry, mock])

  if (mock) return <Outlet />
  const value = snapshot?.request === request && snapshot.userId === userId ? snapshot.value : undefined
  if (value) return <City.Provider value={value}><Outlet /></City.Provider>
  return <div className="home-feed taste-of-home hometown-feed">
    <HomeTabs active="taste-of-home" userId={userId} zh={zh} />
    <div className="taste-loading" role="status">
      {value === undefined ? zh ? '正在核对广州餐厅菜单…' : 'Checking Guangzhou menus…' : <>
        {zh ? '广州餐厅数据暂时无法加载。' : 'Guangzhou restaurants are unavailable.'}
        <button onClick={() => { setSnapshot(undefined); setRetry(n => n + 1) }}>{zh ? '重试' : 'Retry'}</button>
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
