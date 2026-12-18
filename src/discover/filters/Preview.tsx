import { useMemo } from 'react'
import { queryDishes, queryVenues } from '../../api/catalogApi'
import { useCatalogPage } from '../../api/useCatalogPage'
import { useUserLocation } from '../../location/LocationProvider'
import type { Profile } from '../../profile/guide'
import { catalogParams, type Selection } from './model'

export type PreviewScope = { homeCountry: string; homeCountryOnly: boolean }

async function preview({ venues, ...params }: ReturnType<typeof catalogParams> & { venues?: PreviewScope }, signal: AbortSignal) {
  // Counts cover the whole query, even when only one item is requested.
  return venues
    ? queryVenues({ ...params, ...venues, limit: 1 }, signal)
    : queryDishes({ ...params, onlyWithVerifiedImage: true, limit: 1 }, signal)
}

export function Preview({ draft, profile, venues, zh }: {
  draft: Selection; profile: Profile; venues?: PreviewScope; zh: boolean
}) {
  const { location } = useUserLocation()
  const params = useMemo(() => ({ ...catalogParams(profile, location, draft), venues }), [profile, location, draft, venues])
  const { data, error } = useCatalogPage(preview, params, true, 140)
  return <div className="fit-preview" role="status" aria-live="polite" aria-atomic="true">
    {error ? (zh ? '暂时无法预览' : 'Preview unavailable')
      : !data ? (zh ? '正在匹配…' : 'Checking…')
      : data.criteria.mode === 'browse' ? (zh ? `浏览 ${data.counts.matched} ${venues ? '家餐厅' : '道菜'}`
        : `${data.counts.matched} ${venues ? 'venues' : 'dishes'} to browse`)
      : <>
        <strong>{data.counts.matched} {zh ? '符合条件' : data.counts.matched === 1 ? 'match' : 'matches'}</strong>
        <span> · </span>
        <strong>{data.counts.pending} {zh ? '待核实' : 'to confirm'}</strong>
      </>}
  </div>
}
