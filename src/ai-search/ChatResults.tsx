import { useEffect, useRef, useState } from 'react'

import type { ComponentProps } from 'react'
import type { DishCardItem, VenueSummary } from '../api/catalogApi'
import { CatalogDishCard } from '../discover/CatalogDiscover'
import { DishDetailSheet } from '../discover/DishDetailSheet'
import { CatalogRestaurantCard } from '../taste-of-home/CatalogVenuesPage'

type DishResult = { kind: 'dish'; item: DishCardItem; browse: boolean }
type VenueResult = { kind: 'venue'; item: VenueSummary; browse: boolean; restricted: boolean }
type DetailContext = Pick<ComponentProps<typeof DishDetailSheet>, 'userId' | 'profile' | 'radiusOverride' |
  'cuisines' | 'extras' | 'pausedNeeds' | 'overrideAllergens' | 'religionTabooIds' | 'overrideVeg' | 'overrideVegExtra'>
export type ResultPage = { items: (DishResult | VenueResult)[]; detail: DetailContext; total: number; next: number | null }

export function ChatResults({ first, load }: {
  first: ResultPage
  load: (offset: number, signal: AbortSignal) => Promise<ResultPage>
}) {
  const [selected, select] = useState<DishResult>()
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(first)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function more() {
    if (page.next === null || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError(false)
    try {
      const next = await load(page.next, controller.signal)
      if (!controller.signal.aborted) setPage({ ...next, items: [...page.items, ...next.items] })
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      request.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  return <section className="ca-result-bubble" aria-label="Catalog matches">
    {(expanded ? page.items : page.items.slice(0, 2)).map((row, index) => {
      const preview = !expanded && index === 1
      return <div key={row.kind === 'dish' ? row.item.dishId : row.item.venueId}
        className={preview ? 'ca-result-row ca-half-card' : 'ca-result-row'}>
        <div className="ca-result-clip" inert={preview}>
          {row.kind === 'dish'
            ? <CatalogDishCard discovery item={row.item} zh={false} browse={row.browse} open={() => select(row)} />
            : <CatalogRestaurantCard item={row.item} zh={false} browse={row.browse}
                hasDietaryRules={row.restricted} hasFilters userId={first.detail.userId} cuisines={first.detail.cuisines ?? []} />}
        </div>
      </div>
    })}
    {selected && <DishDetailSheet {...first.detail} dishId={selected.item.dishId} venueId={selected.item.nearestVenue?.venueId} zh={false} browse={selected.browse}
      nearbyVenueCount={selected.item.nearbyVenueCount} fallbackPhoto={selected.item.dishImage ?? undefined}
      showNearbyVenues close={() => select(undefined)} />}
    {first.total > 1 && <button className="ca-result-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show less' : `View all (${first.total})`}
    </button>}
    {expanded && page.next !== null && <button disabled={loading} onClick={more}>{loading ? 'Loading…' : 'Show more'}</button>}
    {error && <span role="status">Could not load more results. Please try again.</span>}
  </section>
}
