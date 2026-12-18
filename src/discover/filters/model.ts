import type {
  FlavorPreferenceId,
  IntensityId,
  MenuCategoryId,
  ReligionDefinition,
  ReligionFiltersSpec,
  SpicinessId,
} from '../../api/catalogApi'
import religionFiltersRaw from '../../data/religionFilters.json'
import { sessionNeeds } from '../sessionNeeds'
import type { RadiusKm, UserLocation } from '../../location/LocationProvider'
import { cuisineName } from '../../matching/catalog'
import { standardAllergens, type Profile } from '../../profile/guide'
import { label as optionLabel } from '../../profile/options'

export const bundledReligionSpec = religionFiltersRaw as ReligionFiltersSpec

export const tasteKeys = ['intensity', 'spiciness', 'flavorPreferences', 'menuCategories'] as const
type TasteKey = typeof tasteKeys[number]

export function trackTasteChanges(previous: SharedCatalogFilters, next: SharedCatalogFilters): SharedCatalogFilters {
  const changed = tasteKeys.filter(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
  return { ...next, explicitTaste: [...new Set([...(previous.explicitTaste ?? []), ...changed])] }
}

export type SharedCatalogFilters = {
  explicitTaste?: TasteKey[]
  menuCategories: MenuCategoryId[]
  intensity: IntensityId | null
  flavorPreferences: FlavorPreferenceId[]
  spiciness: SpicinessId | null
  extras: string[]
  pausedNeeds: string[]
  selectedReligionId: string | null
  religionTabooIds: string[]
  veg: string
  vegExtra: string[]
  allergens: string[]
}

export const EMPTY_SHARED_FILTERS: SharedCatalogFilters = {
  menuCategories: [],
  intensity: null,
  flavorPreferences: [],
  spiciness: null,
  extras: [],
  pausedNeeds: [],
  selectedReligionId: null,
  religionTabooIds: [],
  veg: '',
  vegExtra: [],
  allergens: [],
}

function inferReligionIdFromTaboos(tabooIds: string[], spec: ReligionFiltersSpec): string | null {
  for (const rel of spec.religions) {
    const ids = new Set(rel.taboos.map(t => t.id))
    if (tabooIds.some(id => ids.has(id))) return rel.id
  }
  return null
}

/** Hydrate homepage unified filter state directly from the active user profile (Onboarding / Settings / Demo persona). */
export function filtersFromProfile(profile: Profile, spec: ReligionFiltersSpec = bundledReligionSpec): SharedCatalogFilters {
  const a = profile.answers
  const tabooIds = [...new Set(a.religionTaboos)]
  const selectedReligionId = inferReligionIdFromTaboos(tabooIds, spec)
  const veg = a.veg && a.veg !== '非素食' ? a.veg : ''
  const vegExtra = veg ? [...(a.vegExtra ?? [])] : []
  const allergens = [...new Set(a.allergy.map(allergenName))]

  const intensity = (a.tasteIntensity === 'light' || a.tasteIntensity === 'balanced' || a.tasteIntensity === 'bold')
    ? a.tasteIntensity
    : null
  const flavorPreferences = (a.tasteFlavors ?? []).filter((v): v is FlavorPreferenceId =>
    v === 'umami' || v === 'savory' || v === 'tangy' || v === 'sweet'
  )
  const spiciness = (a.tasteSpiciness === 'not_spicy' || a.tasteSpiciness === 'spicy')
    ? a.tasteSpiciness
    : null

  return {
    menuCategories: [],
    intensity,
    flavorPreferences,
    spiciness,
    extras: [],
    pausedNeeds: [],
    selectedReligionId,
    religionTabooIds: tabooIds,
    veg,
    vegExtra,
    allergens,
  }
}

export function hasActiveDishFilters(f: SharedCatalogFilters): boolean {
  return (
    f.menuCategories.length > 0 ||
    f.intensity !== null ||
    f.flavorPreferences.length > 0 ||
    f.spiciness !== null
  )
}

const VEG_OPTIONS: { id: string; zh: string; en: string }[] = [
  { id: '纯素', zh: '纯素 (Vegan)', en: 'Vegan' },
  { id: '蛋奶素', zh: '蛋奶素', en: 'Lacto-ovo vegetarian' },
  { id: '奶素', zh: '奶素（印度奶素）', en: 'Lacto vegetarian' },
  { id: '蛋素', zh: '蛋素', en: 'Ovo vegetarian' },
]

const VEG_EXTRA_OPTIONS: { id: string; zh: string; en: string }[] = [
  { id: '必须是全素食餐厅', zh: '必须是全素食餐厅', en: 'Vegetarian-only venue' },
  { id: '必须是纯素餐厅', zh: '必须是纯素餐厅', en: 'Vegan-only venue' },
  { id: '避开葱蒜等五辛', zh: '避开葱蒜等五辛', en: 'Avoid alliums (onion/garlic)' },
]

const INTENSITY_OPTIONS: { id: IntensityId; zh: string; en: string }[] = [
  { id: 'light', zh: '清淡', en: 'Light' },
  { id: 'balanced', zh: '适中', en: 'Balanced' },
  { id: 'bold', zh: '浓重', en: 'Bold' },
]

const FLAVOR_OPTIONS: { id: FlavorPreferenceId; zh: string; en: string }[] = [
  { id: 'umami', zh: '鲜香', en: 'Umami' },
  { id: 'savory', zh: '咸香', en: 'Savory' },
  { id: 'tangy', zh: '酸爽', en: 'Tangy' },
  { id: 'sweet', zh: '偏甜', en: 'Sweet' },
]

const SPICINESS_OPTIONS: { id: SpicinessId; zh: string; en: string }[] = [
  { id: 'not_spicy', zh: '不辣', en: 'Not Spicy' },
  { id: 'spicy', zh: '有辣', en: 'Spicy' },
]

const SPECIAL_EXCLUSION_OPTIONS: { id: string; zh: string; en: string }[] = [
  { id: 'pork', zh: '不吃猪肉', en: 'No pork' },
  { id: 'beef', zh: '不吃牛肉', en: 'No beef' },
  { id: 'seafood', zh: '不吃海鲜', en: 'No seafood' },
  { id: 'offal', zh: '不吃内脏', en: 'No offal' },
  { id: 'poultry_feet', zh: '不吃鸡爪/鸭掌', en: 'No chicken/duck feet' },
  { id: 'trotter_ear_tail', zh: '不吃猪脚/蹄耳尾', en: 'No trotters/ears/tail' },
  { id: 'blood', zh: '不吃血制品', en: 'No animal blood' },
  { id: 'preserved_egg', zh: '不吃皮蛋', en: 'No century egg' },
  { id: 'amphibian_reptile', zh: '不吃牛蛙/甲鱼', en: 'No frog/turtle' },
  { id: 'pigeon_quail', zh: '不吃乳鸽', en: 'No pigeon/squab' },
  { id: 'fish_head_skin', zh: '不吃鱼头/鱼皮', en: 'No fish head/skin' },
  { id: 'cilantro_coriander', zh: '不吃香菜', en: 'No cilantro' },
  { id: 'bone_in_fish_bones', zh: '不吃带骨/细鱼刺', en: 'No bone-in/pin bones' },
]

const CATEGORY_OPTIONS: { id: MenuCategoryId; zh: string; en: string }[] = [
  { id: 'Meals', zh: '正餐', en: 'Meals' },
  { id: 'Snacks', zh: '小吃/点心', en: 'Snacks' },
  { id: 'DessertsAndDrinks', zh: '甜品/饮品', en: 'Desserts & Drinks' },
]

export type SectionId = 'diet' | 'allergies' | 'taste' | 'cuisine' | 'category' | 'distance'
export type Selection = {
  filters: SharedCatalogFilters
  cuisines: string[]
  radiusKm: RadiusKm
}

export function catalogParams(profile: Profile, location: UserLocation, { filters, cuisines, radiusKm }: Selection) {
  const { pausedNeeds, extras, religionTabooIds, veg, vegExtra, allergens, menuCategories, intensity, flavorPreferences, spiciness } = filters
  return {
    profile, pausedNeeds, extras, religionTabooIds,
    overrideVeg: veg, overrideVegExtra: vegExtra, overrideAllergens: allergens,
    lat: location.latWgs84, lon: location.lonWgs84, radiusKm, cuisines,
    menuCategories, intensity, flavorPreferences, spiciness,
  }
}

export function hasPreferences({ filters, cuisines }: Selection) {
  return hasActiveDishFilters(filters) || cuisines.length > 0
}

// A preset can stay open with no rules while editing, but it has no effect on results.
export function appliedFilters(filters: SharedCatalogFilters) {
  return filters.selectedReligionId && !filters.religionTabooIds.length
    ? { ...filters, selectedReligionId: null } : filters
}

// Reset discovery preferences independently of dietary edits, including custom exclusions.
export function resetPreferences(current: Selection): Selection {
  return {
    ...current, cuisines: [],
    filters: { ...current.filters, menuCategories: [], intensity: null, flavorPreferences: [], spiciness: null },
  }
}

export function toggleReligion(filters: SharedCatalogFilters, religion: ReligionDefinition) {
  const selected = filters.selectedReligionId !== religion.id
  return {
    ...filters, selectedReligionId: selected ? religion.id : null,
    religionTabooIds: selected ? religion.taboos.filter(t => t.defaultChecked).map(t => t.id) : [],
  }
}

// Demo profiles and older answers can use the API's English aliases.
const aliases = new Map(Object.entries({
  peanut: '花生', peanuts: '花生', tree_nut: '树坚果', tree_nuts: '树坚果',
  milk: '牛奶', dairy: '牛奶', milk_dairy: '牛奶', egg: '鸡蛋', eggs: '鸡蛋', fish: '鱼',
  crustacean: '虾蟹等甲壳类', crustaceans: '虾蟹等甲壳类', mollusc: '贝类等软体动物', molluscs: '贝类等软体动物',
  soy: '大豆', soybeans: '大豆', wheat: '小麦 / 麸质', gluten: '小麦 / 麸质', gluten_cereals: '小麦 / 麸质', sesame: '芝麻',
}))
export function allergenName(value: string) {
  return aliases.get(value.toLowerCase()) ?? value
}

function toggle<T>(items: T[], id: T) {
  return items.includes(id) ? items.filter(item => item !== id) : [...items, id]
}

export type Choice = {
  id: string
  text: string
  selected: boolean
  next: Selection
  note?: string
  chip?: string
}

// A single set of transitions drives both the draft controls and the applied tags.
// Presets are shortcuts to editable rules. Only their individual rules count.
export function filterChoices(current: Selection, profile: Profile, spec: ReligionFiltersSpec, cuisineIds: string[], zh: boolean) {
  const { filters: f, cuisines } = current
  const lang = zh ? 'zh' : 'en'
  const choice = (id: string, text: string, selected: boolean, patch: Partial<SharedCatalogFilters>): Choice =>
    ({ id, text, selected, next: { ...current, filters: { ...f, ...patch } } })

  const needs = sessionNeeds(profile, f.pausedNeeds, zh).needs
    .filter(n => !n.id.startsWith('veg:') && !n.id.startsWith('allergy:'))
    .map(n => choice(n.id, n.label, n.checked, { pausedNeeds: toggle(f.pausedNeeds, n.id) }))
  const saved = needs.filter(n => n.id !== 'allergyUncertain:')
  const allergies = [...new Set([...standardAllergens, ...profile.answers.allergy.map(allergenName)])].map(id => {
    const text = optionLabel(id, zh)
    return {
      ...choice(id, text, f.allergens.includes(id), { allergens: toggle(f.allergens, id) }),
      chip: zh ? text + '过敏' : text + ' allergy',
    }
  })
  const uncertain = needs.filter(n => n.id === 'allergyUncertain:')
  const religion = spec.religions.find(r => r.id === f.selectedReligionId)
  const rules = spec.religions.flatMap(r => r.taboos
    .filter(t => r === religion || f.religionTabooIds.includes(t.id))
    .map(t => ({
      ...choice(t.id, zh ? t.nameZh : t.nameEn, f.religionTabooIds.includes(t.id),
        { religionTabooIds: toggle(f.religionTabooIds, t.id) }),
      note: zh ? t.certificationRule?.noticeZh : t.certificationRule?.noticeEn,
    })))
  const veg = VEG_OPTIONS.map(opt => choice(opt.id, opt[lang], f.veg === opt.id,
    { veg: f.veg === opt.id ? '' : opt.id }))
  if (profile.answers.veg === '自定义') {
    veg.push({
      ...choice('自定义', optionLabel('自定义', zh), f.veg === '自定义',
        { veg: f.veg === '自定义' ? '' : '自定义' }),
      note: profile.answers.vegAvoid.map(v => optionLabel(v, zh)).join(' · '),
    })
  }

  function multi<K extends 'vegExtra' | 'extras' | 'flavorPreferences' | 'menuCategories'>(
    field: K, options: { id: SharedCatalogFilters[K][number]; en: string; zh: string }[],
  ) {
    const values: string[] = f[field]
    return options.map(opt => choice(opt.id, opt[lang], values.includes(opt.id), { [field]: toggle(values, opt.id) }))
  }
  const vegExtra = multi('vegExtra', VEG_EXTRA_OPTIONS)
  const extras = multi('extras', SPECIAL_EXCLUSION_OPTIONS)
  const intensity = INTENSITY_OPTIONS.map(opt => choice(opt.id, opt[lang], f.intensity === opt.id,
    { intensity: f.intensity === opt.id ? null : opt.id }))
  const flavors = multi('flavorPreferences', FLAVOR_OPTIONS)
  const spice = SPICINESS_OPTIONS.map(opt => choice(opt.id, opt[lang], f.spiciness === opt.id,
    { spiciness: f.spiciness === opt.id ? null : opt.id }))
  const category = multi('menuCategories', CATEGORY_OPTIONS)
  const cuisine = cuisineIds.map(id => ({
    id, text: cuisineName(id, zh), selected: cuisines.includes(id), next: { ...current, cuisines: toggle(cuisines, id) },
  }))

  const groups: Record<SectionId, Choice[]> = {
    allergies: [...allergies, ...uncertain],
    diet: [...saved, ...rules, ...veg, ...vegExtra, ...extras],
    taste: [...intensity, ...flavors, ...spice], cuisine, category, distance: [],
  }
  const applied = (Object.keys(groups) as SectionId[]).flatMap(section =>
    groups[section].filter(opt => opt.selected).map(opt => ({ ...opt, section })))
  // Clear visit-only changes without sending empty overrides for saved dietary needs.
  const defaults = filtersFromProfile(profile, spec)
  const cleared: Selection = { radiusKm: current.radiusKm, cuisines: [], filters: defaults }
  const canClear = cuisines.length > 0 || (Object.keys(defaults) as (keyof SharedCatalogFilters)[]).some(key => {
    const value = f[key]
    const original = defaults[key]
    if (Array.isArray(value) && Array.isArray(original)) {
      // Re-selecting the same choices in a different order does not change the filter.
      const selected = new Set<string>(value)
      return selected.size !== original.length || original.some(id => !selected.has(id))
    }
    return value !== original
  })
  return { cleared, canClear, saved, allergies, uncertain, religion, rules, veg, vegExtra, extras, intensity, flavors, spice, category, cuisine, applied }
}
