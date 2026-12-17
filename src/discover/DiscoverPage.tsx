import { BadgeCheck, ChevronDown, CircleHelp, FileText, Info, ListChecks, MapPin, Sparkles, Store } from 'lucide-react'
import { ResultList, type Review } from '../ResultList'
import { previewDistanceMeters } from '../data/mock/discoverDistances'
import { previewPrice } from '../data/mock/discoverPrices'
import { cuisineName } from '../matching/catalog'
import type { Dish, MatchingResult } from '../matching/types'
import { dishKey, type DiscoverCandidate, type pendingDishes } from './adapter'
import { dimensions, type Ordering } from './discoverFilters'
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

const tagLabels: Record<string, string> = {
  Sweet: '甜味', Ginger: '姜', Garlic: '蒜', Chilli: '辣椒', Sesame: '芝麻', 'Soy sauce': '酱油',
  Steamed: '蒸', 'Pan-fried': '煎', Fried: '炸', Braised: '焖', 'Stir-fried': '炒',
}

function dishTags(dish: Dish) {
  const tags: string[] = []
  for (const { label, options } of dimensions) {
    if (label !== 'Flavour' && label !== 'Cooking Method') continue
    const method = label === 'Cooking Method' && dish.cookingMethods?.[0]
    const tag = method === 'stir_fry' ? 'Stir-fried' : method === 'steam' ? 'Steamed'
      : Object.entries(options).find(([, matches]) => matches(dish))?.[0]
    if (tag) tags.push(tag)
  }
  return tags
}

function formatDistance(meters?: number) {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return
  return meters < 1000 ? Math.round(meters) + ' m' : (meters / 1000).toFixed(1) + ' km'
}

function DishPrice({ dish, zh }: { dish: Dish; zh: boolean }) {
  const { price, servingUnit } = previewPrice(dish, zh) ?? dish
  if (price == null) return null
  const amount = typeof price === 'string' ? price.trim().replace(/^[¥￥]\s*/, '') : price
  if (typeof amount === 'string' && !/^\d+(\.\d{1,2})?$/.test(amount)) return null
  const yuan = Number(amount)
  if (!Number.isFinite(yuan) || yuan < 0) return null
  const unit = servingUnit?.trim()
  const showUnit = unit && !/^1\s*(?:bowl|plate|碗|盘|份)$/i.test(unit)

  return <div className="dish-price">
    <span>¥{Number.isInteger(yuan) ? yuan : yuan.toFixed(2)}</span>
    {showUnit && <small>{unit}</small>}
  </div>
}

function DishCard({ item, zh, browse, familiar, distanceMeters }: {
  item: DishPick; zh: boolean; browse: boolean; familiar: string[]; distanceMeters?: number
}) {
  const { dish, restaurant } = item
  const pending = item.status === 'NEEDS_CONFIRMATION'
  const checks = 'pendingChecks' in item ? [...item.pendingChecks, ...item.matchedRules] : item.matchedRules
  const comparison = !browse && !pending && dish.familiarComparisons?.find(c =>
    familiar.some(f => c.text.toLowerCase().includes(f)))?.text
  const tags = dishTags(dish)
  const place = [restaurant.district, formatDistance(distanceMeters)].filter(Boolean).join(' · ')
  const name = zh ? restaurant.nameZh : restaurant.nameEn
  const showChecks = !browse && checks.length > 0

  return <article className="card dish-card" data-status={browse ? 'BROWSE' : item.status} data-venue={restaurant.id} data-dish={dish.id}>
    <div className="photo">
      {dish.image && <img src={dish.image} alt="" loading="lazy" />}
      <IngredientBadge dish={dish} zh={zh} />
    </div>
    <div className="info">
      <div className="dish-title">
        <div className="dish-names">
          <h2 lang="en">{dish.nameEn}</h2>
          <p lang="zh-CN" className="translation">{dish.nameZh}</p>
        </div>
        <DishPrice dish={dish} zh={zh} />
      </div>
      {(tags.length > 0 || showChecks) && <div className="dish-attributes">
        {tags.map(tag => <span className="dish-tag" key={tag}>{zh ? tagLabels[tag] ?? tag : tag}</span>)}
        {showChecks && <details>
          <summary>
            {pending && <CircleHelp size={16} aria-hidden="true" />}
            {pending ? zh ? checks[0].messageZh : checks[0].messageEn : zh ? '查看依据' : 'View checks'}
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <ul className="checks">
            {checks.map((r, i) => <li key={i}>{zh ? r.messageZh : r.messageEn}</li>)}
          </ul>
        </details>}
      </div>}
      {comparison && <p className="comparison">
        <Sparkles size={15} aria-hidden="true" />
        {zh ? '类似于' : 'Similar to '}{comparison.split(' — ')[0].replace(/^.*?\blike /i, '')}
      </p>}
    </div>
    <div className="dish-restaurant">
      <Store size={16} aria-hidden="true" /><span className="truncate" title={name}>{name}</span>
      {place && <span className="dish-location"><MapPin size={15} aria-hidden="true" />{place}</span>}
    </div>
  </article>
}

type Props = Review & {
  result: MatchingResult
  mock: boolean
  zh: boolean
  mode: Ordering['mode']
  dietaryApplied: boolean
  cuisines: string[]
  matches: DiscoverCandidate[]
  pending: ReturnType<typeof pendingDishes>
}

export function DiscoverPage({ result, mock, zh, mode, dietaryApplied, cuisines, matches, pending, review, setReview }: Props) {
  const browse = result.criteria.mode === 'browse'
  const familiar = mode === 'familiar' ? result.criteria.preferences.familiar
    .map(label => label.split(' · ').at(-1)!.trim().toLowerCase()).filter(Boolean) : []
  const notice = dietaryApplied ? <span className="dish-notice">
    <Info size={15} aria-hidden="true" />
    {zh ? '已应用你的饮食要求。请向餐厅工作人员确认配料。'
      : 'Your dietary needs are applied. Please confirm ingredients with restaurant staff.'}
  </span> : undefined
  return <ResultList<DishPick> zh={zh} browse={browse} review={review} setReview={setReview}
    mock={mock} filters={cuisines.map(id => cuisineName(id, zh))} notice={notice}
    matches={matches} pending={pending} empty={zh ? '暂无符合筛选条件的菜品' : 'No dishes for these filters'}
    render={item => <DishCard key={dishKey(item)} item={item} zh={zh} browse={browse} familiar={familiar}
      distanceMeters={mock && item.dish.mock ? previewDistanceMeters[item.restaurantId] : undefined} />} />
}
