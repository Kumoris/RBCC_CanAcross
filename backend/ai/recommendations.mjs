const ranks = new Set(['distance', 'price', 'rating', 'personal'])
export function selectionPlan(raw = {}, prior = {}, previousCuisines = []) {
  const count = raw.count ?? (raw.singlePick ? 1 : prior.count) ?? 2
  const rank = raw.rank ?? prior.rank ?? 'personal'
  if (!Number.isSafeInteger(count) || count < 1 || !ranks.has(rank)) throw new Error('Invalid recommendation plan')
  const excludedCuisines = raw.cuisineChange === 'different' ? [...new Set([...(prior.excludedCuisines ?? []), ...previousCuisines])]
    : raw.cuisineChange === 'any' || raw.filters?.cuisines?.length ? [] : prior.excludedCuisines ?? []
  if (!Array.isArray(excludedCuisines) || !excludedCuisines.every(x => typeof x === 'string')) throw new Error('Invalid cuisine exclusions')
  return { count, rank, excludedCuisines }
}

function tasteEvidence(tags, category, preference) {
  if (!tags) return []
  return [
    preference.intensity && preference.intensity === tags.intensity && tags.intensity,
    preference.spiciness && preference.spiciness === tags.spiciness && tags.spiciness.replace('_', ' '),
    ...(preference.flavorPreferences ?? []).filter(v => (tags.flavorPreferences ?? tags.flavor_preferences ?? []).includes(v)),
    preference.menuCategories?.includes(category) && category,
  ].filter(Boolean)
}

function menuEvidence(store, item, group, profileTaste) {
  if (!Object.keys(profileTaste).length) return { matches: [] }
  if (!group) return { dish: item.nameEn, matches: tasteEvidence(item.tasteTags, item.menuCategory, profileTaste) }
  let best = { matches: [] }
  for (const sample of item.sampleDishes ?? []) {
    const dish = store.dishesById?.get(sample.dishId)
    const matches = tasteEvidence(dish?.derived_classifications?.taste_tags, dish?.menu_category, profileTaste)
    if (matches.length > best.matches.length) best = { dish: sample.en, matches }
  }
  return best
}

export function recommend(store, pages, plan, profileTaste = {}) {
  const candidates = []
  for (const [group, page] of pages.entries()) {
    for (const item of page?.items ?? []) {
      if (item.status === 'EXCLUDED' || plan.excludedCuisines.includes(item.cuisineId)) continue
      const distance = group ? item.distanceMeters : item.nearestVenueDistanceMeters
      if (plan.rank === 'distance' && !Number.isFinite(distance)) continue
      const metric = plan.rank === 'price' ? item.priceRmb : item.rating
      if (['price','rating'].includes(plan.rank) && (!group || !Number.isFinite(metric) || metric <= 0)) continue
      candidates.push({ group, item, id: group ? item.venueId : item.dishId,
        distance: distance ?? Infinity,
        pending: Number(item.status === 'NEEDS_CONFIRMATION'), evidence: menuEvidence(store, item, group, profileTaste) })
    }
  }
  candidates.sort((a,b) => a.pending - b.pending ||
    (plan.rank === 'price' ? a.item.priceRmb - b.item.priceRmb : plan.rank === 'rating' ? b.item.rating - a.item.rating :
      plan.rank === 'personal' ? b.evidence.matches.length - a.evidence.matches.length : 0) ||
    a.distance - b.distance || String(a.id).localeCompare(String(b.id)))
  const eligible = candidates.filter(row => row.pending === (candidates[0]?.pending ?? 0))
  const selected = eligible.slice(0, plan.count)
  return { selected, available: eligible.length, pages: pages.map((page, group) => {
    if (!page) return null
    const items = selected.filter(row => row.group === group).map(row => row.item)
    return { ...page, items, pagination: { offset: 0, limit: items.length, total: items.length, hasMore: false } }
  }) }
}

export function recommendationText(pick, plan, origin, taste, uncertain) {
  const first = pick.selected[0]
  if (!first) return 'No catalog options match these requirements with the information available.'
  const name = first.item.nameEn || first.item.nameZh
  const start = origin === 'demo_default' ? 'the demo location at Canton Tower' : origin === 'geolocation' ? 'your saved device location' : origin === 'manual_map' ? 'the selected map point' : 'the search location'
  const distance = Number.isFinite(first.distance) ? Math.round(first.distance) + ' m from ' + start : ''
  let reason
  if (plan.rank === 'price') reason = 'has the lowest recorded average spend at ¥' + first.item.priceRmb + ' per person'
  else if (plan.rank === 'rating') reason = 'has the highest recorded rating (' + first.item.rating + '/5)'
  else if (plan.rank === 'personal' && first.evidence.matches.length) reason = 'has a catalog taste match: ' + first.evidence.dish + ' (' + first.evidence.matches.join(', ') + ')'
  else reason = distance ? 'is the closest option at ' + distance : 'matches your search'
  if (origin === 'demo_default' && !reason.includes(start)) reason += ', using Canton Tower as the demo search origin'
  const flavors = taste?.flavorPreferences ?? []
  const summary = name + ' ' + reason + (flavors.length ? ' with your ' + flavors.join(' or ') + ' filter' : '') + '.'
  const count = pick.selected.length
  const remainder = count > 1 ? ' The cards show my top ' + count + ' picks.' : ''
  if (uncertain) return summary + remainder + ' None is confirmed to meet your dietary requirements, so check with the restaurant before ordering.'
  return summary + remainder
}
