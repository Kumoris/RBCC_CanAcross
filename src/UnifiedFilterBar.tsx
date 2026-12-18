import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin, SlidersHorizontal, X } from 'lucide-react'
import { RADIUS_OPTIONS_KM, useUserLocation } from './location/LocationProvider'
import { sections } from './discover/filters/sections'
import type { FilterContext } from './discover/filters/FilterDialog'
import { filterChoices, hasPreferences, resetPreferences, type SectionId, type Selection } from './discover/filters/model'
import './discover/filters/filters.css'

export { filtersFromProfile, EMPTY_SHARED_FILTERS, hasActiveDishFilters, type SharedCatalogFilters } from './discover/filters/model'

const FilterDialog = lazy(() => import('./discover/filters/FilterDialog').then(m => ({ default: m.FilterDialog })))

function DistanceMenu({ zh }: { zh: boolean }) {
  const { radiusKm, setRadiusKm } = useUserLocation()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    function dismiss(event: Event) {
      const target = event.target as Node
      if (!trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false)
    }
    menu.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])
  return <div className="fit-radius" onKeyDown={e => {
    if (!open) return
    if (e.key === 'Escape') close()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(menu.current!.querySelectorAll('button'))
      const index = items.findIndex(item => item === document.activeElement)
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length].focus()
    }
  }}>
    <button ref={trigger} aria-expanded={open} onClick={e => {
      const bounds = e.currentTarget.getBoundingClientRect()
      setAbove(bounds.top > 248 && window.innerHeight - bounds.bottom < 324)
      setOpen(!open)
    }}>
      <MapPin size={18} />
      {radiusKm ? zh ? `${radiusKm} km 内` : `Within ${radiusKm} km` : zh ? '全广州' : 'All GZ'}
      <ChevronDown size={16} />
    </button>
    {open && <div className="fit-menu" data-above={above} ref={menu} role="group" aria-label={zh ? '距离' : 'Distance'}>
      {RADIUS_OPTIONS_KM.map(km => <button key={String(km)} aria-pressed={km === radiusKm}
        onClick={() => { setRadiusKm(km); close() }}>
        {km ? `${km} km` : zh ? '全广州' : 'All GZ'}{km === radiusKm && <Check size={16} />}
      </button>)}
    </div>}
  </div>
}

type Props = FilterContext & {
  applied: Selection
  apply: (selection: Selection) => void
  panel?: SectionId
  open: (section?: SectionId) => void
}

export function UnifiedFilterBar({ applied, apply, panel, open, ...context }: Props) {
  const { zh, profile, spec, cuisineIds } = context
  const { applied: tags } = filterChoices(applied, profile, spec, cuisineIds, zh)
  const canReset = hasPreferences(applied)
  const all = useRef<HTMLButtonElement>(null)
  const surface = useRef<HTMLElement>(null)
  const [limit, setLimit] = useState(4)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      setLimit(width < 510 ? 1 : width < 780 ? 2 : width < 980 ? 3 : 4)
    })
    observer.observe(surface.current!)
    return () => observer.disconnect()
  }, [])
  function close() {
    open(undefined)
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) all.current?.focus({ preventScroll: true })
    })
  }
  function showResults(next: Selection) {
    apply(next)
    close()
    // Keep both the applied tags and the first results visible above the bottom nav.
    requestAnimationFrame(() => {
      const bar = surface.current
      if (!bar || bar.getBoundingClientRect().bottom < window.innerHeight * .44) return
      bar.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    })
  }
  return <section className="fit-bar" ref={surface} aria-label={zh ? '筛选' : 'Food filters'}>
    <div className="fit-actions">
      <button className="fit-primary" ref={all} aria-haspopup="dialog" onClick={() => open('diet')}>
        <SlidersHorizontal size={18} />{zh ? '全部筛选' : 'All filters'}
        {!!tags.length && <span>{tags.length}</span>}
      </button>
      <div className="fit-shortcuts">
        {sections.slice(0, 4).map(({ id, Icon, en, cn }) => <button key={id}
          data-active={tags.some(t => t.section === id)} aria-haspopup="dialog" onClick={() => open(id)}>
          <Icon size={18} />{zh ? cn : en}
        </button>)}
        <DistanceMenu zh={zh} />
      </div>
    </div>
    {!!tags.length && <div className="fit-applied">
      <span>{zh ? '已应用' : 'Applied'}</span>
      {tags.slice(0, limit).map(tag => <button className="fit-tag" key={tag.section + tag.id}
        aria-label={(zh ? '移除' : 'Remove ') + (tag.chip ?? tag.text)} onClick={() => apply(tag.next)}>
        <span>{tag.chip ?? tag.text}</span><X size={14} />
      </button>)}
      {tags.length > limit && <button className="fit-more" aria-haspopup="dialog" onClick={() => open('diet')}>
        +{tags.length - limit}{zh ? ' 项' : ' more'}
      </button>}
      {canReset && <button className="fit-clear" onClick={() => apply(resetPreferences(applied))}>
        {zh ? '清除偏好' : 'Clear preferences'}
      </button>}
    </div>}
    {panel && <Suspense fallback={<span className="sr-only" role="status">{zh ? '正在打开筛选…' : 'Opening filters…'}</span>}>
      <FilterDialog {...context} initial={applied} start={panel} close={close} apply={showResults} />
    </Suspense>}
  </section>
}
