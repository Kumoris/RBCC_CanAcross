import { BadgeCheck, ChevronRight, CircleHelp, MapPin, Utensils } from 'lucide-react'
import type { RestaurantResult } from '../matching/types'
import { useOpenRestaurant } from '../restaurant/navigation'
import { VenuePhoto, restaurantName, venueMeta } from '../restaurant/presentation'
import { isRecipeMatch } from './recipePreview'
import { matchedExamples, menuCount, pendingReason } from './cardEvidence'

// A pending dish may have the only picture. Don't use it to illustrate a
// successful match. Leave the shared photo fallback alone in other feeds.
export function CardPhoto({ item, zh, matchedOnly }: { item: RestaurantResult; zh: boolean; matchedOnly?: boolean }) {
  const photo = matchedOnly ? { ...item, dishes: item.dishes.filter(d => d.status === 'MATCHED') } : item
  return <VenuePhoto item={photo} zh={zh} />
}

export function restaurantLabel(item: RestaurantResult, zh: boolean, browse: boolean, signatureOnly?: boolean) {
  if (!item.dishes.length) return zh ? '暂无菜单资料' : 'Menu unavailable'
  const { restaurant: r, matchedDishCount: count } = item
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const n = item.pendingDishCount
  return browse ? zh ? '查看餐厅' : 'View restaurant' : pending && n && !r.mock
    ? zh ? n + ' 道菜待核实' : n + (n === 1 ? ' dish to confirm' : ' dishes to confirm')
    : pending ? zh ? '部分信息需要核实' : 'Confirmation needed'
    : signatureOnly ? zh ? '招牌菜信息，需单独核实该菜品' : 'Signature dish listing · Check this dish separately'
    : zh ? count + ' 道菜符合条件' : count + (count === 1 ? ' matching dish' : ' matching dishes')
}

export function RestaurantCard({ item, zh, browse, userId, cuisines, signatureOnly, showEvidence }: {
  zh: boolean; browse: boolean; item: RestaurantResult; userId: string; cuisines: string[]; signatureOnly?: boolean
  showEvidence?: boolean
}) {
  const r = item.restaurant
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const link = useOpenRestaurant(r.id, userId, cuisines, pending)
  const meta = venueMeta(r, zh)
  const matched = showEvidence && !browse && item.status === 'MATCHED'
  const examples = matched && matchedExamples(item, zh)
  const certs = item.matchedRules.filter(rule => rule.ruleType === 'certification')
    .map(rule => rule.ruleId === 'HALAL_CERTIFICATION' ? zh ? '清真' : 'Halal' : zh ? '犹太洁食' : 'Kosher')
  return <a {...link} className="card restaurant" data-status={browse ? 'BROWSE' : item.status} data-venue={r.id}>
    <div className="photo">
      <CardPhoto item={item} zh={zh} matchedOnly={matched} />
      {!!certs.length && <span className="badge"><BadgeCheck size={16} />{certs.join(' · ')}</span>}
    </div>
    <div className="info">
      <h2>{restaurantName(r, zh)} {r.mock && <span className="demo">Mock</span>}</h2>
      {r.nameZh !== r.nameEn && <p className="translation">{restaurantName(r, !zh)}</p>}
      {!!meta.length && <p className="meta">{r.district && <MapPin size={16} />}{meta.join(' · ')}</p>}
      {examples && <p className="taste-sample">{zh ? '可选菜品' : 'Matching dishes'} · {examples}</p>}
    </div>
    <footer>{pending ? <CircleHelp size={17} /> : <Utensils size={17} />}
      <span>{showEvidence && !browse && isRecipeMatch(item) ? menuCount(item, zh)
        : restaurantLabel(item, zh, browse, signatureOnly)}
        {showEvidence && pending && item.pendingChecks.some(check => check.ruleId !== 'MENU_MISSING') &&
          <span className="taste-unverified">{pendingReason(item, zh)}</span>}
        {!browse && isRecipeMatch(item) && <span className="taste-unverified">
          {showEvidence ? (zh ? '未经门店核实' : 'Unverified by restaurant')
            : (zh ? '标准菜谱 · 未经门店核实' : 'Standard recipes · Unverified by restaurant')}
        </span>}
      </span>
      <ChevronRight size={17} />
    </footer>
  </a>
}
