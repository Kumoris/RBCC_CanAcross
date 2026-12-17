import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import type { Extra, Filters, Ordering } from '../discover/discoverFilters'

// A history entry can remember its list, but never the user's dietary data.
// A new tab or a pasted URL starts a fresh visit.
export type TasteList = {
  key: string
  scroll: number
  restaurantId?: string
  review: boolean
  cuisines: string[]
  userId: string
}

// Keep session-only dietary changes and shuffle positions in memory, outside history.
type DiscoverControls = {
  cuisines: string[]
  review: boolean
  filters: Filters
  extras: Extra[]
  paused: string[]
  order: Ordering
}
export type DiscoverList = TasteList & DiscoverControls & { dishId?: string }
export type DiscoverVisit = {
  controls: RefObject<DiscoverControls | null>
  restore?: DiscoverList
  remember: (list: DiscoverList) => void
}

export function useRestaurantVisit() {
  const detail = useMatch('/restaurants/:restaurantId')
  const onCard = !!useMatch('/dietary-card')
  const location = useLocation()
  const navigate = useNavigate()
  const entry: TasteList | undefined = detail ? location.state?.tasteList : undefined
  const [list, remember] = useState(entry)
  const [discover, rememberDiscover] = useState<DiscoverList>()
  const tasteReview = useRef(false)
  const controls = useRef<DiscoverControls | null>(null)
  const fromSearch = !!detail && location.state?.fromSearch === true
  const fromDiscover = !!detail && location.state?.fromDiscover === true
  const activeUser = location.state?.tasteUser ?? entry?.userId ?? 'mine'
  const [userId, setUser] = useState<string>(activeUser)
  const [cuisines, setCuisines] = useState<string[]>(location.state?.tasteUser ? [] : entry?.cuisines ?? [])
  // Home links create a new history key. Restore the search origin once on
  // return, while restaurant visits still belong to their exact list entry.
  const returning = location.pathname === '/' && discover?.userId === userId && !discover.dishId
  useLayoutEffect(() => {
    if (location.pathname === '/') {
      rememberDiscover(prev => prev?.dishId ? prev : undefined)
      remember(prev => prev?.restaurantId ? prev : undefined)
    }
  }, [location.pathname])
  const clearTaste = useCallback(() => {
    remember(undefined)
    setCuisines([])
  }, [])
  function change(id: string) {
    clearTaste()
    rememberDiscover(undefined)
    setUser(id)
  }

  // Retain a changed demo selection on reload without replacing the return snapshot.
  useLayoutEffect(() => {
    if ((detail || onCard) && userId !== activeUser) {
      navigate(location.pathname, { replace: true, state: { ...location.state, tasteUser: userId } })
    }
  }, [detail, onCard, userId, activeUser, location, navigate])

  useLayoutEffect(() => {
    if (detail && !location.state?.tasteUser) {
      remember(entry)
      rememberDiscover(undefined)
    }
  }, [detail, entry, location.state?.tasteUser])
  // Opening and dismissing a communication card keeps the same restaurant.
  useLayoutEffect(() => {
    if (detail) window.scrollTo(0, 0)
  }, [detail])

  function back() {
    if (entry || fromDiscover || fromSearch) navigate(-1)
    else navigate('/', { replace: true, state: { tasteHome: true } })
  }

  return {
    onDetail: !!detail, onCard, back, backToRestaurant: () => navigate(-1),
    userId, change, clearTaste,
    fromDiscover, fromSearch,
    startSearch() {
      remember({ key: location.key, userId, cuisines, review: tasteReview.current, scroll: window.scrollY })
      if (controls.current) rememberDiscover({
        ...controls.current, key: location.key, userId, scroll: window.scrollY,
      })
    },
    discover: {
      controls,
      restore: returning || (discover?.key === location.key && discover.userId === userId) ? discover : undefined,
      remember: (next: DiscoverList) => {
        remember(undefined)
        rememberDiscover(next)
      },
    },
    taste: { cuisines, setCuisines, tasteReview, returnTo: returning || location.key === list?.key ? list : undefined },
    fromDetails: location.state?.fromRestaurant === true,
    tasteHome: location.state?.tasteHome === true,
  }
}

export function useOpenRestaurant(id: string, userId: string, cuisines: string[], review: boolean,
  rememberDiscover?: (list: TasteList) => void) {
  const { key, pathname } = useLocation()
  const navigate = useNavigate()
  const href = '/restaurants/' + encodeURIComponent(id)
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (pathname === '/search') {
      navigate(href, { state: { fromSearch: true, searchKey: key, tasteUser: userId } })
      return
    }
    const tasteList: TasteList = { key, scroll: window.scrollY, restaurantId: id, review, cuisines, userId }
    if (rememberDiscover) {
      rememberDiscover(tasteList)
      navigate(href, { state: { fromDiscover: true, tasteUser: userId } })
      return
    }
    navigate(href, { state: { tasteList } })
  }
  return { href, onClick }
}

export function useListReview(snapshot?: TasteList) {
  const [review, setReview] = useState(snapshot?.review ?? false)
  useLayoutEffect(() => {
    if (!snapshot) return
    const target = Array.from(document.querySelectorAll<HTMLAnchorElement>('a.restaurant'))
      .find(link => link.dataset.venue === snapshot.restaurantId)
    target?.focus({ preventScroll: true })
    window.scrollTo(0, snapshot.scroll)
  }, [snapshot])
  return [review, setReview] as const
}
