import { SaveVenueButton } from '../saved/useSavedDishes'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useMatch } from 'react-router-dom'
import {
  ArrowLeft, BadgeCheck, ChevronDown, ChevronRight, Clock, Info, MapPin, Navigation,
  Phone, SlidersHorizontal, Star,
} from 'lucide-react'
import type { MatchReason, MatchStatus } from '../matching'
import type { DishDetailRecord, VenueDetailResponse } from '../api/catalogApi'
import { allergenName, bundledReligionSpec, filterChoices, filtersFromProfile } from '../discover/filters/model'
import { formatDistance, useUserLocation } from '../location/LocationProvider'
import { Photo, ReasonList } from '../restaurant/presentation'
import type { CatalogVenueProps } from './CatalogVenuePage'
import { CatalogVenueMenu } from './CatalogVenueMenu'
import './desktop-venue.css'

const desktopQuery = '(min-width: 960px)'
function subscribeDesktop(change: () => void) {
  const query = window.matchMedia(desktopQuery)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

export function useDesktopVenue() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches, () => false)
}

type Props = Omit<CatalogVenueProps, 'switchLanguage'> & {
  detail: VenueDetailResponse
  languageButton: ReactNode
  locationActions: ReactNode
  certifications: { key: string; label: string; value: string }[]
  onSelect: (dish: DishDetailRecord) => void
}

export function VenueCover({ detail, zh }: Pick<Props, 'detail' | 'zh'>) {
  const [failed, setFailed] = useState(false)
  const { coverPhoto } = detail.venue
  if (coverPhoto && !failed) return (
    <img src={coverPhoto} alt="" fetchPriority="high" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  )
  // Only use a labelled example linked to this menu, never an excluded dish.
  const example = detail.dishes.find(d => d.status !== 'EXCLUDED' && d.dishImage)
  if (!example) return <Photo />
  return <>
    <Photo src={example.dishImage ?? undefined} food />
    <span className="venue-example">{zh ? '菜品示意' : 'Dish example'} · {zh ? example.nameZh : example.nameEn}</span>
  </>
}

type Venue = VenueDetailResponse['venue']
type Overview = Pick<Venue, 'nameZh' | 'nameEn' | 'cuisineZh' | 'cuisineEn' | 'badges' |
  'signageBadges' | 'phones'> & Partial<Pick<Venue, 'district' | 'businessArea' | 'zoneName' |
    'priceRmb' | 'distanceMeters' | 'rating' | 'address' | 'openingHours'>> & { priceLabel?: string }

export function VenueOverview({ venue, cover, zh, locationActions }: Pick<Props, 'zh' | 'locationActions'> & {
  venue: Overview
  cover: ReactNode
}) {
  const { location } = useUserLocation()
  // Discover keeps the catalog's original badges. Taste shows its own
  // branch sources instead of a prompt to check halal certification.
  const taste = useMatch('/taste-of-home/restaurants/:restaurantId')
  const signage = taste ? venue.signageBadges.filter(b => b.id !== 'halal_signage') : venue.signageBadges
  const title = zh ? venue.nameZh || venue.nameEn : venue.nameEn || venue.nameZh
  const translation = zh ? venue.nameEn : venue.nameZh
  // Only split an explicitly labelled branch. Parentheses can also be part of a name.
  const branch = title.match(/^(.+?)\s*[(（]([^()（）]+(?:\bBranch|分店))[)）]$/i)
  const area = [venue.district, venue.businessArea, venue.zoneName].filter(Boolean).join(' · ')
  const price = venue.priceLabel || (venue.priceRmb && venue.priceRmb > 0 ? '¥' + Math.round(venue.priceRmb) + (zh ? '/人' : '/person') : '')
  const distance = formatDistance(venue.distanceMeters, zh)
  return (
    <section className="venue-overview" aria-labelledby="venue-title">
      <div className="venue-cover">{cover}</div>
      <div className="venue-info">
        <h1 id="venue-title">{branch ? <>{branch[1]} <span>{branch[2]}</span></> : title}</h1>
        {translation && translation !== title && <p lang={zh ? 'en' : 'zh-CN'}>{translation}</p>}
        <div className="venue-metrics">
          {!!venue.rating && <strong><Star size={17} fill="currentColor" />{venue.rating.toFixed(1)}</strong>}
          {price && <span>{price}</span>}
          {distance && <span><Navigation size={15} />{zh ? `距${location.labelZh} ${distance}` : `${distance} from ${location.labelEn}`}</span>}
        </div>
        <div className="venue-tags">
          {(venue.cuisineZh || venue.cuisineEn) && <span>{zh ? venue.cuisineZh : venue.cuisineEn}</span>}
          {signage.map(b => <span key={b.id}><BadgeCheck size={15} />{zh ? b.zh : b.en}</span>)}
          {venue.badges.map(b => <span key={b}><BadgeCheck size={15} />{b}</span>)}
        </div>
        <div className="venue-contact">
          <p><MapPin size={18} /><span>{venue.address || (zh ? '暂未收录详细地址' : 'Street address not listed')}{area && <small>{area}</small>}</span></p>
          {venue.openingHours && <p><Clock size={18} />{venue.openingHours}</p>}
          {venue.phones.length > 0 && <p><Phone size={18} />{venue.phones.join(' / ')}</p>}
        </div>
        {locationActions}
      </div>
    </section>
  )
}

type DietaryProps = Pick<Props, 'detail' | 'zh' | 'filters' | 'searchNeeds' | 'profile' | 'userId'>

function restrictionLabels({ profile, filters, searchNeeds, zh }: DietaryProps) {
  const saved = filtersFromProfile(profile)
  const active = filters ?? {
    ...saved,
    extras: searchNeeds.extras ?? saved.extras,
    pausedNeeds: searchNeeds.pausedNeeds ?? saved.pausedNeeds,
    religionTabooIds: searchNeeds.religionTabooIds ?? saved.religionTabooIds,
    veg: searchNeeds.overrideVeg ?? saved.veg,
    vegExtra: searchNeeds.overrideVegExtra ?? saved.vegExtra,
    allergens: searchNeeds.overrideAllergens?.map(allergenName) ?? saved.allergens,
  }
  const { applied } = filterChoices({ filters: active, cuisines: [], radiusKm: null }, profile, bundledReligionSpec, [], zh)
  const labels = applied.filter(c => c.section === 'diet' || c.section === 'allergies').map(c =>
    c.section === 'allergies' && c.chip && !zh ? 'Allergy · ' + c.text : c.chip ?? c.text)
  // Custom requirements remain active independently of the temporary checkboxes.
  const { customAllergy, allergyInterpretation, dietaryInterpretation } = profile.answers
  if (customAllergy && !allergyInterpretation) labels.push((zh ? '过敏原 · ' : 'Allergy · ') + customAllergy)
  for (const source of [allergyInterpretation, dietaryInterpretation]) {
    for (const row of source?.requirements ?? []) {
      if (row.type !== 'preference') labels.push(zh ? row.textZh : row.textEn)
    }
  }
  return [...new Set(labels)]
}

function DietarySummary(props: DietaryProps) {
  const { detail, zh, userId } = props
  const { venue, criteria, dishes } = detail
  const restricted = criteria.mode === 'restricted'
  const labels = restricted ? restrictionLabels(props) : []
  const checks = [...venue.conflicts, ...venue.pendingChecks, ...venue.matchedRules].map(check => {
    if (check.ruleId !== 'MENU_PENDING_ONLY') return check
    const count = venue.pendingDishCount
    return { ...check, messageEn: `Ask staff about ingredients or possible changes for ${count} ${count === 1 ? 'dish' : 'dishes'}.` }
  })
  // The catalog can return shared-equipment warnings only at dish level.
  const sharedWarnings = new Set(['CROSS_CONTACT_CHECK', 'CUSTOM_UNRESOLVED', 'ALLERGEN_UNKNOWN'])
  for (const dish of dishes) {
    for (const warning of dish.pendingChecks) {
      if (sharedWarnings.delete(warning.ruleId) && !checks.some(r => r.ruleId === warning.ruleId)) checks.push(warning)
    }
  }
  return <DietaryBanner zh={zh} userId={userId} restricted={restricted} labels={labels} checks={checks}
    status={venue.status} count={venue.matchedDishCount} />
}

export function DietaryBanner({ zh, userId, restricted, labels, checks, status, count, children }: {
  zh: boolean
  userId: string
  restricted: boolean
  labels: string[]
  checks: MatchReason[]
  status: MatchStatus
  count: number
  children?: ReactNode
}) {
  const title = {
    MATCHED: zh ? '有符合偏好的菜品' : 'Matching dishes available',
    NEEDS_CONFIRMATION: zh ? '部分信息需要核实' : 'Confirmation needed',
    EXCLUDED: zh ? '存在饮食要求冲突' : 'Dietary conflicts found',
  }[status]
  return (
    <section className="venue-diet" aria-live="polite">
      <SlidersHorizontal size={22} />
      <div>
        <h2>{restricted ? title : zh ? '未设置饮食偏好' : 'Browsing without dietary preferences'}</h2>
        {!restricted && <p>{zh ? '设置饮食偏好，查看哪些菜品符合您的需求。'
          : 'Set your dietary preferences to check which dishes match your needs.'}</p>}
        {labels.length > 0 && <div className="venue-tags">{labels.map(text => <span key={text}>{text}</span>)}</div>}
        {restricted && <ReasonList checks={checks} zh={zh} count={count} />}
        {children}
      </div>
      <Link to="/settings" state={{ fromRestaurant: true }} onClick={() => window.scrollTo(0, 0)}>
        {userId !== 'mine' ? (zh ? '查看演示用户偏好' : 'View demo preferences')
          : restricted ? (zh ? '修改饮食偏好' : 'Edit preferences') : (zh ? '设置饮食偏好' : 'Set preferences')}
        <ChevronRight size={17} />
      </Link>
    </section>
  )
}

const riskTopics: Record<string, [string, string]> = {
  likely_peanut_oil_kitchen: ['花生油', 'peanut oil'],
  shared_wok_with_pork: ['与猪肉共锅或共油', 'woks or fryers shared with pork dishes'],
  shared_fryer_shellfish_gluten: ['与贝类或小麦共用炸锅', 'fryers shared with shellfish or wheat'],
  likely_oyster_sauce_and_soy_sauce: ['蚝油和酱油', 'oyster and soy sauces'],
  likely_cooking_wine_in_marinades: ['腌料中的料酒', 'cooking wine in marinades'],
}

export function KitchenRisks({ risks = [], zh, certifications = [], children }: {
  risks?: VenueDetailResponse['venue']['kitchenRiskPriors']
  zh: boolean
  certifications?: Props['certifications']
  children?: ReactNode
}) {
  const topics = risks.map(r => riskTopics[r.id]?.[zh ? 0 : 1]).filter(Boolean)
  return (
    <details className="venue-risks">
      <summary>
        <Info size={20} />
        <strong>{zh ? '后厨与交叉接触风险' : 'Kitchen & cross-contact risks'}</strong>
        {topics.length > 0 && <span>{zh ? '建议核实：' : 'Ask about '}{topics.join(zh ? '、' : ' and ')}</span>}
        <ChevronDown size={19} />
      </summary>
      <div>
        {children}
        {certifications.map(row => <p key={row.key}><b>{row.label}</b> · {row.value}</p>)}
        {risks.length > 0 && <>
          <p>{zh ? '以下为同类餐厅常见的做法，本店情况尚未核实。'
            : 'These are common practices in similar kitchens. This restaurant’s preparation methods are unverified.'}</p>
          <ul>{risks.map(r => <li key={r.id}>{zh ? r.zh : r.en}</li>)}</ul>
        </>}
        <p>{zh ? '共用炒锅、炸锅、厨具或备餐区可能造成交叉接触。门头和品类仅供参考，严重过敏或有宗教饮食要求时，请向店员核实。'
          : 'Shared woks, fryers, utensils or prep areas can lead to cross-contact. For severe allergies or religious restrictions, confirm preparation and certification with staff. Signs and cuisine labels alone are only clues.'}</p>
      </div>
    </details>
  )
}

export function DesktopVenue(props: Props) {
  const { detail, zh, back, languageButton, locationActions, certifications, onSelect } = props
  return <>
    <div className="venue-tools">
      <button type="button" onClick={back}><ArrowLeft size={19} />{zh ? '返回列表' : 'Back to list'}</button>
      <SaveVenueButton venueId={detail.venue.venueId} zh={zh} />
      {languageButton}
    </div>
    <VenueOverview venue={detail.venue} cover={<VenueCover detail={detail} zh={zh} />} zh={zh} locationActions={locationActions} />
    <div className="venue-context">
      <DietarySummary {...props} />
      <KitchenRisks risks={detail.venue.kitchenRiskPriors} zh={zh} certifications={certifications} />
    </div>
    <CatalogVenueMenu detail={detail} zh={zh} onSelect={onSelect} />
  </>
}
