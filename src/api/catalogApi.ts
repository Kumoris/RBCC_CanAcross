import type { MatchReason, MatchStatus } from '../matching/types'
import type { Profile } from '../profile/guide'

export type IntensityId = 'light' | 'balanced' | 'bold'
export type FlavorPreferenceId = 'umami' | 'savory' | 'tangy' | 'sweet'
export type SpicinessId = 'not_spicy' | 'spicy'
export type MenuCategoryId = 'Meals' | 'Snacks' | 'DessertsAndDrinks'

export type BilingualTag = { id: string; zh: string; en: string }

export type TasteTags = {
  intensity: IntensityId
  intensityZh: string
  intensityEn: string
  flavorPreferences: FlavorPreferenceId[]
  flavorPreferencesZh: string[]
  flavorPreferencesEn: string[]
  spiciness: SpicinessId
  spicinessZh: string
  spicinessEn: string
  compositeScore?: number | null
  factors?: {
    sauce_seasoning_richness: number
    basic_taste_strength: number
    oil_fat_heaviness: number
    spice_fermentation_strength: number
    ingredient_purity_retention: number
    composite_score: number
  } | null
  taggingMethod?: string
}

export type SignageBadge = { id: string; tier: 'L1' | 'L2'; zh: string; en: string }

export type VenueSummary = {
  venueId: string
  inDemo60: boolean
  verificationTier: string
  nameZh: string
  nameEn: string
  displayName: string
  cuisineId: string
  cuisineZh: string
  cuisineEn: string
  cuisineCountries: string[]
  district: string
  businessArea: string
  address: string
  latWgs84: number
  lonWgs84: number
  latGcj02: number
  lonGcj02: number
  distanceMeters: number
  rating: number
  priceRmb: number
  priceLevel: string
  openingHours: string
  phones: string[]
  coverPhoto: string
  badges: string[]
  signageBadges: SignageBadge[]
  isPureVegetarianVenue: boolean
  halalStatus: string
  status: MatchStatus
  matchedDishCount: number
  pendingDishCount: number
  excludedDishCount: number
  totalDishCount: number
  sampleDishes: { dishId: string; zh: string; en: string }[]
  tasteFacets: {
    intensities: IntensityId[]
    flavors: FlavorPreferenceId[]
    spiciness: SpicinessId[]
  }
  matchedRules: MatchReason[]
  conflicts: MatchReason[]
  pendingChecks: MatchReason[]
}

export type DishFactEntry = {
  refId: string
  labelZh: string
  status: 'confirmed' | 'likely_hidden' | 'absent' | 'unknown'
  sourceType: string
  tags: BilingualTag[]
}

export type ReligionTabooRule = {
  id: string
  nameEn: string
  nameZh: string
  descriptionEn: string
  descriptionZh: string
  defaultChecked: boolean
  ruleType: 'ingredient_exclude' | 'ingredient_pair_forbid' | 'certification_filter'
  excludeTags?: string[]
  forbidPairs?: [string, string][]
  certificationRule?: {
    mode: 'require_any' | 'forbid_any'
    certifications: string[]
    appliesWhenDishHasAnyTag: string[]
    noticeEn: string
    noticeZh: string
  }
}

export type ReligionDefinition = {
  id: string
  nameEn: string
  nameZh: string
  taboos: ReligionTabooRule[]
}

export type ReligionFiltersSpec = {
  schemaVersion: string
  updatedAt: string
  scope: string
  designNotes: {
    certificationNoticeZh: string
    certificationNoticeEn: string
  }
  religions: ReligionDefinition[]
}

export type DishCardItem = {
  dishId: string
  nameZh: string
  nameEn: string
  dishImage: string | null
  dishCategory: string
  menuCategory: MenuCategoryId
  servingTemperature: string
  tasteTags: TasteTags
  cookingMethods: string[]
  flavorBridgeNotes: string
  flavorBridgeNotesZh?: string
  taggingLayer: string
  confidenceGrade: string
  recipePriorN: number
  status: MatchStatus
  matchedRules: MatchReason[]
  conflicts: MatchReason[]
  pendingChecks: MatchReason[]
  nearbyVenueCount: number
  nearestVenueDistanceMeters: number
  nearestVenue: {
    venueId: string
    nameZh: string
    nameEn: string
    district: string
    priceRmb: number
    rating: number
    coverPhoto: string
  } | null
}

export type DishDetailRecord = {
  dishId: string
  source?: 'merchant'
  dishPriceRmb?: number
  publishedAt?: string
  merchantFacts?: Partial<Record<'ingredients'|'cookingOil'|'broth'|'sauces'|'allergens'|'method'|'crossContact',
    {value:string;status:'confirmed'|'unknown'|'suggested'}>>
  nameZh: string
  nameEn: string
  dishImage: string | null
  aliases: string[]
  dishCategory: string
  menuCategory: MenuCategoryId
  servingTemperature: string
  tasteTags: TasteTags
  cookingMethods: string[]
  textures: string[]
  flavorBridgeNotes: string
  flavorBridgeNotesZh?: string
  factEntries: DishFactEntry[]
  confirmedTags: BilingualTag[]
  likelyHiddenTags: BilingualTag[]
  allergens: {
    confirmed: BilingualTag[]
    likelyHidden: BilingualTag[]
    absent: BilingualTag[]
    unknown: BilingualTag[]
  }
  vegetarianCompatibility: Record<string, string>
  religionStatus: Record<string, string>
  actionableTipsZh: string[]
  actionableTipsEn?: string[]
  taggingLayer: string
  confidenceGrade: string
  recipePriorN: number
  status: MatchStatus
  matchedRules: MatchReason[]
  conflicts: MatchReason[]
  pendingChecks: MatchReason[]
}

export type CatalogMeta = {
  publicMenu?: boolean
  loadedInMs: number
  defaultLocation: {
    latWgs84: number
    lonWgs84: number
    latGcj02: number
    lonGcj02: number
    labelZh: string
    labelEn: string
  }
  totalVenues: number
  totalDishes: number
  verifiedImageDishCount?: number
  religionFilters?: ReligionFiltersSpec | null
  radiusOptionsKm: (number | null)[]
  defaultRadiusKm: number
  districts: { name: string; count: number }[]
  cuisines: { id: string; zh: string; en: string; countries: string[]; count: number }[]
  tasteSystem: {
    intensity: BilingualTag[]
    flavorPreferences: BilingualTag[]
    spiciness: BilingualTag[]
    menuCategories: BilingualTag[]
  }
}

export type VenuesQueryResponse = {
  criteria: { mode: 'browse' | 'unrestricted' | 'restricted'; requiredCertifications: string[]; requiredVenueType?: string }
  location: { lat: number; lon: number; radiusKm: number | null }
  counts: { matched: number; pending: number; excluded: number; totalInRadius: number }
  pagination: { offset: number; limit: number; total: number; hasMore: boolean }
  items: VenueSummary[]
}

export type VenueDetailResponse = {
  criteria: {
    mode: 'browse' | 'unrestricted' | 'restricted'
    requiredCertifications: string[]
    requiredVenueType?: string
    requiredChecks: string[]
    excludedTags: string[]
    allergens: string[]
    allergyUncertain: boolean
  }
  venue: VenueSummary & {
    photoUrls: string[]
    website: string
    legalEntity: string
    zoneName: string
    certifications: Record<string, { status: string; authority_or_source?: string | null; note_zh?: string }>
    kitchenRiskPriors: { id: string; status: string; zh: string; en: string }[]
    frontendTiers: Record<string, unknown>
  }
  dishes: DishDetailRecord[]
}

// A published venue has no location, directions, ratings or average spend.
export type PublishedVenueResponse = Pick<VenueDetailResponse, 'criteria'|'dishes'> & {
  revision: number
  source: 'merchant'
  venue: Pick<VenueSummary, 'venueId'|'nameZh'|'nameEn'|'status'|'totalDishCount'|
    'matchedDishCount'|'pendingDishCount'|'excludedDishCount'|'pendingChecks'|'conflicts'>
}

export type DishesQueryResponse = {
  criteria: { mode: 'browse' | 'unrestricted' | 'restricted'; excludedTags: string[]; allergens: string[] }
  location: { lat: number; lon: number; radiusKm: number | null }
  counts: { matched: number; pending: number; excluded: number }
  pagination: { offset: number; limit: number; total: number; hasMore: boolean }
  items: DishCardItem[]
}

export type DishDetailResponse = {
  dish: DishDetailRecord
  revision?: number
  location?: { lat: number; lon: number; radiusKm: number | null }
  servingCounts: { inRadius: number; cityWide: number; showingFallbackCityWide: boolean }
  nearbyVenues: VenueSummary[]
}

let cachedMeta: Promise<CatalogMeta> | null = null

export async function postJson<T>(url: string, body: { profile: Profile }, signal?: AbortSignal): Promise<T> {
  // The catalog needs dietary answers only. Keep identity, avatar and other preferences local.
  const { completed, avoid, porkDetails, seaDetails, other, allergy, allergyUncertain, veg, vegAvoid, vegExtra, religionTaboos,
    customAllergy, dietaryInterpretation, allergyInterpretation } = body.profile.answers
  const answers = { completed, avoid, porkDetails, seaDetails, other, allergy, allergyUncertain, veg, vegAvoid, vegExtra, religionTaboos,
    customAllergy, dietaryInterpretation, allergyInterpretation }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, profile: { answers } }),
    signal,
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${url}`)
  return res.json() as Promise<T>
}

export function fetchCatalogMeta(): Promise<CatalogMeta> {
  if (!cachedMeta) {
    cachedMeta = fetch('/api/v1/catalog/meta').then(res => {
      if (!res.ok) throw new Error(`API ${res.status}: /api/v1/catalog/meta`)
      return res.json() as Promise<CatalogMeta>
    }).catch(err => {
      cachedMeta = null
      throw err
    })
  }
  return cachedMeta
}

export function queryVenues(params: {
  profile: Profile
  pausedNeeds?: string[]
  extras?: string[]
  religionTabooIds?: string[]
  overrideVeg?: string
  overrideVegExtra?: string[]
  overrideAllergens?: string[]
  lat: number
  lon: number
  radiusKm: number | null
  cuisines?: string[]
  cookingMethods?: string[]
  menuCategories?: MenuCategoryId[]
  intensity?: IntensityId | null
  flavorPreferences?: FlavorPreferenceId[]
  spiciness?: SpicinessId | null
  districts?: string[]
  homeCountryOnly?: boolean
  homeCountry?: string
  search?: string
  statusTab?: 'matched' | 'pending' | 'all'
  sortBy?: 'distance' | 'dish_count'
  offset?: number
  limit?: number
}, signal?: AbortSignal): Promise<VenuesQueryResponse> {
  return postJson<VenuesQueryResponse>('/api/v1/catalog/venues/query', params, signal)
}

type VenueParams = {
  profile: Profile
  pausedNeeds?: string[]
  extras?: string[]
  religionTabooIds?: string[]
  overrideVeg?: string
  overrideVegExtra?: string[]
  overrideAllergens?: string[]
}

export function fetchPublishedVenue(params: VenueParams, signal?: AbortSignal): Promise<PublishedVenueResponse> {
  return postJson<PublishedVenueResponse>('/api/v1/catalog/venues/GZ_M_RONGJI', params, signal)
}

export function fetchVenueDetail(venueId: string, params: VenueParams & {
  lat: number
  lon: number
}, signal?: AbortSignal): Promise<VenueDetailResponse> {
  return postJson<VenueDetailResponse>(`/api/v1/catalog/venues/${encodeURIComponent(venueId)}`, params, signal)
}

export function queryDishes(params: {
  profile: Profile
  pausedNeeds?: string[]
  extras?: string[]
  religionTabooIds?: string[]
  overrideVeg?: string
  overrideVegExtra?: string[]
  overrideAllergens?: string[]
  onlyWithVerifiedImage?: boolean
  lat: number
  lon: number
  radiusKm: number | null
  cuisines?: string[]
  cookingMethods?: string[]
  menuCategories?: MenuCategoryId[]
  intensity?: IntensityId | null
  flavorPreferences?: FlavorPreferenceId[]
  spiciness?: SpicinessId | null
  search?: string
  statusTab?: 'matched' | 'pending' | 'all'
  sortBy?: 'distance' | 'venue_count'
  offset?: number
  limit?: number
}, signal?: AbortSignal): Promise<DishesQueryResponse> {
  return postJson<DishesQueryResponse>('/api/v1/catalog/dishes/query', params, signal)
}

export function fetchDishDetail(dishId: string, params: {
  profile: Profile
  pausedNeeds?: string[]
  extras?: string[]
  religionTabooIds?: string[]
  overrideVeg?: string
  overrideVegExtra?: string[]
  overrideAllergens?: string[]
  lat: number
  lon: number
  radiusKm: number | null
  cuisines?: string[]
  venueLimit?: number
}, signal?: AbortSignal): Promise<DishDetailResponse> {
  return postJson<DishDetailResponse>(`/api/v1/catalog/dishes/${encodeURIComponent(dishId)}`, params, signal)
}
