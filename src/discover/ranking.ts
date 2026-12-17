import { applyScores, type DishScore } from '../matching/recommendation'
import type { MatchingResult } from '../matching/types'
import { dishKey, type DishKey, type DiscoverInput } from './adapter'

export type Ranking = { scores: readonly DishScore[] } | { order: readonly DishKey[] }
export type Ranker = (input: DiscoverInput) => Ranking | Promise<Ranking>

// Never accept dish objects from the ranker. Rejoin the latest eligible set
// with the local selection, including when applyScores appends unscored rows.
export function applyRanking(result: MatchingResult, visible: DiscoverInput, ranking: Ranking) {
  const allowed = new Map(visible.candidates.map(item => [dishKey(item), item]))
  const scores = 'scores' in ranking ? ranking.scores : []
  const scored = applyScores(result, scores)
  const eligible = new Set(scored.map(dishKey))
  const rated = new Set(scores.filter(item => Number.isFinite(item.score)).map(dishKey))
  const ordered = 'order' in ranking ? ranking.order : scored.filter(item => rated.has(dishKey(item)))
  const rows = []
  for (const key of [...ordered, ...visible.candidates]) {
    const id = dishKey(key)
    const item = allowed.get(id)
    if (!item || !eligible.has(id)) continue
    rows.push(item)
    allowed.delete(id)
  }
  return rows
}

// Each active request owns exactly one user, snapshot, filter and order.
// Superseded responses cannot be reused, even if two users have identical IDs
// in their menus or a filter changes back to its previous value.
export function createRankingSession() {
  let version = 0
  return {
    invalidate() { version++ },
    async run(result: MatchingResult, visible: DiscoverInput, rank: Ranker) {
      const ticket = ++version
      if (!visible.candidates.length) return []
      const order = await rank(structuredClone(visible))
      if (ticket !== version) return
      return applyRanking(result, visible, order)
    },
  }
}
