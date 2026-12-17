import { useEffect, useState } from 'react'

type Page = { items: unknown[]; pagination: { hasMore: boolean } }

// A page belongs to one immutable set of query parameters. Late responses from a
// previous location, profile or filter must never be appended to the current list.
export function useCatalogPage<P extends object, R extends Page>(
  request: (params: P & { offset: number; limit: number }, signal: AbortSignal) => Promise<R>,
  params: P, active = true, delay = 0,
) {
  const [page, setPage] = useState<{ params: P; data: R }>()
  const [more, setMore] = useState<P>()
  const [failure, setFailure] = useState<{ params: P; message: string }>()
  const data = page?.params === params ? page.data : undefined
  const error = failure?.params === params ? failure.message : ''
  const loadingMore = more === params
  useEffect(() => {
    if (!active || (data && !loadingMore) || error) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      request({ ...params, offset: data?.items.length ?? 0, limit: 24 }, controller.signal)
        .then(next => {
          if (controller.signal.aborted) return
          setPage({ params, data: data ? { ...next, items: [...data.items, ...next.items] } : next })
          setMore(undefined)
        })
        .catch(err => {
          if (controller.signal.aborted) return
          setFailure({ params, message: String(err) })
          setMore(undefined)
        })
    }, delay)
    return () => { clearTimeout(timer); controller.abort() }
  }, [active, params, request, data, loadingMore, delay, error])

  function loadMore() {
    setFailure(undefined)
    if (data?.pagination.hasMore) setMore(params)
  }
  return { data, error, loading: !data && !error, loadingMore, loadMore }
}
