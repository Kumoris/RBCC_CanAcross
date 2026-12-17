import { Check, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DishFilters, Dropdown } from '../discover/FilterBar'
import { dimensions, toggleFilter, type Dimension } from '../discover/discoverFilters'
import { tagLabel } from '../discover/dishPresentation'
import { sessionNeeds } from '../discover/sessionNeeds'
import { cuisineLabel, discoveryCuisines, searchDimensions } from './searchIntent'
import type { Catalog, MatchingProfile } from '../matching/types'
import { districtName } from '../restaurant/presentation'
import { searchCuisines, type SearchFilters, type Tab } from './search'

type Props = {
  tab: Tab
  zh: boolean
  data: Catalog
  profile: MatchingProfile
  browse: boolean
  filters: SearchFilters
  controls: ReturnType<typeof filterControls>
  clear: () => void
}

function optionLabel(id: string, zh: boolean) {
  if (id === 'DessertsAndDrinks') return zh ? '甜品和饮品' : 'Desserts & Drinks'
  return tagLabel(id, zh)
}

export function filterControls(data: Catalog, zh: boolean, filters: SearchFilters, change: (next: SearchFilters) => void) {
  const districts = new Map<string, string>()
  for (const r of data.restaurants) {
    if (r.district) districts.set(r.district, districtName(r, zh)!)
  }
  const tags = data.restaurants.flatMap(r => filters.interpreted ? discoveryCuisines(r, searchCuisines(r)) : searchCuisines(r))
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
    ({ text: optionLabel(value, zh), remove: () => toggleDish(label, value) })))
  const venueChips = options.flatMap(({ key, text }) => filters[key].map(id =>
    ({ text: text(id), remove: () => toggle(key, id) })))
  return { options, toggle, toggleDish, dishChips, venueChips }
}

export function SearchFilterBar(props: Props) {
  const { tab, zh, data, profile, browse, filters, clear } = props
  const { needs } = sessionNeeds(profile, [], zh)
  const { options, toggle, toggleDish, dishChips, venueChips } = props.controls
  const chips = tab === 'dishes' ? dishChips : venueChips
  const count = tab === 'all' ? dishChips.length + venueChips.length : chips.length
  return <section className="discover-filters" aria-label={zh ? '搜索筛选' : 'Search filters'}>
    <div className="discover-options">
      <Dropdown dietary count={needs.length} label={zh ? '饮食要求' : 'My Dietary Needs'}>
        <p>{filters.interpreted && !needs.length ? zh ? '没有已保存的饮食要求。' : 'No saved dietary restrictions.'
          : browse ? zh ? '尚未填写饮食要求，仅供浏览。' : 'Browsing without dietary checks.'
          : needs.length ? zh ? '已应用保存的饮食要求。' : 'Your saved requirements are applied.'
          : zh ? '未设置特殊饮食要求。' : 'No dietary restrictions selected.'}</p>
        {needs.map(need => <div key={need.id} className="search-need"><Check size={15} />{need.label}</div>)}
        <Link to="/settings" className="clear-filters">{zh ? '查看饮食偏好' : 'Review preferences'}</Link>
      </Dropdown>
      {tab === 'dishes' && <DishFilters groups={searchDimensions} optionLabel={optionLabel}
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
}
