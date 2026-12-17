import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Heart, LockKeyhole, Shuffle, Sparkles, X } from 'lucide-react'
import { dietaryGroups, dimensions, hasPreferences, type Dimension, type Filters, type Ordering } from './lib/discoverFilters'
import type { User } from './lib/matching'

type DropdownProps = {
  label: string
  count: number
  locked?: boolean
  children: ReactNode
}

function Dropdown({ label, count, locked, children }: DropdownProps) {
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
      <button ref={trigger} className="filter-pill" data-locked={locked} data-active={count > 0}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {locked && <LockKeyhole size={14} />}
        {label}
        {(locked || count > 0) && <span className="filter-count">{count}</span>}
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
  filters: Filters
  mode: Ordering['mode']
  onMode: (mode: Ordering['mode']) => void
  canShuffle: boolean
  onShuffle: () => void
  onToggle: (dimension: Dimension, option: string) => void
  onClear: () => void
}

export default function DiscoverFilters({ user, filters, mode, onMode, canShuffle, onShuffle, onToggle, onClear }: Props) {
  const groups = dietaryGroups(user)
  const count = groups.reduce((total, group) => total + group.items.length, 0)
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
          <Dropdown label="My Dietary Needs" count={count} locked>
            {groups.length === 0 && <p>No dietary needs recorded.</p>}
            {groups.map(({ label, items }) =>
              <fieldset key={label}>
                <legend>{label}</legend>
                {items.map(item => <label key={item}><input type="checkbox" checked disabled />{item}</label>)}
              </fieldset>
            )}
          </Dropdown>
          {dimensions.map(({ label, hint, options }) =>
            <Dropdown key={label} label={label} count={filters[label].length}>
              <p>{hint}</p>
              {Object.keys(options).map(option =>
                <label key={option}>
                  <input type="checkbox" checked={filters[label].includes(option)}
                    onChange={() => onToggle(label, option)} />
                  {option}
                </label>
              )}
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
          <button className="discover-shuffle" aria-label="Shuffle Again" disabled={!canShuffle} onClick={onShuffle}>
            <Shuffle size={15} /> <span>Shuffle<span className="shuffle-again"> Again</span></span>
          </button>
        </div>
      </div>
      {chips.length > 0 && <div className="active-filters">
        {chips}
        <button className="clear-filters" onClick={onClear}>Clear filters</button>
      </div>}
    </section>
  )
}
