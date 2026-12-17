import { useEffect, useMemo, useState } from 'react'
import type { Catalog, MatchingResult } from '../matching/types'
import { discoverInput, pendingDishes, visibleInput, type DiscoverCandidate, type DiscoverFilter, type DiscoverInput } from './adapter'
import { createRankingSession, type Ranker } from './ranking'

type Options = { filter?: DiscoverFilter; rank?: Ranker }

export function useDiscover(result: MatchingResult, data: Catalog, cuisines: string[], { filter, rank }: Options) {
  const pool = useMemo(() => discoverInput(result, data), [result, data])
  const visible = useMemo(() => visibleInput(pool, cuisines, filter), [pool, cuisines, filter])
  const pending = useMemo(() => pendingDishes(result).filter(item =>
    !cuisines.length || item.restaurant.cuisineTags?.some(id => cuisines.includes(id))), [result, cuisines])
  const [session] = useState(createRankingSession)
  const [response, setResponse] = useState<{ input: DiscoverInput; rank: Ranker; rows: DiscoverCandidate[] }>()

  useEffect(() => {
    if (!rank || !visible.candidates.length) return
    let active = true
    // On failure keep the filtered, eligible base order.
    void session.run(result, visible, rank).then(rows => {
      if (active && rows) setResponse({ input: visible, rank, rows })
    }).catch(() => { if (active) setResponse(undefined) })
    return () => {
      active = false
      session.invalidate()
    }
  }, [session, result, visible, rank])

  const matches = response?.input === visible && response.rank === rank ? response.rows : visible.candidates
  return { matches, pending }
}
