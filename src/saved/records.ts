export type DishRef = { dishId: string; venueId?: string }
export type SavedDish = DishRef & { savedAt: number }

// Taste of Home qualifies the catalog recipe ID with its branch ID.
export function dishRef(dishId: string, venueId?: string): DishRef {
  const prefix = venueId + '::'
  return { dishId: venueId && dishId.startsWith(prefix) ? dishId.slice(prefix.length) : dishId, venueId }
}

export function savedKey({ dishId, venueId }: DishRef) {
  return JSON.stringify([venueId, dishId])
}

export function parseSaved(raw: string | null): SavedDish[] {
  const unique = new Map<string, SavedDish>()
  try {
    const rows: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(rows)) return []
    for (const row of rows) {
      if (!row || typeof row.dishId !== 'string' || !row.dishId.trim() || !Number.isFinite(row.savedAt) ||
        (row.venueId !== undefined && (typeof row.venueId !== 'string' || !row.venueId.trim()))) continue
      const ref = dishRef(row.dishId, row.venueId)
      const key = savedKey(ref)
      if (ref.dishId && (unique.get(key)?.savedAt ?? -1) < row.savedAt) unique.set(key, { ...ref, savedAt: row.savedAt })
    }
  } catch { return [] }
  return [...unique.values()].sort((a, b) => b.savedAt - a.savedAt)
}

export type VenueRef = { venueId: string; taste?: boolean }
export type SavedVenue = VenueRef & { savedAt: number }

// A branch has one bookmark even when both Discover and Taste of Home link to it.
export function parseSavedVenues(raw: string | null): SavedVenue[] {
  const unique = new Map<string, SavedVenue>()
  try {
    const rows: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(rows)) return []
    for (const row of rows) {
      if (!row || typeof row.venueId !== 'string' || !row.venueId.trim() || !Number.isFinite(row.savedAt)) continue
      const { venueId, savedAt } = row
      if ((unique.get(venueId)?.savedAt ?? -1) < savedAt) {
        unique.set(venueId, { venueId, savedAt, ...(row.taste === true && { taste: true }) })
      }
    }
  } catch { return [] }
  return [...unique.values()].sort((a, b) => b.savedAt - a.savedAt)
}
