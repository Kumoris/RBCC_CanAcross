import { memo, useLayoutEffect, useMemo, useState } from 'react'
import { checkEligibility } from '../eligibility/check'
import type { Catalog, MatchingProfile, MatchingResult } from '../matching/types'
import type { DiscoverVisit } from '../restaurant/navigation'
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
  userId: string
  visit?: DiscoverVisit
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
export const Discover = memo(function Discover({ active, userId, visit, zh, cuisines, profile, day, result: savedResult, data, filter, rank }: Props) {
  const [restore] = useState(visit?.restore)
  const [filters, setFilters] = useState(restore?.filters ?? emptyFilters)
  const [extras, setExtras] = useState<Extra[]>(restore?.extras ?? [])
  const [paused, setPaused] = useState<string[]>(restore?.paused ?? [])
  const [reviewFor, setReviewFor] = useState<string[] | undefined>(restore?.review ? cuisines : undefined)
  useLayoutEffect(() => {
    if (!restore) return
    const target = Array.from(document.querySelectorAll<HTMLElement>('.dish-card'))
      .find(card => card.dataset.dish === restore.dishId && card.dataset.venue === restore.restaurantId)
    target?.querySelector('button')?.focus({ preventScroll: true })
    window.scrollTo(0, restore.scroll)
  }, [restore])
  const { needs, effective } = useMemo(() => sessionNeeds(profile, paused, zh), [profile, paused, zh])
  // A paused requirement needs a fresh decision against the full menu. Never
  // mutate the shared result or add excluded dishes directly to the feed.
  const result = useMemo(() => effective === profile ? savedResult
    : checkEligibility(effective, { data, asOf: day }), [effective, profile, savedResult, data, day])
  const { pool, scope, matches, pending, review, ingredients } = useDiscover(result, data, cuisines, {
    filters, extras, filter, rank: active ? rank : undefined,
  })
  const preferences = useMemo(() => ({
    likes: pool.preferences.flavors, familiarDishIds: pool.preferences.familiar, exploreNewFood: pool.preferences.explore,
  }), [pool])
  const [choice, setChoice] = useState<{ source: MatchingResult; order: Ordering } | undefined>(
    restore && { source: savedResult, order: restore.order })
  const ordering = useMemo<Ordering>(() => {
    if (choice?.source === savedResult) return choice.order
    return defaultMode(preferences) === 'familiar' || !pool.candidates.length || rank
      ? { mode: 'familiar' } : shuffledOrder(pool.candidates, 'surprise')
  }, [choice, savedResult, preferences, pool, rank])
  const reviewing = reviewFor === cuisines && pending.length > 0
  useLayoutEffect(() => {
    if (visit) visit.controls.current = { cuisines, review: reviewing, filters, extras, paused, order: ordering }
  }, [visit, cuisines, reviewing, filters, extras, paused, ordering])
  if (!active) return null
  const visible = orderDishes(matches, ordering)
  const choose = (order: Ordering) => setChoice({ source: savedResult, order })
  const shuffle = (mode: Ordering['mode']) => {
    if (visible.length > 1) choose(shuffledOrder(pool.candidates, mode, visible))
  }
  const browse = result.criteria.mode === 'browse'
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
      userId={userId} ingredients={ingredients} extras={extras}
      remember={list => visit?.remember({ ...list, filters, extras, paused, order: ordering })}
      mode={ordering.mode} dietaryApplied={!paused.length && (result.criteria.mode === 'restricted' || extras.length > 0)}
      result={result} mock={data.restaurants.some(r => r.mock)}
      cuisines={cuisines} matches={visible} pending={pending} zh={zh} />
  </>
})
