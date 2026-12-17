import { useCallback, useLayoutEffect, useState, type MouseEvent } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import type { Extra, Filters, Ordering } from '../discover/discoverFilters'

// A history entry can remember its list, but never the user's dietary data.
// A new tab or a pasted URL starts a fresh visit.
export type TasteList = {
  key: string
  scroll: number
  restaurantId: string
  review: boolean
  cuisines: string[]
  userId: string
}

// Keep session-only dietary changes and shuffle positions in memory, outside history.
export type DiscoverList = TasteList & {
  dishId: string
  filters: Filters
  extras: Extra[]
  paused: string[]
  order: Ordering
}
export type DiscoverVisit = {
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
  const fromDiscover = !!detail && location.state?.fromDiscover === true
  const activeUser = location.state?.tasteUser ?? entry?.userId ?? 'mine'
  const [userId, setUser] = useState<string>(activeUser)
  const [cuisines, setCuisines] = useState<string[]>(location.state?.tasteUser ? [] : entry?.cuisines ?? [])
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
    if (entry || fromDiscover) navigate(-1)
    else navigate('/', { replace: true, state: { tasteHome: true } })
  }

  return {
    onDetail: !!detail, onCard, back, backToRestaurant: () => navigate(-1),
    userId, change, clearTaste,
    fromDiscover,
    discover: {
      restore: discover?.key === location.key && discover.userId === userId ? discover : undefined,
      remember: (next: DiscoverList) => {
        remember(undefined)
        rememberDiscover(next)
      },
    },
    taste: { cuisines, setCuisines, returnTo: location.key === list?.key ? list : undefined },
    fromDetails: location.state?.fromRestaurant === true,
    tasteHome: location.state?.tasteHome === true,
  }
}

export function useOpenRestaurant(id: string, userId: string, cuisines: string[], review: boolean,
  rememberDiscover?: (list: TasteList) => void) {
  const { key } = useLocation()
  const navigate = useNavigate()
  const href = '/restaurants/' + encodeURIComponent(id)
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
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
