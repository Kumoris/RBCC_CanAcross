import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { catalog } from '../data/catalog'
import { createEligibilitySelector, type SessionInput } from './selector'

const guangzhou = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
const today = () => guangzhou.format(new Date())
type Input = Omit<SessionInput, 'asOf'>
const Session = createContext<(Input & { select: ReturnType<typeof createEligibilitySelector> }) | null>(null)

// Mount above Routes so navigation does not discard the last check. Merely
// providing the session (e.g. in Settings) does not inspect the catalog.
export function EligibilityProvider({ userId, profile, data = catalog, dataVersion, children }:
  Omit<Input, 'data'> & { data?: Input['data']; children: ReactNode }) {
  const [select] = useState(createEligibilitySelector)
  return <Session.Provider value={{ userId, profile, data, dataVersion, select }}>{children}</Session.Provider>
}

export function useEligibilitySession() {
  const session = useContext(Session)
  if (!session) throw new Error('Missing eligibility provider')
  return session
}

export function useGuangzhouDay() {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const refresh = () => setDay(today())
    const midnight = Date.parse(day + 'T00:00:00+08:00') + 86_400_000
    const timer = window.setTimeout(refresh, Math.max(0, midnight - Date.now() + 50))
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [day])
  return day
}

export function useEligibility() {
  const session = useEligibilitySession()
  const day = useGuangzhouDay()
  return { result: session.select({ ...session, asOf: day }), profile: session.profile,
    data: session.data, dataVersion: session.dataVersion, day }
}
