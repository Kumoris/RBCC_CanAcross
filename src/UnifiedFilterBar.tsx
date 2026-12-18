import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Coffee, LayoutGrid, ListChecks, MapPin, Shield, SlidersHorizontal, Utensils, X } from 'lucide-react'
import { LocationButton } from './LocationButton'
import { RADIUS_OPTIONS_KM, useUserLocation, type RadiusKm } from './location/LocationProvider'
import { sections } from './discover/filters/sections'
import type { FilterContext } from './discover/filters/FilterDialog'
import { filterChoices, type SectionId, type Selection } from './discover/filters/model'
import './discover/filters/filters.css'

export { filtersFromProfile, EMPTY_SHARED_FILTERS, hasActiveDishFilters, type SharedCatalogFilters } from './discover/filters/model'

const FilterDialog = lazy(() => import('./discover/filters/FilterDialog').then(m => ({ default: m.FilterDialog })))

const shortcutIcons = { diet: ListChecks, allergies: Shield, taste: Coffee, cuisine: Utensils, category: LayoutGrid, distance: MapPin }

export function DistanceMenu({ zh, search }: {
  zh: boolean
  search?: { radiusKm: RadiusKm; setRadiusKm: (radius: RadiusKm) => void }
}) {
  const saved = useUserLocation()
  const { radiusKm, setRadiusKm } = search ?? saved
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
    if (!open || menu.current?.querySelector('dialog[open]')) return
    if (e.key === 'Escape') close()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(menu.current!.querySelectorAll<HTMLButtonElement>(':scope > button'))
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
      {search && <span className="search-place">{zh ? saved.location.labelZh : saved.location.labelEn}</span>}
      {search && <span>·</span>}
      {radiusKm && search ? radiusKm + ' km' : radiusKm ? zh ? `${radiusKm} km 内` : `Within ${radiusKm} km` : zh ? '全广州' : 'All Guangzhou'}
      <ChevronDown size={16} />
    </button>
    {open && <div className="fit-menu" data-above={above} ref={menu} role="group" aria-label={zh ? '距离' : 'Distance'}>
      {RADIUS_OPTIONS_KM.map(km => <button key={String(km)} aria-pressed={km === radiusKm}
        onClick={() => { setRadiusKm(km); close() }}>
        {km ? `${km} km` : zh ? '全广州' : 'All Guangzhou'}{km === radiusKm && <Check size={16} />}
      </button>)}
      {search && <LocationButton zh={zh} onClose={close} />}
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
  const { applied: tags, cleared, canClear } = filterChoices(applied, profile, spec, cuisineIds, zh)
  const all = useRef<HTMLButtonElement>(null)
  const surface = useRef<HTMLElement>(null)
  function shortcut({ id, en, cn }: typeof sections[number]) {
    const Icon = shortcutIcons[id]
    const count = tags.filter(tag => tag.section === id).length
    return <button key={id} data-active={count > 0} aria-haspopup="dialog" onClick={() => open(id)}>
      <Icon size={18} aria-hidden="true" />{zh ? cn : en}
      {(id === 'diet' || id === 'allergies') && count > 0 && <span className="fit-count">{count}</span>}
    </button>
  }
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
      <button className="fit-primary" title={zh ? '全部筛选' : 'All filters'} ref={all} aria-haspopup="dialog" onClick={() => open('diet')}>
        <SlidersHorizontal size={18} /><span className="fit-label">{zh ? '全部筛选' : 'All filters'}</span>
        {!!tags.length && <span className="fit-count">{tags.length}</span>}
      </button>
      <div className="fit-shortcuts">
        <div className="fit-group fit-dietary" role="group" aria-label={zh ? '饮食需求和过敏原' : 'Dietary needs and allergies'}>
          {sections.slice(0, 2).map(shortcut)}
        </div>
        <div className="fit-group fit-preferences" role="group" aria-label={zh ? '美食偏好' : 'Food preferences'}>
          {sections.slice(2, 5).map(shortcut)}
        </div>
        <DistanceMenu zh={zh} />
      </div>
    </div>
    {!!tags.length && <div className="fit-applied">
      {tags.map(tag => <button className="fit-tag" key={tag.section + tag.id}
        aria-label={(zh ? '移除' : 'Remove ') + (tag.chip ?? tag.text)} onClick={() => apply(tag.next)}>
        <span>{tag.chip ?? tag.text}</span><X size={14} />
      </button>)}
      {canClear && <button className="fit-clear" onClick={() => apply(cleared)}>
        {zh ? '清除全部' : 'Clear all'}
      </button>}
    </div>}
    {panel && <Suspense fallback={<span className="sr-only" role="status">{zh ? '正在打开筛选…' : 'Opening filters…'}</span>}>
      <FilterDialog {...context} initial={applied} start={panel} close={close} apply={showResults} />
    </Suspense>}
  </section>
}
