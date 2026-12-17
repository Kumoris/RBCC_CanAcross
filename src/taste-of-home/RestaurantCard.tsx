import { BadgeCheck, ChevronRight, CircleHelp, MapPin, Utensils } from 'lucide-react'
import type { RestaurantResult } from '../matching/types'
import { useOpenRestaurant } from '../restaurant/navigation'
import { Photo, restaurantName, venueMeta } from '../restaurant/presentation'

export function RestaurantCard({ item, zh, browse, userId, cuisines, signatureOnly }: {
  zh: boolean; browse: boolean; item: RestaurantResult; userId: string; cuisines: string[]; signatureOnly?: boolean
}) {
  const { restaurant: r, matchedDishCount: count } = item
  const pending = !browse && item.status === 'NEEDS_CONFIRMATION'
  const link = useOpenRestaurant(r.id, userId, cuisines, pending)
  const meta = venueMeta(r, zh)
  const label = browse ? zh ? '查看餐厅' : 'View restaurant' : pending ? zh ? '部分信息需要核实' : 'Confirmation needed'
    : signatureOnly ? zh ? '招牌菜信息，需单独核实该菜品' : 'Signature dish listing · Check this dish separately'
    : zh ? count + ' 道菜符合条件' : count + (count === 1 ? ' matching dish' : ' matching dishes')
  const certs = item.matchedRules.filter(rule => rule.ruleType === 'certification')
    .map(rule => rule.ruleId === 'HALAL_CERTIFICATION' ? zh ? '清真' : 'Halal' : zh ? '犹太洁食' : 'Kosher')
  return <a {...link} className="card restaurant" data-status={browse ? 'BROWSE' : item.status} data-venue={r.id}>
    <div className="photo">
      <Photo src={r.image} />
      {!!certs.length && <span className="badge"><BadgeCheck size={16} />{certs.join(' · ')}</span>}
    </div>
    <div className="info">
      <h2>{restaurantName(r, zh)} {r.mock && <span className="demo">Mock</span>}</h2>
      <p className="translation">{restaurantName(r, !zh)}</p>
      {!!meta.length && <p className="meta">{r.district && <MapPin size={16} />}{meta.join(' · ')}</p>}
    </div>
    <footer>{pending ? <CircleHelp size={17} /> : <Utensils size={17} />}
      {item.dishes.length ? label : zh ? '暂无菜单资料' : 'Menu unavailable'}<ChevronRight size={17} />
    </footer>
  </a>
}
