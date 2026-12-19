import { useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, ChevronRight, CircleHelp, Compass, Info, MapPin, Settings, Utensils } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { RestaurantResult } from '../matching/types'
import { useOpenRestaurant } from '../restaurant/navigation'
import { districtName, restaurantName } from '../restaurant/presentation'
import { diningLabel, listingFor, menuEvidenceFor, type DiningListing, type DiningScope } from './dining'
import { CardPhoto } from './RestaurantCard'
import { menuCount, pendingReason } from './cardEvidence'
import { alternativeNotice } from './matchEvidence'

export function ListingSources({ listing, zh }: { listing: Pick<DiningListing, 'sources' | 'photo'>; zh: boolean }) {
  const credit = listing.photo?.source
  const otherAddress = listing.photo?.photoAddress
  const sources = credit && !listing.sources.some(s => s.url === credit.url)
    ? [...listing.sources, credit] : listing.sources
  return <div className="taste-sources">
    {sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">
      {source.url === credit?.url && source !== credit && (zh ? '图片及资料 · ' : 'Photo & info · ')}
      {zh ? source.zh : source.en}<ArrowUpRight size={14} aria-hidden="true" />
    </a>)}
    {otherAddress && <p className="taste-photo-note">{zh
      ? '图片来源标注为' + otherAddress + '，请向门店核实具体位置。'
      : 'Photo listing shows ' + otherAddress + '. Confirm the exact location with staff.'}</p>}
  </div>
}

// These were temporary kitchens, not permanent listings for the hotels.
// Keep the notices outside the matching catalog and the navigation links.
const fairServices = [
  {
    name: { zh: '广州广交会威斯汀酒店', en: 'The Westin Pazhou' },
    dates: { zh: '2026 年 10 月 14 日晚餐至 11 月 5 日早餐', en: 'Dinner on 14 Oct to breakfast on 5 Nov 2026' },
    sources: [{ zh: '广州 Chabad 供餐公告', en: 'Chabad Guangzhou notice', url: 'https://chabadgz.com/canton-fair/' }],
  },
  {
    name: { zh: '广州香格里拉酒店', en: 'Shangri-La Guangzhou' },
    dates: { zh: '2025 年 10 月 16 日至 11 月 4 日', en: '16 Oct to 4 Nov 2025' },
    sources: [{ zh: 'JCC China 供餐公告', en: 'JCC China notice', url: 'https://www.jcc-cn.com/' }],
  },
]

function PastKosherServices({ zh }: { zh: boolean }) {
  const lang = zh ? 'zh' : 'en'
  return <details className="taste-fair">
    <summary>{zh ? '往届广交会洁食供餐（已结束）' : 'Past Canton Fair kosher meals (ended)'}
      <ChevronDown size={18} aria-hidden="true" />
    </summary>
    <p>{zh ? '以下供餐仅限当届展会。下届安排请查看主办方公告。'
      : 'These services were limited to the dates below. Check with the organizers for future fairs.'}</p>
    <div>{fairServices.map(service => <div key={service.name.en}>
      <h3>{service.name[lang]}</h3>
      <p>{service.dates[lang]}</p>
      <ListingSources listing={service} zh={zh} />
    </div>)}</div>
  </details>
}

type Props = {
  scope: DiningScope
  items: RestaurantResult[]
  zh: boolean
  userId: string
  cuisines: string[]
  clearCuisines?: () => void
  alternativeCount: number
  restoreAlternative: boolean
  hasAllergies: boolean
  renderAlternatives: () => ReactNode
}

function ListedRestaurant({ item, zh, userId, cuisines, showKind }: Pick<Props, 'zh' | 'userId' | 'cuisines'> &
  { item: RestaurantResult; showKind: boolean }) {
  const r = item.restaurant
  const listing = listingFor(r)!
  const link = useOpenRestaurant(r.id, userId, cuisines, false)
  const district = districtName(r, zh)
  const street = r.address?.replace(/^广州市/, '')
  const address = district && street?.startsWith(district) ? street.slice(district.length) : street
  const name = restaurantName(r, zh)
  const translation = restaurantName(r, !zh)
  const pending = item.status === 'NEEDS_CONFIRMATION'
  const past = item.dishes.some(d => menuEvidenceFor(d.dish)?.source.menuYear)
  const message = !item.dishes.length ? zh ? '菜单及配料请向门店确认' : 'Ask the restaurant about its menu and ingredients'
    : pending ? pendingReason(item, zh) : menuCount(item, zh)
  const Icon = pending ? CircleHelp : BookOpen
  return <article className="taste-listing">
    <a {...link} data-venue={r.id} data-status={item.status} className="card restaurant taste-listing-link">
      <div className="photo" style={{ objectPosition: listing.photo?.position }}>
        <CardPhoto item={item} zh={zh} matchedOnly={!pending} />
        <span className="taste-no-photo">{zh ? '暂无门店照片' : 'No photo available'}</span>
        {showKind && <span className="badge">{diningLabel(listing.kind, zh)}{zh ? '餐厅' : ' restaurant'}</span>}
        {listing.photo?.food && <span className="taste-example">{zh ? '门店菜品图' : 'Restaurant dish photo'}</span>}
      </div>
      <div className="info">
        <div className="venue-card-head">
          <div className="dish-names">
            <h2>{name}</h2>
            {translation !== name && <small lang={zh ? 'en' : 'zh-CN'}>{translation}</small>}
          </div>
          {district && <span className="dish-distance-badge"><MapPin size={13} aria-hidden="true" />{district}</span>}
        </div>
        {address && <p className="meta venue-meta-rich"><span lang="zh-CN">{address}</span>
          {listing.photo?.photoAddress && <span className="taste-address-note">
            {zh ? '门牌待核实' : 'Check street number'}
          </span>}
        </p>}
      </div>
      <footer>
        <Icon size={17} aria-hidden="true" />
        <span>{message}
          {past && <span className="taste-unverified">{zh ? '含往期菜品，请确认今日供应。'
            : 'Includes past items. Ask what’s available today.'}</span>}
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </footer>
    </a>
    <details className="taste-credits" name="taste-credits" onKeyDown={event => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false
        event.currentTarget.querySelector('summary')?.focus()
      }
    }}>
      <summary aria-label={zh ? name + '的资料来源' : 'Sources for ' + name} title={zh ? '资料来源' : 'Sources'}>
        <Info size={19} aria-hidden="true" />
      </summary>
      <ListingSources listing={listing} zh={zh} />
    </details>
  </article>
}

export function DiningDirectory({ items, scope, zh, clearCuisines, cuisines, userId,
  alternativeCount, restoreAlternative, hasAllergies, renderAlternatives }: Props) {
  const [open, setOpen] = useState(restoreAlternative)
  const toggle = useRef<HTMLButtonElement>(null)
  const kinds = scope.required.length ? scope.required : scope.preferred
  const label = kinds.map(id => diningLabel(id, zh)).join(scope.required.length > 1 ? ' + ' : ' / ')
  const count = alternativeCount.toLocaleString(zh ? 'zh-CN' : 'en-US')
  const clear = !!cuisines.length && clearCuisines &&
    <button className="taste-clear-cuisines" onClick={clearCuisines}>{zh ? '清除菜系筛选' : 'Clear cuisine filters'}</button>
  const allergy = hasAllergies && (zh ? '请核实过敏原及厨房交叉接触风险。' : ' Check allergens and kitchen cross-contact with staff.')
  return <section className="taste-directory" aria-labelledby="taste-directory-heading">
    <div className="taste-directory-header">
      <h2 id="taste-directory-heading" aria-live="polite">{label}{zh ? '餐厅' : ' restaurants'} · {items.length}</h2>
      <Link to="/settings"><Settings size={16} aria-hidden="true" />{zh ? '修改偏好' : 'Preferences'}</Link>
    </div>
    {items.length ? <>
      <p className="taste-listing-explainer">{zh ? '依据公开资料收录，未核实认证。请向门店确认配料和做法。'
        : 'Listed by restaurant type. Certification is unverified. Check ingredients and preparation with staff.'}{allergy}</p>
      {clear}
      {items.length > 4 && alternativeCount > 0 && <button type="button" className="taste-jump" onClick={() => {
        setOpen(true)
        // Wait for the list to expand so the browser can scroll past the last listing.
        requestAnimationFrame(() => {
          toggle.current?.focus({ preventScroll: true })
          toggle.current?.scrollIntoView({ block: 'start' })
        })
      }}>
        {zh ? '另有 ' + count + ' 家门店的菜品通过初筛'
          : 'See ' + count + ' other ' + (alternativeCount === 1 ? 'place' : 'places') + ' with matching dishes'}
        <ArrowDown size={15} aria-hidden="true" />
      </button>}
      <div className="cards grid sm:grid-cols-2 lg:grid-cols-3 taste-listed-grid">
        {items.map(item => <ListedRestaurant key={item.restaurantId} item={item} zh={zh}
          cuisines={cuisines} userId={userId} showKind={kinds.length > 1} />)}
      </div>
    </> : <p className="taste-extended" role="status">{zh
      ? '当前条件下，未找到有公开资料支持的' + label + '餐厅。'
      : 'No documented ' + label + ' restaurants match these filters.'}
      {clear}
    </p>}
    {alternativeCount > 0 && <section className="taste-alternatives" aria-labelledby="taste-alt-heading">
      <h2 id="taste-alt-heading">
        <button type="button" ref={toggle} aria-expanded={open} aria-controls="taste-alt-list"
          aria-describedby="taste-alt-note" onClick={() => setOpen(value => !value)}>
          <Utensils size={19} aria-hidden="true" />
          <span>{zh ? '其他有符合条件菜品的餐厅' : 'Other restaurants with matching dishes'}</span>
          <span className="taste-alt-count">{zh ? count + ' 家' : count}</span>
          <ChevronDown size={20} aria-hidden="true" />
        </button>
      </h2>
      <p id="taste-alt-note">{alternativeNotice(scope, zh)}{allergy}</p>
      <div id="taste-alt-list" hidden={!open}>{open && renderAlternatives()}</div>
    </section>}
    {!!items.length && kinds.length === 1 && kinds[0] === 'kosher' && <PastKosherServices zh={zh} />}
    <Link className="taste-discover-link" to="/discover#nearby" state={{ tasteUser: userId }}>
      <Compass size={18} aria-hidden="true" />
      {zh ? '在「探索广州」查看其他餐厅' : 'More restaurants in Discover Guangzhou'}
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  </section>
}
