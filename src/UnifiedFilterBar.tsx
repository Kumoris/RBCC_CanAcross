import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Info, Landmark, Leaf, NutOff, Sparkles, X } from 'lucide-react'
import type {
  FlavorPreferenceId,
  IntensityId,
  MenuCategoryId,
  ReligionDefinition,
  ReligionFiltersSpec,
  SpicinessId,
} from './api/catalogApi'
import religionFiltersRaw from './data/religionFilters.json'
import { sessionNeeds } from './discover/sessionNeeds'
import { DistanceFilter } from './location/DistanceFilter'
import { standardAllergens, type Profile } from './profile/guide'
import { label as optionLabel } from './profile/options'
import './discover/discover.css'

const bundledReligionSpec = religionFiltersRaw as ReligionFiltersSpec

export type SharedCatalogFilters = {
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
  const tabooIds = [...(a.religionTaboos ?? [])]
  const selectedReligionId = inferReligionIdFromTaboos(tabooIds, spec)
  const veg = a.veg && a.veg !== '非素食' ? a.veg : ''
  const vegExtra = veg ? [...(a.vegExtra ?? [])] : []
  const allergens = [...(a.allergy ?? [])]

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

function Dropdown({
  label,
  count,
  icon,
  panelClassName,
  children,
}: {
  label: string
  count: number
  icon?: ReactNode
  panelClassName?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function closeOutside(event: Event) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    panel.current?.scrollIntoView({ block: 'nearest' })
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div className="discover-dropdown" ref={container}>
      <button
        type="button"
        ref={trigger}
        className="filter-pill"
        data-active={count > 0}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {icon}
        {label}
        {count > 0 && <span className="filter-count">{count}</span>}
        <ChevronDown className="filter-chevron" size={15} />
      </button>
      {open && (
        <div
          id={id}
          ref={panel}
          className={'filter-panel' + (panelClassName ? ' ' + panelClassName : '')}
          role="group"
          aria-label={label}
        >
          {children}
        </div>
      )}
    </div>
  )
}

type Props = {
  zh: boolean
  religionFilters: ReligionFiltersSpec | null
  filters: SharedCatalogFilters
  profile: Profile
  setFilters: (updater: (prev: SharedCatalogFilters) => SharedCatalogFilters) => void
}

export function UnifiedFilterBar({ profile, zh, religionFilters, filters, setFilters }: Props) {
  const spec = religionFilters ?? bundledReligionSpec
  const religions = spec.religions

  const activeReligion: ReligionDefinition | undefined = filters.selectedReligionId
    ? religions.find(r => r.id === filters.selectedReligionId)
    : undefined

  const tabooIndex = useMemo(() => {
    const map = new Map<string, { nameZh: string; nameEn: string; religionId: string }>()
    for (const r of religions) {
      for (const tb of r.taboos) {
        map.set(tb.id, { nameZh: tb.nameZh, nameEn: tb.nameEn, religionId: r.id })
      }
    }
    return map
  }, [religions])

  const savedNeeds = sessionNeeds(profile, filters.pausedNeeds, zh).needs
    .filter(n => !n.id.startsWith('veg:') && !n.id.startsWith('allergy:'))
  const religionCount = filters.religionTabooIds.length
  const vegCount = (filters.veg ? 1 : 0) + filters.vegExtra.length
  const allergenCount = filters.allergens.length
  const tasteCount =
    (filters.intensity ? 1 : 0) +
    filters.flavorPreferences.length +
    (filters.spiciness ? 1 : 0) +
    filters.extras.length

  const toggleExtra = (id: string) =>
    setFilters(prev => ({
      ...prev,
      extras: prev.extras.includes(id)
        ? prev.extras.filter(x => x !== id)
        : [...prev.extras, id],
    }))

  const toggleCategory = (id: MenuCategoryId) =>
    setFilters(prev => ({
      ...prev,
      menuCategories: prev.menuCategories.includes(id)
        ? prev.menuCategories.filter(x => x !== id)
        : [...prev.menuCategories, id],
    }))

  const toggleFlavor = (id: FlavorPreferenceId) =>
    setFilters(prev => ({
      ...prev,
      flavorPreferences: prev.flavorPreferences.includes(id)
        ? prev.flavorPreferences.filter(x => x !== id)
        : [...prev.flavorPreferences, id],
    }))

  const toggleAllergen = (name: string) =>
    setFilters(prev => ({
      ...prev,
      allergens: prev.allergens.includes(name)
        ? prev.allergens.filter(x => x !== name)
        : [...prev.allergens, name],
    }))

  const toggleVegExtra = (item: string) =>
    setFilters(prev => ({
      ...prev,
      vegExtra: prev.vegExtra.includes(item)
        ? prev.vegExtra.filter(x => x !== item)
        : [...prev.vegExtra, item],
    }))

  const toggleReligionTaboo = (tabooId: string) =>
    setFilters(prev => ({
      ...prev,
      religionTabooIds: prev.religionTabooIds.includes(tabooId)
        ? prev.religionTabooIds.filter(x => x !== tabooId)
        : [...prev.religionTabooIds, tabooId],
    }))

  // Level 1 Religion is strictly single-select; clicking the active religion again deselects it completely.
  function toggleSingleReligion(rel: ReligionDefinition) {
    setFilters(prev => {
      if (prev.selectedReligionId === rel.id) {
        return { ...prev, selectedReligionId: null, religionTabooIds: [] }
      }
      const defaults = rel.taboos.filter(t => t.defaultChecked).map(t => t.id)
      return {
        ...prev,
        selectedReligionId: rel.id,
        religionTabooIds: defaults,
      }
    })
  }

  function clearReligionSelection() {
    setFilters(prev => ({ ...prev, selectedReligionId: null, religionTabooIds: [] }))
  }

  const activeChips: { key: string; label: string; remove: () => void }[] = [
    ...savedNeeds.filter(n => !n.checked).map(n => ({
      key: n.id, label: (zh ? '已暂停 · ' : 'Paused · ') + n.label,
      remove: () => setFilters(prev => ({ ...prev, pausedNeeds: prev.pausedNeeds.filter(id => id !== n.id) })),
    })),
    ...filters.religionTabooIds.map(id => {
      const info = tabooIndex.get(id)
      return {
        key: 'rel-' + id,
        label: info ? (zh ? info.nameZh : info.nameEn) : id,
        remove: () => toggleReligionTaboo(id),
      }
    }),
    ...(filters.veg ? [{
      key: 'veg-' + filters.veg,
      label: optionLabel(filters.veg, zh),
      remove: () => setFilters(prev => ({ ...prev, veg: '', vegExtra: [] })),
    }] : []),
    ...filters.vegExtra.map(v => ({
      key: 'vegx-' + v,
      label: optionLabel(v, zh),
      remove: () => toggleVegExtra(v),
    })),
    ...filters.allergens.map(a => ({
      key: 'alg-' + a,
      label: (zh ? '过敏：' : 'Allergy: ') + optionLabel(a, zh),
      remove: () => toggleAllergen(a),
    })),
    ...(filters.intensity ? [{
      key: 'int-' + filters.intensity,
      label: (zh ? '口味：' : 'Intensity: ') + (INTENSITY_OPTIONS.find(o => o.id === filters.intensity)?.[zh ? 'zh' : 'en'] ?? filters.intensity),
      remove: () => setFilters(prev => ({ ...prev, intensity: null })),
    }] : []),
    ...filters.flavorPreferences.map(id => ({
      key: 'flv-' + id,
      label: FLAVOR_OPTIONS.find(o => o.id === id)?.[zh ? 'zh' : 'en'] ?? id,
      remove: () => toggleFlavor(id),
    })),
    ...(filters.spiciness ? [{
      key: 'spi-' + filters.spiciness,
      label: SPICINESS_OPTIONS.find(o => o.id === filters.spiciness)?.[zh ? 'zh' : 'en'] ?? filters.spiciness,
      remove: () => setFilters(prev => ({ ...prev, spiciness: null })),
    }] : []),
    ...filters.extras.map(id => ({
      key: 'ext-' + id,
      label: SPECIAL_EXCLUSION_OPTIONS.find(o => o.id === id)?.[zh ? 'zh' : 'en'] ?? id,
      remove: () => toggleExtra(id),
    })),
    ...filters.menuCategories.map(id => ({
      key: 'cat-' + id,
      label: CATEGORY_OPTIONS.find(o => o.id === id)?.[zh ? 'zh' : 'en'] ?? id,
      remove: () => toggleCategory(id),
    })),
  ]

  function clearAllFilters() {
    setFilters(() => ({
      ...filtersFromProfile(profile), intensity: null, flavorPreferences: [], spiciness: null,
    }))
  }

  return (
    <section aria-label={zh ? '食物与餐厅统一筛选器' : 'Unified food & restaurant filters'} className="discover-filters">
      <div className="discover-bar">
        <div className="discover-options">
          {!!savedNeeds.length && <Dropdown label={zh ? '已保存的要求' : 'Saved needs'}
            count={savedNeeds.filter(need => need.checked).length}>
            {savedNeeds.map(need => <label key={need.id}>
              <input type="checkbox" checked={need.checked} onChange={() => setFilters(prev => ({
                ...prev, pausedNeeds: need.checked ? [...prev.pausedNeeds, need.id] : prev.pausedNeeds.filter(id => id !== need.id),
              }))} />
              {need.label}
            </label>)}
          </Dropdown>}
          {/* 1. Religion (Two-Level: Strictly Single-Select Religion -> Editable Taboos) */}
          <Dropdown
            label={
              activeReligion
                ? (zh ? activeReligion.nameZh : activeReligion.nameEn)
                : (zh ? '宗教信仰' : 'Religion')
            }
            count={religionCount}
            icon={<Landmark size={14} />}
            panelClassName="religion-panel"
          >
            <div className="religion-panel-top">
              <p className="religion-panel-hint">
                {zh
                  ? '一级单选宗教（再次点击可取消选择），二级可自由勾选或取消任意禁忌条目。'
                  : 'Single-select one religion (tap again to clear), then freely edit any taboo below.'}
              </p>
              {activeReligion && (
                <button type="button" className="clear-filters" onClick={clearReligionSelection}>
                  {zh ? '取消宗教选择' : 'Clear religion'}
                </button>
              )}
            </div>

            <div className="religion-two-level">
              <div className="religion-level1" role="radiogroup" aria-label={zh ? '7 大主流宗教（单选）' : 'Major world religions (single select)'}>
                {religions.map(rel => {
                  const isSelected = filters.selectedReligionId === rel.id
                  const checkedInRel = isSelected
                    ? rel.taboos.filter(t => filters.religionTabooIds.includes(t.id)).length
                    : 0
                  return (
                    <button
                      type="button"
                      key={rel.id}
                      role="radio"
                      aria-checked={isSelected}
                      aria-selected={isSelected}
                      className={'religion-l1-btn' + (isSelected ? ' has-active' : '')}
                      onClick={() => toggleSingleReligion(rel)}
                    >
                      <span>{zh ? rel.nameZh : rel.nameEn}</span>
                      {isSelected && checkedInRel > 0 && <span className="religion-l1-count">{checkedInRel}</span>}
                    </button>
                  )
                })}
              </div>

              <div className="religion-level2" role="region" aria-live="polite">
                {activeReligion ? <>
                  <div className="religion-l2-head">
                    <strong>{zh ? activeReligion.nameZh : activeReligion.nameEn}</strong>
                    {filters.religionTabooIds.length > 0 && (
                      <button
                        type="button"
                        className="clear-filters"
                        onClick={() => setFilters(prev => ({ ...prev, religionTabooIds: [] }))}
                      >
                        {zh ? '取消全部勾选' : 'Uncheck all'}
                      </button>
                    )}
                  </div>
                  <div className="religion-taboo-list">
                    {activeReligion.taboos.map(tb => {
                      const checked = filters.religionTabooIds.includes(tb.id)
                      return (
                        <div key={tb.id} className="religion-taboo-item">
                          <label>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleReligionTaboo(tb.id)}
                            />
                            <span className="religion-taboo-copy">
                              <span className="religion-taboo-title">{zh ? tb.nameZh : tb.nameEn}</span>
                            </span>
                          </label>
                          {tb.ruleType === 'certification_filter' && tb.certificationRule && (
                            <p className="religion-cert-notice">
                              <Info size={13} aria-hidden="true" />
                              <span>{zh ? tb.certificationRule.noticeZh : tb.certificationRule.noticeEn}</span>
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </> : (
                  <div className="religion-empty-l2">
                    <p>{zh ? '当前未选择宗教（不限）。' : 'No religion selected.'}</p>
                    <p>{zh ? '请在左侧点击任意一种宗教（单选），即可展开并自由调整对应禁忌条目。' : 'Select one religion on the left to view and customize its taboo checklist.'}</p>
                  </div>
                )}
              </div>
            </div>
          </Dropdown>

          {/* 2. Vegetarian (Synced directly from Onboarding) */}
          <Dropdown
            label={filters.veg ? optionLabel(filters.veg, zh) : (zh ? '素食' : 'Vegetarian')}
            count={vegCount}
            icon={<Leaf size={14} />}
            panelClassName="taste-prefs-panel"
          >
            <fieldset className="taste-group">
              <legend>{zh ? '素食流派（单选）' : 'Vegetarian diet (single)'}</legend>
              <div className="taste-pill-grid">
                {VEG_OPTIONS.map(opt => {
                  const active = filters.veg === opt.id
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      className="taste-opt-pill"
                      aria-pressed={active}
                      onClick={() => setFilters(prev => ({
                        ...prev,
                        veg: active ? '' : opt.id,
                        vegExtra: active ? [] : prev.vegExtra,
                      }))}
                    >
                      {zh ? opt.zh : opt.en}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <fieldset className="taste-group">
              <legend>{zh ? '额外要求（多选）' : 'Additional requirements (multi)'}</legend>
              {VEG_EXTRA_OPTIONS.map(opt => (
                <label key={opt.id}>
                  <input
                    type="checkbox"
                    checked={filters.vegExtra.includes(opt.id)}
                    onChange={() => toggleVegExtra(opt.id)}
                  />
                  {zh ? opt.zh : opt.en}
                </label>
              ))}
            </fieldset>

            {vegCount > 0 && (
              <button
                type="button"
                className="clear-filters"
                onClick={() => setFilters(prev => ({ ...prev, veg: '', vegExtra: [] }))}
              >
                {zh ? '全部取消选择' : 'Clear vegetarian filter'}
              </button>
            )}
          </Dropdown>

          {/* 3. Allergies (Synced directly from Onboarding) */}
          <Dropdown
            label={zh ? '过敏原' : 'Allergies'}
            count={allergenCount}
            icon={<NutOff size={14} />}
            panelClassName="taste-prefs-panel"
          >
            <p>{zh ? '勾选需要避开的过敏原' : 'Select allergens to avoid'}</p>
            <div className="taste-pill-grid allergen-grid">
              {standardAllergens.map(item => (
                <button
                  type="button"
                  key={item}
                  className="taste-opt-pill"
                  aria-pressed={filters.allergens.includes(item)}
                  onClick={() => toggleAllergen(item)}
                >
                  {optionLabel(item, zh)}
                </button>
              ))}
            </div>
            {allergenCount > 0 && (
              <button
                type="button"
                className="clear-filters"
                onClick={() => setFilters(prev => ({ ...prev, allergens: [] }))}
              >
                {zh ? '全部取消选择' : 'Clear all allergies'}
              </button>
            )}
          </Dropdown>

          {/* 4. Personal Taste Preferences (Unified 2nd-Level Submenu: Intensity / Flavour / Spiciness) */}
          <Dropdown
            label={zh ? '个人偏好' : 'Preferences'}
            count={tasteCount}
            icon={<Sparkles size={14} />}
            panelClassName="taste-prefs-panel"
          >
            <fieldset className="taste-group">
              <legend>{zh ? '① 口味轻重（单选）' : '1. Intensity (single)'}</legend>
              <div className="taste-pill-grid">
                {INTENSITY_OPTIONS.map(opt => (
                  <button
                    type="button"
                    key={opt.id}
                    className="taste-opt-pill"
                    aria-pressed={filters.intensity === opt.id}
                    onClick={() => setFilters(prev => ({ ...prev, intensity: prev.intensity === opt.id ? null : opt.id }))}
                  >
                    {zh ? opt.zh : opt.en}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="taste-group">
              <legend>{zh ? '② 风味偏好（多选）' : '2. Flavour (multi)'}</legend>
              <div className="taste-pill-grid">
                {FLAVOR_OPTIONS.map(opt => (
                  <button
                    type="button"
                    key={opt.id}
                    className="taste-opt-pill"
                    aria-pressed={filters.flavorPreferences.includes(opt.id)}
                    onClick={() => toggleFlavor(opt.id)}
                  >
                    {zh ? opt.zh : opt.en}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="taste-group">
              <legend>{zh ? '③ 辣度（单选）' : '3. Spiciness (single)'}</legend>
              <div className="taste-pill-grid">
                {SPICINESS_OPTIONS.map(opt => (
                  <button
                    type="button"
                    key={opt.id}
                    className="taste-opt-pill"
                    aria-pressed={filters.spiciness === opt.id}
                    onClick={() => setFilters(prev => ({ ...prev, spiciness: prev.spiciness === opt.id ? null : opt.id }))}
                  >
                    {zh ? opt.zh : opt.en}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="taste-group">
              <legend>{zh ? '④ 部位与特殊食材排除（多选）' : '4. Exclude parts & ingredients (multi)'}</legend>
              <div className="taste-pill-grid">
                {SPECIAL_EXCLUSION_OPTIONS.map(opt => (
                  <button
                    type="button"
                    key={opt.id}
                    className="taste-opt-pill"
                    aria-pressed={filters.extras.includes(opt.id)}
                    onClick={() => toggleExtra(opt.id)}
                  >
                    {zh ? opt.zh : opt.en}
                  </button>
                ))}
              </div>
            </fieldset>

            {tasteCount > 0 && (
              <button
                type="button"
                className="clear-filters"
                onClick={() => setFilters(prev => ({ ...prev, intensity: null, flavorPreferences: [], spiciness: null, extras: [] }))}
              >
                {zh ? '全部取消选择' : 'Clear all preferences'}
              </button>
            )}
          </Dropdown>

          {/* 5. Category */}
          <Dropdown label={zh ? '分类' : 'Category'} count={filters.menuCategories.length}>
            <p>{zh ? '按餐品大类筛选（多选）' : 'Filter by meal category (multi)'}</p>
            {CATEGORY_OPTIONS.map(opt => (
              <label key={opt.id}>
                <input type="checkbox" checked={filters.menuCategories.includes(opt.id)} onChange={() => toggleCategory(opt.id)} />
                {zh ? opt.zh : opt.en}
              </label>
            ))}
            {filters.menuCategories.length > 0 && (
              <button
                type="button"
                className="clear-filters"
                onClick={() => setFilters(prev => ({ ...prev, menuCategories: [] }))}
              >
                {zh ? '全部取消选择' : 'Clear categories'}
              </button>
            )}
          </Dropdown>
        </div>

        <DistanceFilter zh={zh} />
      </div>

      {(activeChips.length > 0 || JSON.stringify(filters) !== JSON.stringify(filtersFromProfile(profile))) && (
        <div className="active-filters">
          {activeChips.map(c => (
            <button key={c.key} type="button" className="filter-chip" onClick={c.remove}>
              {c.label} <X size={14} />
            </button>
          ))}
          <button type="button" className="clear-filters" onClick={clearAllFilters}>
            {zh ? '恢复饮食要求并清除口味筛选' : 'Restore dietary needs and clear taste filters'}
          </button>
        </div>
      )}
    </section>
  )
}
