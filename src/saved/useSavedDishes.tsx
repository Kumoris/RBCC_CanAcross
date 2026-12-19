import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, Check } from 'lucide-react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { dishRef, parseSaved, parseSavedVenues, savedKey, type DishRef, type VenueRef } from './records'
import './saved.css'

type Category = 'restaurants' | 'dishes'
type Notice = { category: Category; undo?: () => void; dialog: HTMLDialogElement | null; failed?: boolean }
type Collection<T> = {
  rows: (T & { savedAt: number })[]
  has: (ref: T) => boolean
  toggle: (ref: T, dialog: HTMLDialogElement | null) => void
}
type Store = {
  dishes: Collection<DishRef>
  restaurants: Collection<VenueRef>
  view: (category: Category) => void
}
const Saved = createContext<Store | null>(null)

export function useSaves() {
  const store = useContext(Saved)
  if (!store) throw Error('Missing SavedProvider')
  return store
}

function useCollection<T extends object>(category: Category, key: string, parse: (raw: string | null) => Collection<T>['rows'],
  identify: (ref: T) => string, notify: (notice?: Notice) => void): Collection<T> {
  const [rows, setRows] = useState(() => {
    try { return parse(localStorage.getItem(key)) } catch { return [] }
  })

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) {
        setRows(parse(event.newValue))
        notify(undefined)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, parse, notify])

  function commit(next: typeof rows, dialog: HTMLDialogElement | null, feedback?: Notice) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setRows(next)
      notify(feedback)
    } catch {
      notify({ failed: true, category, dialog })
    }
  }

  const find = (ref: T) => rows.find(row => identify(row) === identify(ref))
  function toggle(ref: T, dialog: HTMLDialogElement | null) {
    const removed = find(ref)
    const next = removed ? rows.filter(row => row !== removed) : [{ ...ref, savedAt: Date.now() }, ...rows]
    commit(next, dialog, { category, dialog, undo: removed ? () => commit(rows, dialog) : undefined })
  }
  return { rows, has: ref => !!find(ref), toggle }
}

export function SavedProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [notice, notify] = useState<Notice>()
  const dishes = useCollection<DishRef>('dishes', 'canacross.saved.v1.' + userId, parseSaved, savedKey, notify)
  const restaurants = useCollection<VenueRef>('restaurants', 'canacross.saved.venues.v1.' + userId, parseSavedVenues, ref => ref.venueId, notify)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => { notify(undefined) }, [location.key])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => notify(undefined), 4800)
    // Native modal dialogs make everything outside the dialog inert.
    const dialog = notice.dialog
    const move = () => notify(current => current === notice ? { ...notice, dialog: dialog?.parentElement?.closest('dialog[open]') ?? null } : current)
    dialog?.addEventListener('close', move)
    return () => {
      window.clearTimeout(timer)
      dialog?.removeEventListener('close', move)
    }
  }, [notice])

  function view(category: Category) {
    notify(undefined)
    for (let dialog = notice?.dialog; dialog; dialog = dialog.parentElement?.closest('dialog') ?? null) {
      dialog.dispatchEvent(new Event('cancel'))
    }
    if (location.pathname !== '/saved') {
      navigate(category === 'restaurants' ? '/saved' : '/saved?tab=dishes', { state: { tasteUser: userId, returnKey: location.key, scroll: window.scrollY } })
    }
  }

  const venue = notice?.category === 'restaurants'
  return <Saved.Provider value={{ dishes, restaurants, view }}>
    {children}
    {notice && createPortal(<div className="save-toast" role="status">
      {!notice.failed && <Check size={18} />}
      {notice.failed ? 'Couldn’t update saves. Check browser storage.' :
        notice.undo ? (venue ? 'Removed from saved restaurants' : 'Removed from saved dishes') :
        venue ? 'Restaurant saved' : 'Dish saved'}
      {!notice.failed && <button type="button" onClick={notice.undo ?? (() => view(notice.category))}>
        {notice.undo ? 'Undo' : 'View saved'}
      </button>}
    </div>, notice.dialog ?? document.body)}
  </Saved.Provider>
}

export function SaveVenueButton({ venueId, name, zh = false }: { venueId: string; name?: string; zh?: boolean }) {
  const store = useContext(Saved)
  const taste = useMatch('/taste-of-home/restaurants/:restaurantId')
  if (!store) return null
  const ref = { venueId, taste: !!taste }
  const pressed = store.restaurants.has(ref)
  const label = zh ? (pressed ? '取消收藏餐厅' : '收藏餐厅') : (pressed ? 'Remove from saved restaurants' : 'Save restaurant')
  return <button type="button" className="save-venue" aria-pressed={pressed}
    aria-label={name ? label + ' · ' + name : label} title={label}
    onClick={() => store.restaurants.toggle(ref, null)}>
    <Bookmark aria-hidden="true" size={20} />
  </button>
}

export function SaveButton({ dishId, venueId, name }: DishRef & { name?: string }) {
  const store = useContext(Saved)
  if (!store) return null
  const ref = dishRef(dishId, venueId)
  const pressed = store.dishes.has(ref)
  const shortcut = name !== undefined
  const label = pressed ? 'Remove from saved' : 'Save dish'
  return <button type="button" className={shortcut ? 'save-dish save-shortcut' : 'save-dish'} aria-pressed={pressed}
    aria-label={shortcut ? (pressed ? 'Remove from saved dishes' : label) + ' · ' + name : label}
    title={shortcut ? undefined : label}
    onClick={event => {
      event.stopPropagation()
      store.dishes.toggle(ref, event.currentTarget.closest('dialog'))
    }}>
    <Bookmark aria-hidden="true" size={20} fill={pressed ? 'currentColor' : 'none'} />
  </button>
}

// Keep the originating route mounted while viewing My saves, including
// unsent search text, menu filters and local scan uploads. History holds no profile.
export function useSavedReturn() {
  const location = useLocation()
  const saved = location.pathname === '/saved'
  const previous = useRef(location)
  const returning = useRef<{ key: string; scroll: number } | null>(null)
  useLayoutEffect(() => {
    if (saved) {
      returning.current = { key: location.state?.returnKey, scroll: location.state?.scroll ?? 0 }
      window.scrollTo(0, 0)
    } else {
      previous.current = location
      if (returning.current?.key === location.key) window.scrollTo(0, returning.current.scroll)
      returning.current = null
    }
  }, [location])
  return saved && previous.current.key === location.state?.returnKey ? previous.current : location
}
