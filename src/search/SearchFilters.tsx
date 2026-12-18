import type { CatalogMeta } from '../api/catalogApi'
import { useState } from 'react'
import { ArrowDownWideNarrow, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { DistanceMenu } from '../UnifiedFilterBar'
import { FilterDialog } from '../discover/filters/FilterDialog'
import { appliedFilters, bundledReligionSpec, filterChoices, type SharedCatalogFilters } from '../discover/filters/model'
import type { RadiusKm } from '../location/LocationProvider'
import { DishFilters, Dropdown } from '../discover/FilterBar'
import { dimensions, toggleFilter, type Dimension } from '../discover/discoverFilters'
import { tagLabel } from '../discover/dishPresentation'
import { cuisineLabel, discoveryCuisines, searchDimensions } from './searchIntent'
import type { Catalog, MatchingProfile } from '../matching/types'
import { districtName } from '../restaurant/presentation'
import { searchCuisines, type SearchFilters, type Tab } from './search'

type Props = {
  catalog?: CatalogMeta
  tab: Tab
  zh: boolean
  data: Catalog
  filters: SearchFilters
  controls: ReturnType<typeof filterControls>
  clear: () => void
}

function optionLabel(id: string, zh: boolean) {
  if (id === 'DessertsAndDrinks') return zh ? '甜品和饮品' : 'Desserts & Drinks'
  return tagLabel(id, zh)
}

const methods = [
  ['steamed', '蒸', 'Steamed'], ['deep_fried', '炸', 'Deep fried'], ['boiled_poached', '煮', 'Boiled'],
  ['braised_stewed', '焖炖', 'Braised'], ['roasted_bbq', '烤', 'Roasted'], ['cold_dressed', '凉拌', 'Cold dressed'],
  ['raw_marinated', '生腌', 'Raw marinated'], ['baked_pastry', '烘焙', 'Baked'], ['stir_fried', '炒', 'Stir fried'],
  ['pan_fried_griddled', '煎', 'Pan fried'], ['slow_simmered_soup', '煲汤', 'Simmered'], ['hotpot_simmered', '火锅', 'Hotpot'],
].map(([id, zh, en]) => ({ id, zh, en }))

export function filterControls(data: Catalog, zh: boolean, filters: SearchFilters, change: (next: SearchFilters) => void, catalog?: CatalogMeta) {
  const groups = catalog ? [
    { key: 'Category', name: zh ? '分类' : 'Category', items: catalog.tasteSystem.menuCategories },
    { key: 'Flavour', name: zh ? '口味' : 'Flavour', items: catalog.tasteSystem.flavorPreferences },
    { key: 'Cooking Method', name: zh ? '烹饪方式' : 'Cooking Method', items: methods },
  ] as const : []
  const districts = new Map<string, string>()
  if (catalog) for (const d of catalog.districts) districts.set(d.name, d.name)
  else for (const r of data.restaurants) {
    if (r.district) districts.set(r.district, districtName(r, zh)!)
  }
  const tags = catalog ? catalog.cuisines.map(c => c.id) : data.restaurants.flatMap(r => filters.interpreted ? discoveryCuisines(r, searchCuisines(r)) : searchCuisines(r))
  const cuisines = [...new Set([...tags, ...filters.cuisines].filter(Boolean))].sort()
  const options = [
    { key: 'cuisines', label: zh ? '菜系' : 'Cuisine', ids: cuisines, text: (id: string) => cuisineLabel(id, zh) },
    { key: 'districts', label: zh ? '行政区' : 'District', ids: [...districts.keys()], text: (id: string) => districts.get(id) ?? id },
  ] as const
  function toggle(key: 'cuisines' | 'districts', id: string) {
    const selected = filters[key]
    change({ ...filters, [key]: selected.includes(id) ? selected.filter(v => v !== id) : [...selected, id] })
  }
  const toggleDish = (dimension: Dimension, value: string) =>
    change({ ...filters, dishes: toggleFilter(filters.dishes, dimension, value) })
  const dishChips = dimensions.flatMap(({ label }) => filters.dishes[label].map(value =>
    ({ text: groups.find(g => g.key === label)?.items.find(i => i.id === value)?.[zh ? 'zh' : 'en'] ?? optionLabel(value, zh), remove: () => toggleDish(label, value) })))
  const venueChips = options.flatMap(({ key, text }) => filters[key].map(id =>
    ({ text: text(id), remove: () => toggle(key, id) })))
  return { groups, options, toggle, toggleDish, dishChips, venueChips }
}

export function SearchFilterBar(props: Props) {
  const { tab, zh, data, filters, clear } = props
  const { options, toggle, toggleDish, dishChips, venueChips } = props.controls
  const chips = tab === 'dishes' ? dishChips : venueChips
  const count = tab === 'all' ? dishChips.length + venueChips.length : chips.length
  if (tab === 'all' && (!count || filters.interpreted)) return null
  const controls = <section className="discover-filters" aria-label={zh ? '结果筛选' : 'Result filters'}>
    <div className="discover-options">
      {tab === 'dishes' && props.controls.groups.map(({ key, name, items }) =>
        <Dropdown key={key} label={name} count={filters.dishes[key].length}>
          {items.map(item => <label key={item.id}>
            <input type="checkbox" checked={filters.dishes[key].includes(item.id)} onChange={() => toggleDish(key, item.id)} />
            {zh ? item.zh : item.en}
          </label>)}
        </Dropdown>)}
      {tab === 'dishes' && !props.catalog && <DishFilters groups={searchDimensions} optionLabel={optionLabel}
        zh={zh} dishes={data.dishes} filters={filters.dishes} onToggle={toggleDish} />}
      {options.filter(({ key }) => tab === 'restaurants' || (filters.interpreted && key === 'cuisines' && tab === 'dishes'))
        .map(({ key, label, ids, text }) =>
        <Dropdown key={key} label={label} count={filters[key].length}>
          {!ids.length && <p>{zh ? '暂无信息' : 'None listed'}</p>}
          {ids.map(id => <label key={id}>
            <input type="checkbox" checked={filters[key].includes(id)} onChange={() => toggle(key, id)} />
            {text(id)}
          </label>)}
        </Dropdown>)}
    </div>
    {!filters.interpreted && !!count && <div className="active-filters">
      {tab === 'all' ? <span>{zh ? '已应用筛选条件' : 'Filters active'} · {count}</span>
        : chips.map(({ text, remove }, i) => <button key={i} className="filter-chip" onClick={remove}
          aria-label={(zh ? '移除' : 'Remove ') + text}>{text}<X size={14} /></button>)}
      <button className="clear-filters" onClick={clear}>{zh ? '清除筛选' : 'Clear filters'}</button>
    </div>}
  </section>
  if (!filters.interpreted) return controls
  return <details className="search-refine">
    <summary>{zh ? '更多筛选' : 'More filters'}<ChevronDown size={16} /></summary>
    {controls}
  </details>
}

export function PersistentFilters({ catalog, zh, profile, dietary, setDietary, radiusKm, setRadiusKm }: {
  catalog?: CatalogMeta | null
  zh: boolean
  profile: MatchingProfile
  dietary: SharedCatalogFilters
  setDietary: (next: SharedCatalogFilters) => void
  radiusKm: RadiusKm
  setRadiusKm: (next: RadiusKm) => void
}) {
  const [open, setOpen] = useState(false)
  const spec = catalog?.religionFilters ?? bundledReligionSpec
  const initial = { filters: dietary, cuisines: [], radiusKm }
  const { applied } = filterChoices(initial, profile, spec, [], zh)
  const needs = applied.filter(item => item.section === 'diet' || item.section === 'allergies')
  const label = zh ? '我的饮食需求' : 'My dietary needs'
  const summary = needs.map(item => item.chip ?? item.text)
  return <section className="fit-bar search-persistent" aria-label={zh ? '搜索筛选' : 'Search filters'}>
    <button className="search-diet" aria-haspopup="dialog" onClick={() => setOpen(true)}
      aria-label={[label, ...summary].join(', ')}>
      <SlidersHorizontal size={18} />
      <span className="search-diet-label">{label}</span>
      {!!needs.length && <span className="search-preference">{summary[0]}</span>}
      {needs.length > 1 && <span>+{needs.length - 1}</span>}
    </button>
    <DistanceMenu zh={zh} search={{ radiusKm, setRadiusKm }} />
    {open && <FilterDialog dietaryOnly={catalog ? 'catalog' : 'fixture'} start="diet" initial={initial}
      spec={spec} profile={profile} zh={zh} cuisineIds={[]} close={() => setOpen(false)}
      apply={next => { setDietary(appliedFilters(next.filters)); setOpen(false) }} />}
  </section>
}

export function SearchNavigation({ zh, tab, setTab, counts, alternate, setAlternate, live }: {
  zh: boolean
  tab: Tab
  setTab: (value: Tab) => void
  counts?: Record<Tab, number>
  alternate: boolean
  setAlternate: (next: boolean) => void
  live?: boolean
}) {
  const t = (en: string, cn: string) => zh ? cn : en
  const labels = { all: t('All', '全部'), dishes: t('Dishes', '菜品'), restaurants: t('Restaurants', '餐厅') }
  const nearest = t('Nearest first', '距离最近')
  const other = !live ? t('Relevance', '相关度') : tab === 'dishes' ? t('Most venues', '在售餐厅最多')
    : tab === 'restaurants' ? t('Most dishes', '已收录菜品最多') : t('Most matches', '匹配最多')
  return <div className="search-navigation">
    <div className="search-tabs" role="group" aria-label={t('Search results', '搜索结果')}>
      {(['all', 'dishes', 'restaurants'] as const).map(id =>
        <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
          {labels[id]}{counts && <span> ({counts[id]})</span>}
        </button>)}
    </div>
    <label className="fit-sort">
      <span>{t('Sort by:', '排序方式')}</span>
      <strong>{alternate ? other : nearest}</strong>
      <ChevronDown size={16} /><ArrowDownWideNarrow size={20} />
      <select aria-label={t('Sort results', '结果排序')} value={alternate ? 'alternate' : 'distance'}
        onChange={event => setAlternate(event.target.value === 'alternate')}>
        <option value="distance">{nearest}</option>
        <option value="alternate">{other}</option>
      </select>
    </label>
  </div>
}
