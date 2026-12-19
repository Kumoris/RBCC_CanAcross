import { SaveButton } from '../saved/useSavedDishes'
import { useState } from 'react'
import { BadgeCheck, ChevronRight, CircleHelp, FileText, Info, ListChecks, MapPin, Sparkles, Store } from 'lucide-react'
import { ResultList, type Review } from '../ResultList'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { cuisineName } from '../matching/catalog'
import type { Dish, DishResult, Ingredient, MatchingResult, Restaurant } from '../matching/types'
import { dishKey, type DiscoverCandidate, type pendingDishes } from './adapter'
import type { Extra, Ordering } from './discoverFilters'
import type { TasteList } from '../restaurant/navigation'
import { findRestaurant, Photo, reasonText } from '../restaurant/presentation'
import { DishDetails } from './DishDetails'
import { comparisonName, DishTitle, dishTags, familiarComparison, formatDistance, tagLabel } from './dishPresentation'
import './discover-page.css'

type DishPick = DiscoverCandidate | ReturnType<typeof pendingDishes>[number]

// Ranking uses the weakest source. The badge describes the entire ingredient list.
function ingredientSource(dish: Dish, zh: boolean) {
  const sources = new Set(dish.ingredients?.map(ref => typeof ref === 'string' ? undefined : ref.source))
  if (!sources.size || sources.has(undefined)) return null

  const restaurant = sources.has('merchant_confirmed')
  const ai = sources.has('ai_inferred')
  const brand = sources.has('brand_disclosed')
  if (restaurant && sources.size === 1) {
    return { label: zh ? '餐厅已确认' : 'Restaurant Confirmed', Icon: BadgeCheck, tone: 'confirmed' }
  }
  if (restaurant && ai) {
    return { label: zh ? '部分已确认' : 'Partially Confirmed', Icon: ListChecks, tone: 'partial' }
  }
  if (ai && sources.size === 1) {
    return { label: zh ? 'AI 推测' : 'AI Estimated', Icon: Sparkles, tone: 'estimated' }
  }
  if (brand && !ai) {
    const label = restaurant ? (zh ? '餐厅与品牌披露' : 'Restaurant & Brand') : (zh ? '品牌披露' : 'Brand Disclosed')
    return { label, Icon: FileText, tone: 'disclosed' }
  }
  return null
}

function IngredientBadge({ dish, zh }: { dish: Dish; zh: boolean }) {
  const source = ingredientSource(dish, zh)
  if (!source) return null
  const { Icon, label, tone } = source
  return <span className={'badge ' + tone}>
    <Icon size={15} aria-hidden="true" />
    <span className="sr-only">{zh ? '配料信息来源：' : 'Ingredient source: '}</span>{label}
  </span>
}

export function DishCard({ item, zh, browse, familiar, distanceMeters, open, savedCheck }: {
  savedCheck?: React.ReactNode
  item: DishPick | (DishResult & { restaurant: Restaurant }); zh: boolean; browse: boolean; familiar: string[]; distanceMeters?: number; open: () => void
}) {
  const { dish, restaurant } = item
  const pending = item.status === 'NEEDS_CONFIRMATION'
  const warning = !savedCheck && !browse && 'pendingChecks' in item && item.pendingChecks[0]
  const comparison = !browse && !pending && familiarComparison(dish, familiar)
  const tags = dishTags(dish)
  const place = [restaurant.district, formatDistance(distanceMeters)].filter(Boolean).join(' · ')
  const name = zh ? restaurant.nameZh : restaurant.nameEn

  return <article className="card dish-card" data-status={browse ? 'BROWSE' : item.status} data-venue={restaurant.id} data-dish={dish.id}>
    <div className="photo">
      {dish.image ? <img src={dish.image} alt="" loading="lazy" /> : <Photo food />}
      <IngredientBadge dish={dish} zh={zh} />
      {savedCheck && <SaveButton dishId={dish.id} venueId={dish.restaurantId} name={dish.nameEn || dish.nameZh} />}
    </div>
    <div className="info">
      <DishTitle dish={dish} zh={zh} />
      <div className="dish-attributes">
        {tags.map(tag => <span className="dish-tag" key={tag}>{tagLabel(tag, zh)}</span>)}
        <button className="dish-open" aria-haspopup="dialog" onClick={event => {
          event.currentTarget.focus({ preventScroll: true })
          open()
        }}
          aria-label={(zh ? '查看详情 · ' : 'View details · ') + (zh ? dish.nameZh : dish.nameEn)}>
          {zh ? '查看详情' : 'View details'}<ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      {warning && <p className="dish-warning">
        <CircleHelp size={16} aria-hidden="true" />{reasonText(warning, zh)}
      </p>}
      {comparison && <p className="comparison">
        <Sparkles size={15} aria-hidden="true" />
        {zh ? '类似于' : 'Similar to '}{comparisonName(comparison)}
      </p>}
    </div>
    <div className="dish-restaurant">
      <Store size={16} aria-hidden="true" /><span className="truncate" title={name}>{name}</span>
      {place && <span className="dish-location"><MapPin size={15} aria-hidden="true" />{place}</span>}
    </div>
    {savedCheck}
  </article>
}

type Props = Review & {
  result: MatchingResult
  userId: string
  ingredients: ReadonlyMap<string, Ingredient>
  extras: Extra[]
  remember: (list: TasteList & { dishId: string }) => void
  mock: boolean
  zh: boolean
  mode: Ordering['mode']
  dietaryApplied: boolean
  cuisines: string[]
  matches: DiscoverCandidate[]
  pending: ReturnType<typeof pendingDishes>
}

export function DiscoverPage({ result, mock, zh, mode, dietaryApplied, cuisines, matches, pending, review, setReview,
  userId, ingredients, extras, remember }: Props) {
  const [selected, select] = useState<DishPick>()
  const venue = selected && findRestaurant(result, selected.restaurantId)
  const detail = venue?.dishes.find(row => row.dishId === selected?.dishId && row.status !== 'EXCLUDED')
  const distance = (item: DishPick) => mock && item.dish.mock ? previewDistanceMeters[item.restaurantId] : undefined
  const browse = result.criteria.mode === 'browse'
  const familiar = mode === 'familiar' ? result.criteria.preferences.familiar
    .map(label => label.split(' · ').at(-1)!.trim().toLowerCase()).filter(Boolean) : []
  const notice = dietaryApplied ? <span className="dish-notice">
    <Info size={15} aria-hidden="true" />
    {zh ? '已应用你的饮食要求。请向餐厅工作人员确认配料。'
      : 'Your dietary needs are applied. Please confirm ingredients with restaurant staff.'}
  </span> : undefined
  return <>
    <ResultList<DishPick> zh={zh} browse={browse} review={review} setReview={setReview}
      mock={mock} filters={cuisines.map(id => cuisineName(id, zh))} notice={notice}
      matches={matches} pending={pending} empty={zh ? '暂无符合筛选条件的菜品' : 'No dishes for these filters'}
      render={item => <DishCard key={dishKey(item)} item={item} zh={zh} browse={browse} familiar={familiar}
        distanceMeters={distance(item)} open={() => select(item)} />} />
    {selected && venue && detail && <DishDetails item={detail} restaurant={venue.restaurant}
      distanceMeters={distance(selected)} zh={zh} criteria={result.criteria} ingredients={ingredients}
      extras={extras} familiar={mode === 'familiar' ? familiar : undefined} close={() => select(undefined)}
      userId={userId} cuisines={cuisines} review={review} remember={remember} />}
  </>
}
