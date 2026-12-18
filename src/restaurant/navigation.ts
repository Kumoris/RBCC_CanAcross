import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import type { Extra, Filters, Ordering } from '../discover/discoverFilters'

// A history entry can remember its list, but never the user's dietary data.
// A new tab or a pasted URL starts a fresh visit.
export type TasteList = {
  key: string
  scroll: number
  restaurantId?: string
  allRegions?: boolean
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
  const general = useMatch('/restaurants/:restaurantId')
  const taste = useMatch('/taste-of-home/restaurants/:restaurantId')
  const detail = taste ?? general
  const onCard = !!useMatch('/dietary-card')
  const location = useLocation()
  const navigate = useNavigate()
  const entry: TasteList | undefined = detail ? location.state?.tasteList : undefined
  const catalogDetail = general?.params.restaurantId?.startsWith('GZ_')
  const tasteEntry = catalogDetail ? undefined : entry
  const [list, remember] = useState(tasteEntry)
  const [discover, rememberDiscover] = useState<DiscoverList>()
  const controls = useRef<DiscoverControls | null>(null)
  const fromSearch = !!detail && location.state?.fromSearch === true
  const fromDiscover = !!detail && location.state?.fromDiscover === true
  const activeUser = location.state?.tasteUser ?? entry?.userId ?? 'mine'
  const [userId, setUser] = useState<string>(activeUser)
  const [cuisines, setCuisines] = useState<string[]>(location.state?.tasteUser ? [] : tasteEntry?.cuisines ?? [])
  const [allRegions, setAllRegions] = useState(!!tasteEntry?.allRegions && !location.state?.tasteUser)
  // Home links create a new history key. Restore the search origin once on
  // return, while restaurant visits still belong to their exact list entry.
  const returning = location.pathname === '/discover' && discover?.userId === userId && !discover.dishId
  useLayoutEffect(() => {
    if (location.pathname === '/discover') {
      rememberDiscover(prev => prev?.dishId ? prev : undefined)
    }
  }, [location.pathname])
  const clearTaste = useCallback(() => {
    remember(undefined)
    setCuisines([])
    setAllRegions(false)
  }, [])
  function change(id: string) {
    clearTaste()
    rememberDiscover(undefined)
    setUser(id)
  }

  // Retain a changed demo selection on reload without replacing the return snapshot.
  useLayoutEffect(() => {
    if ((detail || onCard || location.pathname === '/taste-of-home' || location.pathname === '/discover') && userId !== activeUser) {
      navigate(location.pathname + location.search + location.hash, { replace: true, state: { ...location.state, tasteUser: userId } })
    }
  }, [detail, onCard, userId, activeUser, location, navigate])

  useLayoutEffect(() => {
    if (detail && !location.state?.tasteUser) {
      if (tasteEntry && tasteEntry.userId === userId) {
        remember(tasteEntry)
        setAllRegions(!!tasteEntry.allRegions)
        setCuisines(tasteEntry.cuisines)
      }
      rememberDiscover(undefined)
    }
  }, [detail, tasteEntry, location.state?.tasteUser, userId])
  // Opening and dismissing a communication card keeps the same restaurant.
  useLayoutEffect(() => {
    if (detail) window.scrollTo(0, 0)
  }, [detail])

  function back() {
    if (entry || fromDiscover || fromSearch) navigate(-1)
    else navigate(catalogDetail ? '/discover#nearby' : '/taste-of-home', { replace: true, state: { tasteUser: userId } })
  }

  return {
    onDetail: !!detail, onCard, back, backToRestaurant: () => navigate(-1),
    userId, change, clearTaste,
    fromDiscover, fromSearch,
    nearbyEntry: catalogDetail && entry?.userId === userId ? entry : undefined,
    startSearch() {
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
    taste: { cuisines, setCuisines, allRegions, setAllRegions, returnTo: location.key === list?.key ? list : undefined },
    fromDetails: location.state?.fromRestaurant === true,
  }
}

export function useOpenRestaurant(id: string, userId: string, cuisines: string[], review: boolean,
  rememberDiscover?: (list: TasteList) => void, allRegions?: boolean) {
  const { key, pathname } = useLocation()
  const navigate = useNavigate()
  const taste = /^\/taste-of-home\/?$/.test(pathname) && id.startsWith('GZ_')
  const href = (taste ? '/taste-of-home' : '') + '/restaurants/' + encodeURIComponent(id)
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (pathname === '/search') {
      navigate(href, { state: { fromSearch: true, searchKey: key, tasteUser: userId } })
      return
    }
    const tasteList: TasteList = { key, scroll: window.scrollY, restaurantId: id, review, cuisines, userId }
    if (taste && allRegions) tasteList.allRegions = true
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
  const [review, setReview] = useState(snapshot?.review)
  useLayoutEffect(() => {
    if (!snapshot) {
      window.scrollTo(0, 0)
      return
    }
    const target = Array.from(document.querySelectorAll<HTMLAnchorElement>('.hometown-feed a.restaurant'))
      .find(link => link.dataset.venue === snapshot.restaurantId)
    target?.focus({ preventScroll: true })
    window.scrollTo(0, snapshot.scroll)
  }, [snapshot])
  return [review, setReview] as const
}
