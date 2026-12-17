import { useEffect, useMemo, useState } from 'react'
import type { Catalog, MatchingResult } from '../matching/types'
import { discoverInput, pendingDishes, visibleInput, type DiscoverCandidate, type DiscoverFilter, type DiscoverInput } from './adapter'
import { createRankingSession, type Ranker } from './ranking'
import { applyExtras, filterDishes, type Extra, type Filters } from './discoverFilters'

type Options = { filter?: DiscoverFilter; rank?: Ranker; filters: Filters; extras: Extra[] }

export function useDiscover(result: MatchingResult, data: Catalog, cuisines: string[], { filter, rank, filters, extras }: Options) {
  const pool = useMemo(() => discoverInput(result, data), [result, data])
  const ingredients = useMemo(() => new Map(data.ingredients.map(i => [i.id, i])), [data, result])
  const scope = useMemo(() => visibleInput(pool, cuisines, filter), [pool, cuisines, filter])
  const review = useMemo(() => pendingDishes(result).filter(item =>
    !cuisines.length || item.restaurant.cuisineTags?.some(id => cuisines.includes(id))), [result, cuisines])
  const visible = useMemo(() => ({
    ...scope, candidates: applyExtras(filterDishes(scope.candidates, filters), extras, ingredients),
  }), [scope, filters, extras, ingredients])
  const pending = useMemo(() => applyExtras(filterDishes(review, filters), extras, ingredients),
    [review, filters, extras, ingredients])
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
  return { pool, scope, matches, pending, review, ingredients }
}
