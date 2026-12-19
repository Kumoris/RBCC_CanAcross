import { SaveVenueButton } from '../saved/useSavedDishes'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, ChevronRight, CircleHelp, Clock, Info, Languages, MapPin, Phone, ShieldCheck, ShieldX, Store } from 'lucide-react'
import { isRecipeMatch, forStaff } from '../taste-of-home/recipePreview'
import { RecipeMatchNotice } from '../taste-of-home/RecipeMatchNotice'
import type { Ingredient, RestaurantResult } from '../matching'
import type { TasteMatches } from '../taste-of-home/dining'
import { diningTier } from '../taste-of-home/restaurantResults'
import { communicationData, type CommunicationSlot } from './communication'
import { findRestaurant, VenuePhoto, ReasonList, reasons, restaurantName, venueMeta } from './presentation'
import { RestaurantFacts } from './RestaurantFacts'
import { RestaurantLocation } from './RestaurantLocation'
import { RestaurantMenu } from './RestaurantMenu'
import './restaurant.css'
import { useDesktopVenue } from '../taste-of-home/DesktopVenue'
import { DesktopRestaurant } from './DesktopRestaurant'
import type { Profile } from '../profile/guide'

type Props = {
  profile?: Profile
  result: TasteMatches
  ingredients?: Ingredient[]
  userId: string
  day: string
  zh: boolean
  back: () => void
  switchLanguage: () => void
  communicationSlot?: CommunicationSlot
}

function MatchSummary({ venue, result, zh, userId }: Pick<Props, 'result' | 'zh' | 'userId'> & { venue: RestaurantResult }) {
  const { mode } = result.criteria
  const status = mode === 'browse' ? 'BROWSE' : venue.status
  const recipe = isRecipeMatch(venue)
  const Icon = { MATCHED: recipe ? BookOpen : ShieldCheck, NEEDS_CONFIRMATION: CircleHelp, EXCLUDED: ShieldX, BROWSE: Info }[status]
  const title = {
    MATCHED: recipe ? zh ? '有符合条件的菜品' : 'Matching dishes available' : zh ? '符合当前饮食要求' : 'Matches your preferences',
    NEEDS_CONFIRMATION: zh ? '部分信息需要核实' : 'Confirmation needed',
    EXCLUDED: zh ? '存在饮食要求冲突' : 'Dietary conflicts found',
    BROWSE: zh ? '当前仅供浏览，尚未核对您的饮食要求。' : 'Browsing only. Your dietary requirements haven’t been checked.',
  }[status]
  return <section className="rd-summary" data-match={status} aria-live="polite">
    <h2><Icon size={22} />{title}</h2>
    {mode === 'unrestricted' && <p>{zh ? '您未设置特殊饮食限制。' : 'No dietary restrictions selected.'}</p>}
    {mode !== 'browse' && <ReasonList checks={reasons(venue, zh)} zh={zh} count={venue.matchedDishCount} />}
    <RecipeMatchNotice item={venue} zh={zh} alternative={diningTier(venue, result) === 'alternative' ? result.dining : undefined} />
    <Link to="/settings" state={{ fromRestaurant: true }} onClick={() => window.scrollTo(0, 0)}>
      {userId === 'mine' ? zh ? '修改饮食偏好' : 'Edit dietary preferences'
        : zh ? '查看演示用户偏好' : 'View demo preferences'}<ChevronRight size={16} />
    </Link>
  </section>
}

export function RestaurantDetails({ profile, result, userId, day, zh, back, switchLanguage, communicationSlot, ingredients }: Props) {
  const desktop = useDesktopVenue()
  const dictionary = useMemo(() => ingredients && new Map(ingredients.map(row => [row.id, row])), [ingredients])
  const { restaurantId } = useParams()
  const venue = findRestaurant(result, restaurantId)
  const r = venue?.restaurant
  const title = r ? restaurantName(r, zh) : zh ? '找不到这家餐厅' : 'Restaurant not found'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const previous = document.title
    document.title = title + ' · Beyond the Menu'
    return () => { document.title = previous }
  }, [title])
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [restaurantId])

  const { state } = useLocation()
  const backText = state?.fromSaved ? zh ? '返回我的收藏' : 'Back to My saves' : state?.fromSearch ? zh ? '返回搜索' : 'Back to search' : state?.fromDiscover
    ? zh ? '返回探索广州' : 'Back to Discover Guangzhou'
    : zh ? '返回家乡味道' : 'Back to Taste of Home'
  const language = <button className="rd-language" onClick={switchLanguage}
    aria-label={zh ? 'Switch to English' : '切换到中文'}><Languages size={18} />{zh ? 'EN' : '中文'}</button>
  if (!r || !venue) return <section className="rd-missing">
    {language}<Store size={38} />
    <h1 tabIndex={-1} ref={heading}>{title}</h1>
    <p>{zh ? '链接可能有误，或这家门店已不在餐厅列表中。' : 'Check the link or browse the restaurants currently listed.'}</p>
    <button onClick={back}><ArrowLeft size={18} />{backText}</button>
  </section>

  const subtitle = restaurantName(r, !zh)
  const meta = venueMeta(r, zh)
  // Language changes must keep the reader on the selected group and dish.
  const menuKey = JSON.stringify([r.id, userId, result.criteria.mode, venue.dishes.map(item => [item.dishId, item.status])])
  const content = desktop ? (
    <DesktopRestaurant key={menuKey} venue={venue} criteria={result.criteria} dictionary={dictionary}
      alternative={diningTier(venue, result) === 'alternative' ? result.dining : undefined}
      profile={profile} userId={userId} day={day} zh={zh} back={back} backText={backText}
      language={language} communicationSlot={communicationSlot} />
  ) : <>
    <div className="rd-hero">
      <VenuePhoto item={venue} zh={zh} />
      <button className="rd-back" onClick={back} aria-label={backText}><ArrowLeft size={22} /></button>
      {language}
    </div>
    <div className="rd-rail">
      <div className="rd-intro">
        <SaveVenueButton venueId={r.id} zh={zh} />
        <div className="rd-title">
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
          {r.mock && <span className="demo">Mock</span>}
        </div>
        {subtitle && subtitle !== title && <p className="rd-translation" lang={zh ? 'en' : 'zh-CN'}>{subtitle}</p>}
        {!!meta.length && <p className="rd-meta">{r.district && <MapPin size={16} />}{meta.join('  ·  ')}</p>}
        {r.address && <p className="rd-meta">{r.address}</p>}
        {r.openingHours && <p className="rd-meta"><Clock size={16} />{r.openingHours}</p>}
        {r.phone && <p className="rd-meta"><Phone size={16} />{r.phone}</p>}
        <MatchSummary venue={venue} result={result} zh={zh} userId={userId} />
      </div>
      <RestaurantFacts restaurant={r} zh={zh} day={day} />
      <RestaurantLocation restaurant={r} zh={zh} />
    </div>
    <RestaurantMenu key={menuKey} venue={venue} criteria={result.criteria} zh={zh} communicationSlot={communicationSlot} dictionary={dictionary} />
  </>
  return <article className={desktop ? 'venue-desktop' : 'rd-page'}>
    {content}
    <div className="rd-actions">
      {communicationSlot?.(communicationData(forStaff(venue), result.criteria))}
      <button onClick={back}><ArrowLeft size={17} />{backText}</button>
    </div>
  </article>
}
