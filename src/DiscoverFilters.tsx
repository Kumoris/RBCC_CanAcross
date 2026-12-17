import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Heart, Shuffle, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import {
  dietaryGroups, dimensions, hasPreferences, profileNeeds,
  type DietaryNeeds, type Dimension, type Filters, type Ordering,
} from './lib/discoverFilters'
import { dishes } from './lib/guide'
import type { User } from './lib/matching'

type DropdownProps = {
  label: string
  count: number
  dietary?: boolean
  children: ReactNode
}

function Dropdown({ label, count, dietary, children }: DropdownProps) {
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
  user: User
  needs: DietaryNeeds
  onNeedsChange: (needs: DietaryNeeds) => void
  filters: Filters
  mode: Ordering['mode']
  onMode: (mode: Ordering['mode']) => void
  canShuffle: boolean
  onShuffle: () => void
  onToggle: (dimension: Dimension, option: string) => void
  onClear: () => void
}

export default function DiscoverFilters({
  user, needs, onNeedsChange, filters, mode, onMode, canShuffle, onShuffle, onToggle, onClear,
}: Props) {
  const groups = dietaryGroups(user, needs)
  const items = groups.flatMap(group => group.items)
  const count = items.filter(item => item.checked).length
  const paused = items.filter(item => item.saved && !item.checked).map(item => item.label)
  const canUseFamiliar = hasPreferences(user)
  const tooltip = useId()
  const chips = dimensions.flatMap(({ label }) => filters[label].map(option =>
    <button key={label + option} className="filter-chip" aria-label={`Remove ${option}`}
      onClick={() => onToggle(label, option)}>
      {option} <X size={14} />
    </button>
  ))

  return (
    <section aria-label="Discover filters" className="discover-filters">
      <div className="discover-bar">
        <div className="discover-options">
          <Dropdown label="My Dietary Needs" count={count} dietary>
            <p>Changes apply to this session only.</p>
            {groups.map(({ label, items }) =>
              <fieldset key={label}>
                <legend>{label}</legend>
                {items.map(item =>
                  <label key={item.label}>
                    <input type="checkbox" checked={item.checked} onChange={() => onNeedsChange(item.next)}
                      aria-label={item.label} aria-description={item.coveredBy ? `Also in ${item.coveredBy}` : undefined} />
                    {item.label}
                    {item.coveredBy && <span className="ml-auto text-xs text-teal">Also in {item.coveredBy}</span>}
                  </label>
                )}
              </fieldset>
            )}
          </Dropdown>
          {dimensions.map(({ label, hint, options }) =>
            <Dropdown key={label} label={label} count={filters[label].length}>
              <p>{hint}</p>
              {Object.entries(options).map(([option, matches]) => {
                const available = dishes.some(matches)
                return (
                  <label key={option}>
                    <input type="checkbox" checked={filters[label].includes(option)} disabled={!available}
                      onChange={() => onToggle(label, option)} />
                    {option}
                    {!available && <span className="ml-auto text-xs">None listed</span>}
                  </label>
                )
              })}
            </Dropdown>
          )}
        </div>
        <div className="discover-order">
          <div role="group" aria-label="Recommendation mode" className="discover-mode">
            <button aria-pressed={mode === 'familiar'} aria-disabled={!canUseFamiliar}
              aria-describedby={!canUseFamiliar ? tooltip : undefined}
              onClick={() => canUseFamiliar && onMode('familiar')}>
              <Heart size={15} /> Familiar Flavours
            </button>
            {!canUseFamiliar && <span id={tooltip} role="tooltip">No familiar dishes or taste preferences saved.</span>}
            <button aria-pressed={mode === 'surprise'} onClick={() => onMode('surprise')}>
              <Sparkles size={15} /> Surprise Me
            </button>
          </div>
          <button className="discover-shuffle" disabled={!canShuffle} onClick={onShuffle}>
            <Shuffle size={15} /> Shuffle
          </button>
        </div>
      </div>
      {paused.length > 0 && <div className="dietary-notice" role="status">
        <span>Results may conflict with saved needs you turned off ({paused.join(', ')}).</span>
        <button className="clear-filters" onClick={() => onNeedsChange({
          ...profileNeeds(user),
          customExclusions: [...new Set([...user.customExclusions, ...needs.customExclusions])],
        })}>Reapply saved needs</button>
      </div>}
      {chips.length > 0 && <div className="active-filters">
        {chips}
        <button className="clear-filters" onClick={onClear}>Clear filters</button>
      </div>}
    </section>
  )
}
