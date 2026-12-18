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

type Props = {
  draft: Selection; profile: Profile; venues?: PreviewScope; zh: boolean
}

function Count({ draft, profile, venues, zh }: Props) {
  const { location } = useUserLocation()
  const params = useMemo(() => ({ ...catalogParams(profile, location, draft), venues }), [profile, location, draft, venues])
  const { data, error } = useCatalogPage(preview, params, true, 140)
  return <div>
    {venues ? zh ? '餐厅' : 'Venues' : zh ? '菜品' : 'Dishes'}{' · '}
    {error ? (zh ? '暂时无法预览' : 'Preview unavailable')
      : !data ? (zh ? '正在匹配…' : 'Checking…')
      : data.criteria.mode === 'browse' ? data.counts.matched
      : <>
        <strong>{data.counts.matched} {zh ? '符合' : data.counts.matched === 1 ? 'match' : 'matches'}</strong>
        {data.counts.pending > 0 && <strong className="fit-pending"> · {data.counts.pending} {zh ? '待核实' : 'pending'}</strong>}
      </>}
  </div>
}

export function Preview({ venues, ...shared }: Props) {
  return <div className="fit-preview" role="status" aria-live="polite" aria-atomic="true">
    <Count {...shared} />
    {venues && <Count {...shared} venues={venues} />}
  </div>
}
