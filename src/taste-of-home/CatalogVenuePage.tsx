import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, Check, ChevronDown, ChevronRight, CircleAlert, CircleHelp,
  ClipboardList, Clock, Copy, Info, Languages, MapPin, Phone, ShieldCheck, ShieldX, Star, Store,
} from 'lucide-react'
import { fetchVenueDetail, type DishDetailRecord, type VenueDetailResponse } from '../api/catalogApi'
import { ContextCard } from '../dietary-card/DietaryCardPage'
import { DishDetailSheet } from '../discover/DishDetailSheet'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import type { MatchStatus } from '../matching/types'
import type { Profile } from '../profile/guide'
import { staffQuestions, type CommunicationData } from '../restaurant/communication'
import { Photo, ReasonList, statusIcon, statusName } from '../restaurant/presentation'
import '../restaurant/restaurant.css'
import { DesktopVenue } from './DesktopVenue'

import type { SharedCatalogFilters } from '../UnifiedFilterBar'
import type { catalogSearchNeeds } from '../search/catalogSearch'

export type CatalogVenueProps = {
  filters?: SharedCatalogFilters
  searchNeeds: ReturnType<typeof catalogSearchNeeds>
  profile: Profile
  userId: string
  zh: boolean
  back: () => void
  switchLanguage: () => void
}

function buildCommunicationContext(
  detail: VenueDetailResponse,
  dish?: DishDetailRecord
): CommunicationData {
  const { venue, criteria } = detail
  const pendingChecks = (dish ?? venue).pendingChecks.filter(r => r.ruleId !== 'PROFILE_SKIPPED')
    .map(check => check.ruleId === 'HALAL_SIGNAGE_CLUE' ? { ...check, ruleId: 'HALAL_CERTIFICATION' } : check)
  return {
    restaurant: { nameZh: venue.nameZh, nameEn: venue.nameEn },
    dish: dish ? { nameZh: dish.nameZh, nameEn: dish.nameEn } : undefined,
    conflicts: dish ? dish.conflicts : venue.conflicts,
    requirements: {
      requiredCertifications: criteria.requiredCertifications as ('halal' | 'kosher')[],
      requiredVenueType: criteria.requiredVenueType as ('vegetarian' | 'vegan' | undefined),
      requiredChecks: criteria.requiredChecks,
      excludedIngredients: criteria.excludedTags,
      excludedIngredientGroups: [],
      customRestrictions: [],
      unresolvedRestrictions: [],
    },
    allergens: criteria.allergens,
    uncertainAllergens: criteria.allergyUncertain,
    pendingChecks,
    questions: staffQuestions(pendingChecks),
  }
}

function hasPositiveCert(status: string | undefined) {
  return status === 'certified' || status === 'signage_clue'
}

function certLabel(status: string | undefined, zh: boolean) {
  if (status === 'certified') return zh ? '已核实官方认证（L1）' : 'Verified Official Cert (L1)'
  return zh ? '门头/品类线索（L2，需现场核证）' : 'Signage / Category Clue (L2, confirm on site)'
}

const desktopQuery = '(min-width: 960px)'
function subscribeDesktop(change: () => void) {
  const query = window.matchMedia(desktopQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

function certificationRows(venue: VenueDetailResponse['venue'], zh: boolean) {
  const positiveCertRows: { key: string; label: string; value: string }[] = []
  if (hasPositiveCert(venue.certifications?.halal_certified?.status)) {
    positiveCertRows.push({
      key: 'halal',
      label: zh ? '清真认证' : 'Halal certification',
      value: certLabel(venue.certifications?.halal_certified?.status, zh),
    })
  }
  if (hasPositiveCert(venue.certifications?.kosher_certified?.status)) {
    positiveCertRows.push({
      key: 'kosher',
      label: zh ? '犹太洁食认证' : 'Kosher certification',
      value: certLabel(venue.certifications?.kosher_certified?.status, zh),
    })
  }
  if (hasPositiveCert(venue.certifications?.pork_free_kitchen?.status)) {
    positiveCertRows.push({
      key: 'pork_free',
      label: zh ? '无猪肉后厨' : 'Pork-free kitchen',
      value: certLabel(venue.certifications?.pork_free_kitchen?.status, zh),
    })
  }
  if (venue.isPureVegetarianVenue) {
    positiveCertRows.push({
      key: 'pure_veg',
      label: zh ? '整店素食类型' : 'Venue diet type',
      value: zh ? '素食专营馆（L2 线索）' : 'Vegetarian venue (L2 clue)',
    })
  }
  return positiveCertRows
}

export function CatalogVenuePage({ filters, searchNeeds, profile, userId, zh, back, switchLanguage }: CatalogVenueProps) {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches, () => false)
  const { restaurantId } = useParams()
  const { location } = useUserLocation()
  const [detail, setDetail] = useState<VenueDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [group, setGroup] = useState<MatchStatus>('MATCHED')
  const [selectedDish, setSelectedDish] = useState<DishDetailRecord | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!restaurantId) { setNotFound(true); setLoading(false); return }
    const controller = new AbortController()
    setLoading(true)
    setNotFound(false)
    fetchVenueDetail(restaurantId, {
      profile,
      ...(filters ? {
        pausedNeeds: filters.pausedNeeds, extras: filters.extras, religionTabooIds: filters.religionTabooIds,
        overrideVeg: filters.veg, overrideVegExtra: filters.vegExtra, overrideAllergens: filters.allergens,
      } : searchNeeds),
      lat: location.latWgs84,
      lon: location.lonWgs84,
    }, controller.signal)
      .then(res => {
        setDetail(res)
        if (res.venue.matchedDishCount === 0 && res.venue.pendingDishCount > 0) {
          setGroup('NEEDS_CONFIRMATION')
        } else {
          setGroup('MATCHED')
        }
        setLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setNotFound(true)
        setLoading(false)
      })
    return () => controller.abort()
  }, [restaurantId, profile, filters, searchNeeds.extras, searchNeeds.overrideAllergens, location.latWgs84, location.lonWgs84])

  const venue = detail?.venue
  const title = venue ? (zh ? venue.nameZh : venue.nameEn) : (zh ? '餐厅详情' : 'Restaurant details')

  useEffect(() => {
    const previous = document.title
    document.title = title + ' · Beyond the Menu'
    return () => { document.title = previous }
  }, [title])

  const backText = zh ? '返回列表' : 'Back to list'
  const languageBtn = (
    <button type="button" className="rd-language" onClick={switchLanguage} aria-label={zh ? 'Switch to English' : '切换到中文'}>
      <Languages size={18} />{zh ? 'EN' : '中文'}
    </button>
  )

  if (loading && !detail) {
    return (
      <section className="rd-missing">
        {languageBtn}
        <Store size={36} />
        <p>{zh ? '正在加载门店详情与实时匹配菜单…' : 'Loading restaurant details & menu checks…'}</p>
      </section>
    )
  }

  if (notFound || !detail || !venue) {
    return (
      <section className="rd-missing">
        {languageBtn}
        <Store size={38} />
        <h1 tabIndex={-1} ref={heading}>{zh ? '找不到这家餐厅' : 'Restaurant not found'}</h1>
        <p>{zh ? '链接可能有误，或这家门店不在当前数据齐全门店库中。' : 'Check the link or return to the restaurant list.'}</p>
        <button type="button" onClick={back}><ArrowLeft size={18} />{backText}</button>
      </section>
    )
  }

  const browse = detail.criteria.mode === 'browse'
  const matchStatus = browse ? 'BROWSE' : venue.status
  const StatusIcon = { MATCHED: ShieldCheck, NEEDS_CONFIRMATION: CircleHelp, EXCLUDED: ShieldX, BROWSE: Info }[matchStatus]
  const summaryTitle = {
    MATCHED: zh ? '符合当前饮食要求' : 'Matches your preferences',
    NEEDS_CONFIRMATION: zh ? '部分信息需要现场核实' : 'Confirmation needed',
    EXCLUDED: zh ? '存在饮食要求冲突' : 'Dietary conflicts found',
    BROWSE: zh ? '当前仅供浏览，尚未核对饮食要求' : 'Browsing only · dietary needs not checked',
  }[matchStatus]

  const allReasons = [...venue.conflicts, ...venue.pendingChecks, ...venue.matchedRules]
  const amapUrl = `https://uri.amap.com/marker?position=${venue.lonGcj02},${venue.latGcj02}&name=${encodeURIComponent(venue.nameZh)}&coordinate=gaode&callnative=0`

  async function copyAddress() {
    if (!venue) return
    try {
      await navigator.clipboard.writeText(venue.address)
      setCopyState('done')
    } catch {
      setCopyState('failed')
    }
  }

  const counts: Record<MatchStatus, number> = {
    MATCHED: venue.matchedDishCount,
    NEEDS_CONFIRMATION: venue.pendingDishCount,
    EXCLUDED: venue.excludedDishCount,
  }
  const visibleDishes = browse ? detail.dishes : detail.dishes.filter(d => d.status === group)

  const positiveCertRows = certificationRows(venue, zh)
  const locationActions = (
    <div className="rd-location-actions">
      <button type="button" onClick={copyAddress}>
        {copyState === 'done' ? <Check size={16} /> : <Copy size={16} />}
        <span role="status">
          {desktop && copyState === 'failed' ? (zh ? '复制失败，请重试' : 'Copy failed. Try again')
            : copyState === 'done' ? (zh ? '已复制地址' : 'Copied') : (zh ? '复制中文地址' : 'Copy address')}
        </span>
      </button>
      <a href={amapUrl} target="_blank" rel="noopener noreferrer">
        {zh ? '高德地图坐标导航' : 'Open in Amap'}
        <ArrowUpRight size={16} />
      </a>
    </div>
  )

  const content = desktop ? (
    <DesktopVenue key={venue.venueId} detail={detail} profile={profile} userId={userId} zh={zh}
      filters={filters} searchNeeds={searchNeeds} back={back} languageButton={languageBtn}
      locationActions={locationActions} certifications={positiveCertRows} onSelect={setSelectedDish} />
  ) : (
    <>
      <div className="rd-hero">
        <Photo src={venue.coverPhoto} />
        <button type="button" className="rd-back" onClick={back} aria-label={backText}>
          <ArrowLeft size={22} />
        </button>
        {languageBtn}
      </div>

      <div className="rd-rail">
        <div className="rd-intro">
          <div className="rd-title">
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
            {venue.nameEn !== venue.nameZh && <p className="rd-translation">{zh ? venue.nameEn : venue.nameZh}</p>}
          </div>

          {/* Real DB Metrics Row: Distance + Avg Price + Rating + Cuisine + District */}
          <p className="rd-meta rd-meta-metrics">
            <span className="dish-distance-badge">
              <MapPin size={14} aria-hidden="true" />
              {zh ? `距${location.labelZh} ` : `${formatDistance(venue.distanceMeters, zh)} from ${location.labelEn}`}
              {zh && formatDistance(venue.distanceMeters, zh)}
            </span>
            <span className="venue-metric-pill">¥{Math.round(venue.priceRmb)}/{zh ? '人' : 'pp'}</span>
            <span className="venue-metric-pill rating"><Star size={14} aria-hidden="true" />{venue.rating.toFixed(1)}</span>
          </p>

          <p className="rd-meta">
            {zh ? venue.cuisineZh : venue.cuisineEn} · {venue.district}{venue.businessArea ? ` · ${venue.businessArea}` : ''}
            {venue.zoneName ? ` · ${venue.zoneName}` : ''}
          </p>

          {(venue.signageBadges.length > 0 || venue.badges.length > 0) && (
            <div className="venue-badges-row">
              {venue.signageBadges.map(b => (
                <span key={b.id} className="venue-badge l2"><BadgeCheck size={14} />{zh ? b.zh : b.en}</span>
              ))}
              {venue.badges.map(b => (
                <span key={b} className="venue-badge authority"><BadgeCheck size={14} />{b}</span>
              ))}
            </div>
          )}

          {venue.openingHours && <p className="rd-meta"><Clock size={16} />{venue.openingHours}</p>}
          {venue.phones.length > 0 && (
            <p className="rd-meta">
              <Phone size={16} />
              {venue.phones.join(' / ')}
            </p>
          )}

          <section className="rd-summary" data-match={matchStatus} aria-live="polite">
            <h2><StatusIcon size={22} />{summaryTitle}</h2>
            {detail.criteria.mode === 'unrestricted' && (
              <p>{zh ? '您未设置特殊饮食限制。' : 'No dietary restrictions selected.'}</p>
            )}
            {!browse && <ReasonList checks={allReasons} zh={zh} count={venue.matchedDishCount} />}
            <Link to="/settings" state={{ fromRestaurant: true }} onClick={() => window.scrollTo(0, 0)}>
              {userId === 'mine'
                ? (zh ? '修改饮食偏好' : 'Edit dietary preferences')
                : (zh ? '查看演示用户偏好' : 'View demo preferences')}
              <ChevronRight size={16} />
            </Link>
          </section>
        </div>

        {/* Certifications & Kitchen Environment Priors — only render positive certs/clues */}
        {(() => {
          if (positiveCertRows.length === 0 && venue.kitchenRiskPriors.length === 0) return null

          const summaryLabel = positiveCertRows.length > 0 && venue.kitchenRiskPriors.length > 0
            ? (zh ? '认证线索与后厨隐性风险提示' : 'Certifications & kitchen risk priors')
            : positiveCertRows.length > 0
              ? (zh ? '餐厅认证与专营线索' : 'Certifications & venue clues')
              : (zh ? '后厨隐性风险提示' : 'Kitchen hidden-risk priors')

          return (
            <details className="rd-facts" open>
              <summary>
                <BadgeCheck size={20} />
                {summaryLabel}
                <ChevronDown size={18} />
              </summary>
              <div className="rd-facts-body">
                {positiveCertRows.map(row => (
                  <div key={row.key} className="rd-fact">
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </div>
                ))}

                {venue.kitchenRiskPriors.length > 0 && <>
                  <h3>{zh ? '后厨常见隐性风险先验（点单建议核实）' : 'Guangzhou kitchen hidden-risk priors'}</h3>
                  <ul className="venue-priors-list">
                    {venue.kitchenRiskPriors.map(p => (
                      <li key={p.id}>
                        <CircleAlert size={14} aria-hidden="true" />
                        <span>{zh ? p.zh : p.en}</span>
                      </li>
                    ))}
                  </ul>
                </>}
                <p className="rd-source">
                  {zh
                    ? '注：门头/品类线索仅作筛查参考，严重过敏与教法限制请现场确认。'
                    : 'Note: Signage and category clues are for reference only; confirm severe allergies and religious rules on site.'}
                </p>
              </div>
            </details>
          )
        })()}

        {/* Location + Real GCJ-02 Amap Navigation */}
        <section className="rd-location">
          <h2><MapPin size={19} />{zh ? '餐厅位置与导航' : 'Location & directions'}</h2>
          <p>{venue.address}</p>
          {locationActions}
        </section>
      </div>

      {/* Real Matched Canonical Menu */}
      <section className="rd-menu" aria-labelledby="rd-menu-title">
        <h2 id="rd-menu-title">
          {zh ? `门店已收录标准菜单（${detail.dishes.length} 道）` : `Recorded Menu (${detail.dishes.length})`}
        </h2>

        {!detail.dishes.length ? (
          <p className="rd-empty">
            <ClipboardList size={19} />
            {zh ? '这家店暂无已映射的标准菜品。' : 'No mapped canonical dishes listed.'}
          </p>
        ) : <>
          {!browse && (
            <div className="rd-groups" role="group" aria-label={zh ? '按匹配状态查看菜品' : 'Filter dishes by match'}>
              {(Object.keys(counts) as MatchStatus[]).map(st => (
                <button key={st} type="button" data-match={st} aria-pressed={group === st} onClick={() => setGroup(st)}>
                  {statusName(st, zh)} <span>{counts[st]}</span>
                </button>
              ))}
            </div>
          )}

          <div aria-live="polite">
            {!visibleDishes.length && (
              <p className="rd-empty">
                {zh ? '该分组下暂无菜品。' : 'No dishes in this group.'}
              </p>
            )}
            {visibleDishes.map(dish => {
              const st = browse ? 'BROWSE' : dish.status
              const Icon = statusIcon[st]
              const topReason = dish.conflicts[0] ?? dish.pendingChecks[0] ?? dish.matchedRules[0]
              return (
                <button
                  type="button"
                  className="rd-item"
                  key={dish.dishId}
                  data-match={st}
                  data-item={dish.dishId}
                  aria-haspopup="dialog"
                  onClick={() => setSelectedDish(dish)}
                >
                  <span className="rd-thumb"><Photo src={dish.dishImage ?? undefined} food /></span>
                  <span className="rd-item-description">
                    <strong>{zh ? dish.nameZh : (dish.nameEn || dish.nameZh)}</strong>
                    <span className="rd-item-taste-inline">
                      {zh ? dish.tasteTags.intensityZh : dish.tasteTags.intensityEn}
                      {dish.tasteTags.flavorPreferences.length > 0 && (
                        ' · ' + (zh ? dish.tasteTags.flavorPreferencesZh : dish.tasteTags.flavorPreferencesEn).join(' / ')
                      )}
                      {' · '}{zh ? dish.tasteTags.spicinessZh : dish.tasteTags.spicinessEn}
                    </span>
                    {!browse && (
                      <span className="rd-item-reason">
                        <Icon size={16} />
                        <span>
                          <b>{statusName(st, zh)}</b>
                          {detail.criteria.mode === 'restricted' && st === 'MATCHED'
                            ? (zh
                                ? ' · 常规做法未见忌口（暂无门店配料实证，点单请核实）'
                                : ' · No restricted items in typical recipe (unverified by venue — confirm on order)')
                            : topReason && ' · ' + (zh ? topReason.messageZh : topReason.messageEn)}
                        </span>
                      </span>
                    )}
                  </span>
                  <ChevronRight size={18} />
                </button>
              )
            })}
          </div>
        </>}
      </section>
    </>
  )

  return (
    <article className={desktop ? 'venue-desktop' : 'rd-page'}>
      {content}
      <div className="rd-actions">
        <ContextCard
          context={buildCommunicationContext(detail)}
          profile={profile}
          zh={zh}
          userId={userId}
        />
        <button type="button" onClick={back}><ArrowLeft size={17} />{backText}</button>
      </div>

      {selectedDish && (
        <DishDetailSheet userId={userId}
          dishId={selectedDish.dishId}
          preloadedDish={selectedDish}
          fallbackPhoto={selectedDish.dishImage ?? venue.coverPhoto}
          profile={profile}
          zh={zh}
          browse={browse}
          close={() => setSelectedDish(null)}
          actionSlot={
            <ContextCard
              context={buildCommunicationContext(detail, selectedDish)}
              profile={profile}
              zh={zh}
              userId={userId}
            />
          }
        />
      )}
    </article>
  )
}
