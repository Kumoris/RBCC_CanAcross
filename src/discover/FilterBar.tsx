import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Heart, Shuffle, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Dish } from '../matching/types'
import { dimensions, extraOptions, type Dimension, type FilterDimension, type Extra, type Filters, type Ordering } from './discoverFilters'
import type { SavedNeed } from './sessionNeeds'

type DropdownProps = {
  label: string
  count: number
  dietary?: boolean
  children: ReactNode
}

export function Dropdown({ label, count, dietary, children }: DropdownProps) {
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
      <button ref={trigger} className="filter-pill" data-dietary={dietary} data-active={count > 0}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {dietary && <SlidersHorizontal size={14} />}
        {label}
        {(dietary || count > 0) && <span className="filter-count">{count}</span>}
        <ChevronDown className="filter-chevron" size={15} />
      </button>
      {open && <div id={id} ref={panel} className="filter-panel" role="group" aria-label={label}>
        {children}
      </div>}
    </div>
  )
}

type Props = {
  zh: boolean
  needs: SavedNeed[]
  onToggleNeed: (id: string) => void
  onRestore: () => void
  coveredExtras: Extra[]
  extra: Extra[]
  onExtra: (id: Extra) => void
  dishes: Dish[]
  filters: Filters
  mode: Ordering['mode']
  showOrder: boolean
  canUseFamiliar: boolean
  onMode: (mode: Ordering['mode']) => void
  canShuffle: boolean
  onShuffle: () => void
  onToggle: (dimension: Dimension, option: string) => void
  onClear: () => void
}

const translations: Record<string, string> = {
  Category: '分类', Flavour: '口味', 'Cooking Method': '烹饪方式',
  'From dish names': '根据菜名筛选', 'From comparisons and listed ingredients': '根据菜品描述和已收录配料筛选',
  Meals: '正餐', Drinks: '饮品', Snacks: '小吃', Sweet: '甜味', Ginger: '姜', Garlic: '蒜',
  Chilli: '辣椒', Sesame: '芝麻', 'Soy sauce': '酱油', Steamed: '蒸', 'Pan-fried': '煎',
  Fried: '炸', Braised: '焖', 'No seafood': '不吃海鲜', 'No pork': '不吃猪肉及其衍生物', 'No beef': '不吃牛肉',
}

export function DishFilters({ zh, dishes, filters, onToggle, groups = dimensions, optionLabel }:
  Pick<Props, 'zh' | 'dishes' | 'filters' | 'onToggle'> & {
    groups?: readonly FilterDimension[]
    optionLabel?: (id: string, zh: boolean) => string
  }) {
  const labelFor = (text: string) => zh ? translations[text] ?? text : text
  return <>{groups.map(({ label, hint, options }) =>
    <Dropdown key={label} label={labelFor(label)} count={filters[label].length}>
      <p>{labelFor(hint)}</p>
      {Object.entries(options).map(([option, matches]) => {
        const checked = filters[label].includes(option)
        const available = dishes.some(matches)
        return (
          <label key={option}>
            <input type="checkbox" checked={checked} disabled={!checked && !available}
              onChange={() => onToggle(label, option)} />
            {optionLabel ? optionLabel(option, zh) : labelFor(option)}
            {!available && <span className="ml-auto text-xs">{zh ? '暂无' : 'None listed'}</span>}
          </label>
        )
      })}
    </Dropdown>
  )}</>
}

export default function DiscoverFilters({
  zh, needs, onToggleNeed, onRestore, coveredExtras, extra, onExtra, dishes, filters, mode, onMode, showOrder, canUseFamiliar,
  canShuffle, onShuffle, onToggle, onClear,
}: Props) {
  const paused = needs.filter(need => !need.checked).map(need => need.label)
  const count = needs.length - paused.length + extra.length
  const tooltip = useId()
  const labelFor = (text: string) => zh ? translations[text] ?? text : text === 'No pork' ? 'No pork or pork derivatives' : text
  const chip = (text: string, remove: () => void) =>
    <button key={text} className="filter-chip" aria-label={(zh ? '移除' : 'Remove ') + labelFor(text)} onClick={remove}>
      {labelFor(text)} <X size={14} />
    </button>
  const chips = dimensions.flatMap(({ label }) => filters[label].map(option => chip(option, () => onToggle(label, option))))

  return (
    <section aria-label={zh ? '探索广州筛选' : 'Discover filters'} className="discover-filters">
      <div className="discover-bar">
        <div className="discover-options">
          <Dropdown label={zh ? '饮食要求' : 'My Dietary Needs'} count={count} dietary>
            <p>{zh ? '更改仅在本次探索广州时生效。' : 'Changes apply to this Discover session only.'}</p>
            {needs.length > 0 && <fieldset>
              <legend>{zh ? '已保存的要求' : 'Saved requirements'}</legend>
              {needs.map(need => <label key={need.id}>
                <input type="checkbox" checked={need.checked} onChange={() => onToggleNeed(need.id)} />{need.label}
              </label>)}
            </fieldset>}
            <Link className="clear-filters" to="/settings">{zh ? '前往设置修改' : 'Edit in Settings'}</Link>
            <fieldset>
              <legend>{zh ? '仅本次浏览追加' : 'Also avoid this session'}</legend>
              {extraOptions.map(id => <label key={id}>
                <input type="checkbox" checked={extra.includes(id)} onChange={() => onExtra(id)} />
                {labelFor('No ' + id)}
                {coveredExtras.includes(id) && <span className="ml-auto text-xs text-teal">
                  {zh ? '已有要求涵盖' : 'Already covered'}
                </span>}
              </label>)}
            </fieldset>
          </Dropdown>
          <DishFilters zh={zh} dishes={dishes} filters={filters} onToggle={onToggle} />
        </div>
        {showOrder && <div className="discover-order">
          <div role="group" aria-label={zh ? '推荐模式' : 'Recommendation mode'} className="discover-mode">
            <button aria-pressed={mode === 'familiar'} aria-disabled={!canUseFamiliar}
              aria-describedby={!canUseFamiliar ? tooltip : undefined}
              onClick={() => canUseFamiliar && onMode('familiar')}>
              <Heart size={15} /> {zh ? '熟悉口味' : 'Familiar Flavours'}
            </button>
            {!canUseFamiliar && <span id={tooltip} role="tooltip">{zh ? '还没有保存熟悉的菜或口味偏好。' : 'No familiar dishes or taste preferences saved.'}</span>}
            <button aria-pressed={mode === 'surprise'} disabled={!canShuffle} onClick={() => onMode('surprise')}>
              <Sparkles size={15} /> {zh ? '尝尝新味' : 'Surprise Me'}
            </button>
          </div>
          <button className="discover-shuffle" disabled={!canShuffle} onClick={onShuffle}>
            <Shuffle size={15} /> {zh ? '换一换' : 'Shuffle'}
          </button>
        </div>}
      </div>
      {paused.length > 0 && <div className="dietary-notice" role="status">
        <span>{zh ? '结果可能不符合已临时关闭的要求（' + paused.join('、') + '）。'
          : 'Results may conflict with saved needs you turned off (' + paused.join(', ') + ').'}</span>
        <button className="clear-filters" onClick={onRestore}>{zh ? '恢复已保存的要求' : 'Reapply saved needs'}</button>
      </div>}
      {chips.length > 0 && <div className="active-filters">
        {chips}
        <button className="clear-filters" onClick={onClear}>{zh ? '清除筛选' : 'Clear filters'}</button>
      </div>}
    </section>
  )
}
