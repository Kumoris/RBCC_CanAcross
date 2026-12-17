import { memo, useMemo, useState } from 'react'
import { checkEligibility } from '../eligibility/check'
import type { Catalog, MatchingProfile, MatchingResult } from '../matching/types'
import type { DiscoverFilter } from './adapter'
import type { Ranker } from './ranking'
import { DiscoverPage } from './DiscoverPage'
import DiscoverFilters from './FilterBar'
import {
  defaultMode, emptyFilters, extraOptions, hasPreferences, orderDishes, shuffledOrder, toggleFilter,
  type Extra, type Ordering,
} from './discoverFilters'
import { useDiscover } from './useDiscover'
import { sessionNeeds } from './sessionNeeds'
import './discover.css'

type Props = {
  active: boolean
  zh: boolean
  cuisines: string[]
  profile: MatchingProfile
  day: string
  result: MatchingResult
  data: Catalog
  filter?: DiscoverFilter
  rank?: Ranker
}

// The tab owns its session controls. Only approved rows can enter Shuffle,
// even when the other tab shows just one cuisine or a single home region.
export const Discover = memo(function Discover({ active, zh, cuisines, profile, day, result: savedResult, data, filter, rank }: Props) {
  const [filters, setFilters] = useState(emptyFilters)
  const [extras, setExtras] = useState<Extra[]>([])
  const [paused, setPaused] = useState<string[]>([])
  const [reviewFor, setReviewFor] = useState<string[]>()
  const { needs, effective } = useMemo(() => sessionNeeds(profile, paused, zh), [profile, paused, zh])
  // A paused requirement needs a fresh decision against the full menu. Never
  // mutate the shared result or add excluded dishes directly to the feed.
  const result = useMemo(() => effective === profile ? savedResult
    : checkEligibility(effective, { data, asOf: day }), [effective, profile, savedResult, data, day])
  const { pool, scope, matches, pending, review } = useDiscover(result, data, cuisines, {
    filters, extras, filter, rank: active ? rank : undefined,
  })
  const preferences = useMemo(() => ({
    likes: pool.preferences.flavors, familiarDishIds: pool.preferences.familiar, exploreNewFood: pool.preferences.explore,
  }), [pool])
  const initial = useMemo<Ordering>(() => defaultMode(preferences) === 'familiar' || !pool.candidates.length || rank
    ? { mode: 'familiar' } : shuffledOrder(pool.candidates, 'surprise'), [preferences, pool, rank])
  const [choice, setChoice] = useState<{ source: MatchingResult; order: Ordering }>()
  if (!active) return null
  const ordering = choice?.source === savedResult ? choice.order : initial
  const visible = orderDishes(matches, ordering)
  const choose = (order: Ordering) => setChoice({ source: savedResult, order })
  const shuffle = (mode: Ordering['mode']) => {
    if (visible.length > 1) choose(shuffledOrder(pool.candidates, mode, visible))
  }
  const browse = result.criteria.mode === 'browse'
  const reviewing = reviewFor === cuisines && pending.length > 0
  const options = browse || reviewing ? review : scope.candidates
  const covered = new Set([...result.criteria.excludedIngredients, ...result.criteria.excludedIngredientGroups, ...result.criteria.allergens])
  return <>
    <DiscoverFilters zh={zh} needs={needs} extra={extras}
      onToggleNeed={id => setPaused(current => current.includes(id) ? current.filter(v => v !== id) : [...current, id])}
      onRestore={() => setPaused([])}
      coveredExtras={extraOptions.filter(id => covered.has(id === 'pork' ? 'pork_origin' : id))}
      onExtra={id => setExtras(current => current.includes(id) ? current.filter(v => v !== id) : [...current, id])}
      dishes={options.map(row => row.dish)} filters={filters} mode={ordering.mode}
      showOrder={!browse && !reviewing && pool.candidates.length > 0} canUseFamiliar={hasPreferences(preferences)}
      onMode={mode => mode === 'familiar' ? choose({ mode }) : shuffle(mode)}
      canShuffle={visible.length > 1} onShuffle={() => shuffle(ordering.mode)}
      onToggle={(label, option) => setFilters(current => toggleFilter(current, label, option))}
      onClear={() => setFilters(emptyFilters)} />
    <DiscoverPage review={reviewing} setReview={next => setReviewFor(next ? cuisines : undefined)}
      mode={ordering.mode} dietaryApplied={!paused.length && (result.criteria.mode === 'restricted' || extras.length > 0)}
      result={result} mock={data.restaurants.some(r => r.mock)}
      cuisines={cuisines} matches={visible} pending={pending} zh={zh} />
  </>
})
