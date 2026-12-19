import { SaveButton } from '../saved/useSavedDishes'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, ChevronRight, CircleAlert, CircleHelp, Info, MapPin, ShieldAlert, Sparkles, Star, Store, Utensils, X } from 'lucide-react'
import { fetchDishDetail, type DishDetailRecord, type DishDetailResponse, type VenueSummary } from '../api/catalogApi'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import type { Profile } from '../profile/guide'
import { Photo } from '../restaurant/presentation'
import type { ReactNode } from 'react'
import '../restaurant/restaurant.css'
import './desktop-dish.css'

const DesktopDishDetails = lazy(() => import('./DesktopDishDetails'))

const desktopQuery = '(min-width: 1024px)'
function subscribeToDesktop(change: () => void) {
  const query = window.matchMedia(desktopQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

type Props = {
  userId: string
  radiusOverride?: number | null
  cuisines?: string[]
  dishId: string
  venueId?: string
  /** If opened from inside a restaurant page, pass the already-loaded dish detail directly */
  preloadedDish?: DishDetailRecord
  /** Optional photo fallback (e.g. nearest venue or current restaurant cover photo) */
  fallbackPhoto?: string
  profile: Profile
  pausedNeeds?: string[]
  extras?: string[]
  religionTabooIds?: string[]
  overrideVeg?: string
  overrideVegExtra?: string[]
  overrideAllergens?: string[]
  zh: boolean
  browse: boolean
  close: () => void
  /** Show nearby serving venues (used when opened from Discover food tab) */
  showNearbyVenues?: boolean
  nearbyVenueCount?: number
  /** Optional Dietary Card button slot when opened from a venue menu */
  actionSlot?: ReactNode
}

const STATUS_META = {
  MATCHED: { Icon: Check, zh: '符合当前饮食要求', en: 'Matches your preferences' },
  NEEDS_CONFIRMATION: { Icon: CircleHelp, zh: '含待核实/可调整项', en: 'Confirmation needed' },
  EXCLUDED: { Icon: CircleAlert, zh: '存在饮食要求冲突', en: 'Dietary conflict found' },
  BROWSE: { Icon: Info, zh: '仅供浏览（未核对饮食限制）', en: 'Browsing only' },
} as const

export function DishDetailSheet({
  userId, cuisines, radiusOverride, dishId, venueId, preloadedDish, fallbackPhoto, profile, pausedNeeds, extras, religionTabooIds, overrideVeg, overrideVegExtra, overrideAllergens, zh, browse, close, showNearbyVenues = false, nearbyVenueCount, actionSlot,
}: Props) {
  const desktop = useSyncExternalStore(subscribeToDesktop, () => window.matchMedia(desktopQuery).matches, () => false)
  const venueLimit = desktop && nearbyVenueCount ? nearbyVenueCount : 20
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const { location, radiusKm: defaultRadius } = useUserLocation()
  const radiusKm = radiusOverride === undefined ? defaultRadius : radiusOverride
  const { key, pathname } = useLocation()
  const [detail, setDetail] = useState<DishDetailResponse | null>(null)
  const [loading, setLoading] = useState(!preloadedDish || showNearbyVenues)
  const [error, setError] = useState('')

  useLayoutEffect(() => {
    const sheet = dialog.current
    if (!sheet) return
    if (!sheet.open) sheet.showModal()
    return () => { if (sheet.open) sheet.close() }
  }, [])

  useEffect(() => {
    if (preloadedDish && !showNearbyVenues) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchDishDetail(dishId, {
      profile,
      pausedNeeds,
      extras,
      religionTabooIds,
      overrideVeg,
      overrideVegExtra,
      overrideAllergens,
      lat: location.latWgs84,
      lon: location.lonWgs84,
      radiusKm,
      cuisines, venueLimit,
    }, controller.signal)
      .then(res => {
        setDetail(res)
        setLoading(false)
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Failed to load dish details')
        setLoading(false)
      })
    return () => controller.abort()
  }, [venueLimit, cuisines, dishId, preloadedDish, showNearbyVenues, profile, pausedNeeds, extras, religionTabooIds, overrideVeg, overrideVegExtra, overrideAllergens, location.latWgs84, location.lonWgs84, radiusKm])

  const dish = detail?.dish ?? preloadedDish

  function openVenue(v: VenueSummary) {
    close()
    const state = pathname === '/search'
      ? { fromSearch: true, searchKey: key, tasteUser: userId }
      : { fromDiscover: true, discoverUser: userId, tasteUser: userId }
    navigate('/restaurants/' + encodeURIComponent(v.venueId), { state })
  }

  if (desktop) return (
    <dialog ref={dialog} className="dish-desktop" aria-modal="true" aria-labelledby="rd-dish-title"
      onCancel={close} onClick={event => { if (event.target === dialog.current) close() }}>
      <Suspense fallback={<div className="dish-top">
        <p id="rd-dish-title" role="status">{zh ? '正在加载菜品详情…' : 'Loading dish details…'}</p>
        <button className="dish-close" type="button" onClick={close} aria-label={zh ? '关闭' : 'Close'}>
          <X size={21} aria-hidden="true" />
        </button>
      </div>}>
        <DesktopDishDetails dish={dish} venueId={venueId} browse={browse} zh={zh} close={close} error={error}
          photo={dish?.dishImage || (!preloadedDish ? fallbackPhoto : undefined)}
          detail={showNearbyVenues ? detail : null} openVenue={openVenue} actionSlot={actionSlot} />
      </Suspense>
    </dialog>
  )

  const verifiedDishPhoto = dish?.dishImage || (fallbackPhoto?.startsWith('/images/') ? fallbackPhoto : undefined)
  const displayPhoto = verifiedDishPhoto || fallbackPhoto || detail?.nearbyVenues?.[0]?.coverPhoto
  const isVenueFallbackPhoto = !verifiedDishPhoto && Boolean(displayPhoto)
  const status = browse ? 'BROWSE' : (dish?.status ?? 'BROWSE')
  const { Icon, zh: statusZh, en: statusEn } = STATUS_META[status]

  const confirmedFacts = (dish?.factEntries ?? []).filter(f => f.status === 'confirmed')
  const likelyFacts = (dish?.factEntries ?? []).filter(f => f.status === 'likely_hidden')
  const checks = dish ? [...dish.conflicts, ...dish.pendingChecks, ...dish.matchedRules] : []

  return (
    <dialog
      ref={dialog}
      className="rd-sheet"
      aria-labelledby="rd-dish-title"
      onCancel={close}
      onClick={event => { if (event.target === dialog.current) close() }}
    >
      <div>
        <div className="rd-sheet-image">
          <Photo src={displayPhoto} food />
          {dish && <SaveButton dishId={dishId} venueId={venueId} name={dish.nameEn || dish.nameZh} />}
          <button type="button" onClick={close} aria-label={zh ? '关闭' : 'Close'}>
            <X size={21} />
          </button>
          {isVenueFallbackPhoto && (
            <span className="sheet-photo-note">{zh ? '关联门店参考图' : 'Serving venue photo'}</span>
          )}
        </div>

        <div className="rd-sheet-body">
          {loading && !dish && <p className="sheet-loading">{zh ? '正在加载菜品详情…' : 'Loading dish details…'}</p>}
          {error && <p className="sheet-error" role="alert">{error}</p>}

          {dish && <>
            <h2 id="rd-dish-title">{zh ? dish.nameZh : (dish.nameEn || dish.nameZh)}</h2>
            {dish.nameEn && dish.nameEn !== dish.nameZh && <p className="rd-translation">{zh ? dish.nameEn : dish.nameZh}</p>}
            {zh && dish.aliases.length > 1 && (
              <p className="rd-translation">
                <span>
                  常见别名：{dish.aliases.slice(0, 4).join('、')}
                </span>
              </p>
            )}

            {/* New 3-Axis Taste System Pills */}
            <div className="sheet-taste-row">
              <span className="taste-pill intensity">
                {zh ? `口味${dish.tasteTags.intensityZh}` : `${dish.tasteTags.intensityEn} Intensity`}
                {dish.tasteTags.factors?.composite_score != null && (
                  <em> ({dish.tasteTags.factors.composite_score.toFixed(1)}/10)</em>
                )}
              </span>
              {dish.tasteTags.flavorPreferences.map((fp, i) => (
                <span className="taste-pill flavor" key={fp}>
                  {zh ? dish.tasteTags.flavorPreferencesZh[i] : dish.tasteTags.flavorPreferencesEn[i]}
                </span>
              ))}
              <span className={'taste-pill spice ' + dish.tasteTags.spiciness}>
                {zh ? dish.tasteTags.spicinessZh : dish.tasteTags.spicinessEn}
              </span>
            </div>

            {dish.flavorBridgeNotes && (
              <p className="sheet-bridge-note">
                <Sparkles size={15} aria-hidden="true" />
                <span>{zh ? (dish.flavorBridgeNotesZh || dish.flavorBridgeNotes) : dish.flavorBridgeNotes}</span>
              </p>
            )}

            {/* Dietary Check Summary */}
            <div className="rd-dish-check" data-match={status}>
              <h3><Icon size={18} />{zh ? statusZh : statusEn}</h3>
              {status !== 'BROWSE' && checks.length > 0 && (
                <ul className="rd-reasons">
                  {checks.map((c, idx) => (
                    <li key={idx} data-check={c.status}>
                      <span>{zh ? c.messageZh : c.messageEn}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 4-State Transparent Ingredients & Allergens */}
            <div className="rd-recipe">
              <dl>
                <div>
                  <dt>{zh ? '明确主料与调料' : 'Confirmed ingredients & sauces'}</dt>
                  <dd>
                    {zh
                      ? (confirmedFacts.length > 0
                          ? confirmedFacts.map(f => f.labelZh).join('、')
                          : dish.confirmedTags.length > 0
                            ? dish.confirmedTags.map(t => t.zh).join('、')
                            : '以标准菜名常规做法为准')
                      : (dish.confirmedTags.length > 0
                          ? dish.confirmedTags.map(t => t.en).join(', ')
                          : 'Standard dish baseline')}
                  </dd>
                </div>

                {(zh ? likelyFacts.length > 0 : dish.likelyHiddenTags.length > 0) && (
                  <div>
                    <dt>{zh ? '后厨常见隐性配料' : 'Likely hidden kitchen ingredients'}</dt>
                    <dd>
                      {zh
                        ? likelyFacts.map(f => f.labelZh).join('、')
                        : dish.likelyHiddenTags.map(t => t.en).join(', ')}
                    </dd>
                  </div>
                )}

                <div>
                  <dt>{zh ? '明确含有的过敏原' : 'Confirmed allergens'}</dt>
                  <dd>
                    {dish.allergens.confirmed.length > 0
                      ? dish.allergens.confirmed.map(a => (zh ? a.zh : a.en)).join(zh ? '、' : ', ')
                      : (zh ? '标准配方未明确含 14 大核心过敏原' : 'No confirmed core-14 allergens in baseline recipe')}
                  </dd>
                </div>

                {dish.allergens.likelyHidden.length > 0 && (
                  <div>
                    <dt>{zh ? '可能含有的隐性过敏原' : 'May contain (hidden priors)'}</dt>
                    <dd>{dish.allergens.likelyHidden.map(a => (zh ? a.zh : a.en)).join(zh ? '、' : ', ')}</dd>
                  </div>
                )}
              </dl>

              {dish.actionableTipsZh.length > 0 && (
                <div className="sheet-tips">
                  <h4><ShieldAlert size={16} aria-hidden="true" />{zh ? '广州点单避坑提醒' : 'Guangzhou ordering tips'}</h4>
                  <ul>
                    {(zh || !dish.actionableTipsEn?.length ? dish.actionableTipsZh : dish.actionableTipsEn).map((tip, i) => <li key={i}>{tip}</li>)}
                  </ul>
                </div>
              )}

              <p className="rd-source">
                <AlertTriangle size={14} aria-hidden="true" />
                {status === 'EXCLUDED'
                  ? (zh ? '结论：不建议点这道菜。' : 'Verdict: Not recommended for you.')
                  : status === 'NEEDS_CONFIRMATION'
                    ? (zh ? '结论：可能含忌口成分，点单前请向店员确认。' : 'Verdict: May contain restricted items — confirm before ordering.')
                    : status === 'MATCHED'
                      ? (zh ? '结论：常规做法符合你的饮食要求。' : 'Verdict: Typical recipe fits your dietary needs.')
                      : (zh ? '常规做法参考。' : 'Typical recipe reference.')}
              </p>
            </div>

            {actionSlot}

            {/* Nearby Serving Restaurants sorted by distance */}
            {showNearbyVenues && (
              <section className="sheet-nearby-venues">
                <div className="sheet-nearby-header">
                  <h3>
                    <Store size={17} aria-hidden="true" />
                    {zh ? '附近提供这道菜的餐厅（按距离排序）' : 'Nearby restaurants serving this dish (by distance)'}
                  </h3>
                  {detail && (
                    <span className="sheet-nearby-count">
                      {detail.servingCounts.showingFallbackCityWide
                        ? (zh ? `当前半径内暂无，已展示全广州最近 ${detail.nearbyVenues.length} 家` : `None within radius; showing ${detail.nearbyVenues.length} nearest in GZ`)
                        : (zh ? `半径内 ${detail.servingCounts.inRadius} 家 · 全市 ${detail.servingCounts.cityWide} 家` : `${detail.servingCounts.inRadius} nearby · ${detail.servingCounts.cityWide} in GZ`)}
                    </span>
                  )}
                </div>

                {loading && !detail ? (
                  <p className="sheet-loading">{zh ? '正在按距离查找附近餐厅…' : 'Finding nearest restaurants…'}</p>
                ) : detail?.nearbyVenues.length ? (
                  <div className="sheet-venue-list">
                    {detail.nearbyVenues.map(v => (
                      <button
                        type="button"
                        key={v.venueId}
                        className="sheet-venue-row"
                        onClick={() => openVenue(v)}
                      >
                        <div className="sheet-venue-main">
                          <strong>{zh ? v.nameZh : v.nameEn}</strong>
                          <span className="sheet-venue-sub">
                            <MapPin size={13} aria-hidden="true" />
                            <b>{formatDistance(v.distanceMeters, zh)}</b>
                            {' · '}{v.district}{v.businessArea ? `·${v.businessArea}` : ''}
                            {' · '}¥{Math.round(v.priceRmb)}/{zh ? '人' : 'pp'}
                            {' · '}<Star size={12} aria-hidden="true" />{v.rating.toFixed(1)}
                          </span>
                        </div>
                        <ChevronRight size={17} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="sheet-loading">
                    <Utensils size={15} /> {zh ? '暂未找到在售门店' : 'No serving venues found'}
                  </p>
                )}
              </section>
            )}
          </>}
        </div>
      </div>
    </dialog>
  )
}
