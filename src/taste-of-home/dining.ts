import type { CertificationId, Dish, MatchingResult, Restaurant } from '../matching/types'

export type DiningScope = { preferred: CertificationId[]; required: CertificationId[] }
export type TasteMatches = MatchingResult & { dining?: DiningScope }
export type DiningSource = { zh: string; en: string; url: string; menuYear?: number }
export type BranchPhoto = {
  src: string
  source: DiningSource
  position: string
  food: boolean
  photoAddress?: string
}

export type MenuEvidence = {
  source: DiningSource
  catalogId?: string
  catalogName?: string
  recipeUrl?: string
  recipeNote?: { zh: string; en: string }
  question?: { zh: string; en: string }
}
export type ListedDish = Dish & { menuEvidence: MenuEvidence }
export const recipeSource = 'Reference recipe · 参考菜谱'

// This metadata survives the worker's structured clone. Dish references are
// independent of the restaurant-type evidence and of certification status.
export function menuEvidenceFor(dish: Dish & { menuEvidence?: MenuEvidence }) {
  if (!dish.restaurantId.startsWith('GZ_TOH_') || !dish.id.startsWith(dish.restaurantId + '::public:')) return
  const evidence = dish.menuEvidence
  if (!evidence?.source?.url?.startsWith('https://') ||
    (evidence.recipeUrl && !evidence.recipeUrl.startsWith('https://'))) return
  return evidence
}

// Branch-level public records, independent of the shared Guangzhou dataset.
// Keep these references out of certifications: a listing describes the service,
// not the certificate, the kitchen or the ingredients of a particular dish.
export type DiningListing = {
  kind: CertificationId
  namePart: string
  address: string
  sources: DiningSource[]
  photo?: BranchPhoto
  service?: { zh: string; en: string }
}

export function listingFor(venue: Restaurant & { diningListing?: DiningListing }) {
  const record = venue.diningListing
  if (!record?.sources?.length || !record.address || venue.mock || !venue.address?.includes(record.address)) return
  if (!venue.nameZh?.includes(record.namePart) || /暂停营业|停业|歇业|已关闭/.test(venue.nameZh)) return
  if (venue.certifications?.[record.kind]?.source === 'menu_contains_pork') return
  return record
}

export function diningLabel(kind: CertificationId, zh: boolean) {
  return kind === 'kosher' ? zh ? '犹太洁食' : 'Kosher' : zh ? '清真' : 'Halal'
}
