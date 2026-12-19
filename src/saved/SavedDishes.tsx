import { lazy, Suspense, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, CircleAlert, CircleCheck, CircleHelp } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CatalogDishCard } from '../discover/CatalogDiscover'
import { DishCard } from '../discover/DiscoverPage'
import { DishDetailSheet } from '../discover/DishDetailSheet'
import { DishDetails } from '../discover/DishDetails'
import { useEligibilitySession } from '../eligibility/EligibilityProvider'
import type { Decision } from '../matching/types'
import { MenuItemDetails } from '../restaurant/MenuItemDetails'
import { menuEvidenceFor } from '../taste-of-home/dining'
import { Photo, reasonText } from '../restaurant/presentation'
import { savedKey } from './records'
import { SaveButton, useSavedDishes } from './useSavedDishes'
import { useSavedMenu, type Entry } from './useSavedMenu'

const MenuDialog = lazy(() => import('../taste-of-home/PublishedVenue').then(m => ({ default: m.MenuDialog })))

export function SavedCheck({ decision, incomplete, standard }: {
  decision: Decision; incomplete: boolean; standard?: boolean
}) {
  const conflict = decision.status === 'EXCLUDED'
  const pending = incomplete || decision.status !== 'MATCHED' || !!decision.pendingChecks.length
  const Icon = conflict ? CircleAlert : pending ? CircleHelp : CircleCheck
  const reasons = conflict ? decision.conflicts : decision.pendingChecks
  const lines = [...new Set(reasons.map(reason => {
    const message = reasonText(reason, false)
    if (reason.evidenceSource === 'ai_inferred') return message.replace(/^Contains /, 'May contain ') + ' Confirm this estimate with staff.'
    return standard ? message.replace(/^Confirmed to contain /, 'The standard recipe lists ') : message
  }))]
  return <div className="saved-check" data-tone={conflict ? 'conflict' : pending ? 'pending' : 'match'}>
    <strong><Icon size={17} />{conflict ? 'Dietary conflict' : pending ? 'Needs confirmation' : 'No known conflicts'}</strong>
    {standard && <p>Based on the standard recipe. Confirm with staff.</p>}
    {lines.map(line => <p key={line}>{line}</p>)}
  </div>
}

function SavedGridCard({ entry, open }: { entry: Entry; open: () => void }) {
  if (entry.kind === 'menu') {
    const { item, distance, venue } = entry
    const evidence = menuEvidenceFor(item.dish)
    return <DishCard item={{ ...item, restaurant: venue.restaurant }} distanceMeters={distance} familiar={[]} browse={false} zh={false} open={open}
      savedCheck={<SavedCheck decision={item} standard={!!(evidence?.catalogId || evidence?.recipeUrl)}
        incomplete={!item.dish.ingredients?.length || item.dish.ingredientStatus !== 'complete'} />} />
  }
  if (entry.kind !== 'live') return null
  const { dish, venue, distance, published, ref } = entry
  const incomplete = published ? dish.merchantFacts?.ingredients?.status !== 'confirmed'
    : !dish.factEntries.some(f => f.status === 'confirmed') && !dish.confirmedTags.length
  return <CatalogDishCard zh={false} browse={entry.browse} open={open}
    item={{ ...dish, nearestVenue: venue, nearestVenueDistanceMeters: distance, nearbyVenueCount: 0, flavorBridgeNotes: '' }}
    saved={{ venueId: ref.venueId, price: dish.dishPriceRmb,
      check: <SavedCheck decision={dish} incomplete={incomplete || entry.browse} standard={!published} /> }} />
}

function Preview({ entry, open }: { entry: Entry; open: () => void }) {
  const dish = entry.kind === 'menu' ? entry.item.dish : entry.kind === 'live' ? entry.dish : undefined
  const name = dish ? dish.nameEn || dish.nameZh : entry.kind === 'loading' ? 'Loading dish…' : 'Dish unavailable'
  const image = entry.kind === 'menu' ? entry.item.dish.image : entry.kind === 'live' ? entry.dish.dishImage : undefined
  return <article className="saved-mini">
    <span className="saved-thumb"><Photo food src={image ?? undefined} />
      <SaveButton {...entry.ref} name={name} />
    </span>
    <div>
      {dish ? <button onClick={open} aria-haspopup="dialog">{name}</button> : <strong>{name}</strong>}
      {entry.kind === 'missing' && <p>Needs confirmation</p>}
    </div>
  </article>
}

export function SavedDishes({ preview = false }: { preview?: boolean }) {
  const { rows, view } = useSavedDishes()
  const { userId, profile } = useEligibilitySession()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [nearest, sort] = useState(false)
  const [selected, select] = useState<Entry>()
  const visible = useMemo(() => preview ? rows.slice(0, 3) : rows, [rows, preview])
  const { entries, ingredients, criteria, taste, dictionary } = useSavedMenu(visible)
  if (nearest) entries.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
  const close = () => select(undefined)
  const title = <>Saved dishes <span>({rows.length})</span></>
  return <section className={preview ? 'saved-preview' : 'saved-page discover-page'}>
    {!preview && <button className="me-link" onClick={() => state?.returnKey ? navigate(-1) : navigate('/me', { replace: true })}>
      <ArrowLeft size={18} />Back</button>}
    <div className="me-heading">
      {preview ? <h2>{title}</h2> : <h1>{title}</h1>}
      {preview ? !!rows.length && <button className="me-link" onClick={view}>View all <ArrowRight size={17} /></button> :
        !!rows.length && <label className="saved-sort">Sort by
          <select value={nearest ? 'nearest' : 'recent'} onChange={e => sort(e.target.value === 'nearest')}>
            <option value="recent">Recently saved</option><option value="nearest">Nearest</option>
          </select>
        </label>}
    </div>
    {!rows.length ? <div className="saved-empty">
      <Bookmark size={26} />
      <div><strong>No saved dishes yet</strong><p>Save dishes you’d like to try later.</p></div>
      <Link className="me-link" to="/discover" state={{ tasteUser: userId }}>Explore dishes <ArrowRight size={16} /></Link>
    </div> : <div className={preview ? 'saved-strip' : 'cards grid sm:grid-cols-2 lg:grid-cols-3'}>
      {entries.map(entry => {
        const props = { entry, open: () => select(entry) }
        return preview || entry.kind === 'missing' || entry.kind === 'loading'
          ? <Preview key={savedKey(entry.ref)} {...props} />
          : <SavedGridCard key={savedKey(entry.ref)} {...props} />
      })}
    </div>}
    {selected?.kind === 'menu' && (taste && menuEvidenceFor(selected.item.dish)
      ? <MenuItemDetails venue={selected.venue} item={selected.item} criteria={taste.result.criteria} zh={false} dictionary={dictionary} close={close} />
      : <DishDetails item={selected.item} restaurant={selected.venue.restaurant}
          distanceMeters={selected.distance} ingredients={ingredients} criteria={criteria} zh={false} userId={userId}
          cuisines={[]} extras={[]} review={false} close={close} />)}
    {selected?.kind === 'live' && (selected.published
      ? <Suspense fallback={null}><MenuDialog page={{ profile, zh: false, userId }} detail={selected.published}
          dish={selected.dish} close={close} stale={false} /></Suspense>
      : <DishDetailSheet {...selected.ref} preloadedDish={selected.dish} profile={profile} userId={userId}
          zh={false} browse={selected.browse} close={close} showNearbyVenues={!selected.ref.venueId} />)}
  </section>
}
