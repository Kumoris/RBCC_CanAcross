import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, Check } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { dishRef, parseSaved, savedKey, type DishRef, type SavedDish } from './records'
import './saved.css'

type Notice = { removed?: SavedDish; dialog: HTMLDialogElement | null; failed?: boolean }
type Store = {
  rows: SavedDish[]
  toggle: (dish: DishRef, dialog: HTMLDialogElement | null) => void
  view: () => void
}
const Saved = createContext<Store | null>(null)

export function useSavedDishes() {
  const store = useContext(Saved)
  if (!store) throw Error('Missing SavedProvider')
  return store
}

export function SavedProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const key = 'canacross.saved.v1.' + userId
  const [rows, setRows] = useState(() => {
    try { return parseSaved(localStorage.getItem(key)) } catch { return [] }
  })
  const [notice, notify] = useState<Notice>()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) {
        setRows(parseSaved(event.newValue))
        notify(undefined)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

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

  function commit(next: SavedDish[], feedback?: Notice) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setRows(next)
      notify(feedback)
    } catch {
      notify({ failed: true, dialog: feedback?.dialog ?? notice?.dialog ?? null })
    }
  }

  function toggle(ref: DishRef, dialog: HTMLDialogElement | null) {
    const removed = rows.find(row => savedKey(row) === savedKey(ref))
    commit(removed ? rows.filter(row => row !== removed) : [{ ...ref, savedAt: Date.now() }, ...rows], { dialog, removed })
  }

  function view() {
    notify(undefined)
    for (let dialog = notice?.dialog; dialog; dialog = dialog.parentElement?.closest('dialog') ?? null) {
      dialog.dispatchEvent(new Event('cancel'))
    }
    if (location.pathname !== '/saved') {
      navigate('/saved', { state: { tasteUser: userId, returnKey: location.key, scroll: window.scrollY } })
    }
  }

  const removed = notice?.removed
  return <Saved.Provider value={{ rows, toggle, view }}>
    {children}
    {notice && createPortal(<div className="save-toast" role="status">
      {!notice.failed && <Check size={18} />}
      {notice.failed ? 'Couldn’t update saved dishes. Check browser storage.' :
        removed ? 'Removed from saved dishes' : 'Dish saved'}
      {!notice.failed && <button type="button" onClick={removed
        ? () => commit([...rows, removed].sort((a, b) => b.savedAt - a.savedAt))
        : view}>{removed ? 'Undo' : 'View saved'}</button>}
    </div>, notice.dialog ?? document.body)}
  </Saved.Provider>
}

export function SaveButton({ dishId, venueId, name }: DishRef & { name?: string }) {
  const store = useContext(Saved)
  if (!store) return null
  const ref = dishRef(dishId, venueId)
  const pressed = store.rows.some(row => savedKey(row) === savedKey(ref))
  const shortcut = name !== undefined
  const label = pressed ? 'Remove from saved' : 'Save dish'
  return <button type="button" className={shortcut ? 'save-dish save-shortcut' : 'save-dish'} aria-pressed={pressed}
    aria-label={shortcut ? (pressed ? 'Remove from saved dishes' : label) + ' · ' + name : label}
    title={shortcut ? undefined : label}
    onClick={event => {
      event.stopPropagation()
      store.toggle(ref, event.currentTarget.closest('dialog'))
    }}>
    <Bookmark aria-hidden="true" size={20} fill={pressed ? 'currentColor' : 'none'} />
  </button>
}

// Keep the originating route mounted while viewing saved dishes, including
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
