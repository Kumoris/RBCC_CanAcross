import { useState } from 'react'
import { Check, CircleAlert, CircleHelp, Info, Store, Utensils } from 'lucide-react'
import type { Decision, DishResult, MatchingResult, MatchReason, MatchStatus, Restaurant } from '../matching'
import { cuisineName } from '../matching/catalog'

export function findRestaurant(result: MatchingResult, id: string | undefined) {
  for (const group of [result.matchedRestaurants, result.pendingRestaurants, result.excludedRestaurants]) {
    const item = group.find(place => place.restaurantId === id)
    if (item) return item
  }
}

export function restaurantName(r: Restaurant, zh: boolean) {
  const en = r.mock ? r.nameEn.replace(/^\[mock\]\s*/i, '') : r.nameEn
  return zh ? r.nameZh || en : en || r.nameZh
}

const districts = new Map([['Tianhe', '天河区'], ['Yuexiu', '越秀区'], ['Liwan', '荔湾区'], ['Haizhu', '海珠区']])
export function districtName(r: Restaurant, zh: boolean) {
  return zh && r.district ? districts.get(r.district) ?? r.district : r.district
}

export function venueMeta(r: Restaurant, zh: boolean) {
  const tags = r.cuisineTags?.map(id => cuisineName(id, zh)).join(zh ? '、' : ', ')
  const cuisine = zh ? tags || r.cuisine : r.cuisine || tags
  return [cuisine, districtName(r, zh), r.priceLevel].filter(Boolean)
}

export function Photo({ src, food = false }: { src?: string; food?: boolean }) {
  const [failed, setFailed] = useState<string>()
  const Icon = food ? Utensils : Store
  return src && failed !== src
    ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
    : <span aria-hidden="true" className="rd-fallback"><Icon size={38} strokeWidth={1.4} /></span>
}

export type DisplayStatus = MatchStatus | 'BROWSE'
export const statusIcon = { MATCHED: Check, NEEDS_CONFIRMATION: CircleHelp, EXCLUDED: CircleAlert, BROWSE: Info }
export const statusName = (s: DisplayStatus, zh: boolean) => ({
  MATCHED: zh ? '符合条件' : 'Matches',
  NEEDS_CONFIRMATION: zh ? '待核实' : 'To confirm',
  EXCLUDED: zh ? '已排除' : 'Excluded',
  BROWSE: zh ? '仅供浏览' : 'Browsing only',
})[s]

export function reasons(decision: Decision, zh: boolean) {
  const unique = new Map<string, MatchReason>()
  for (const r of [...decision.conflicts, ...decision.pendingChecks, ...decision.matchedRules]) {
    const text = reasonText(r, zh)
    if (!unique.has(text)) unique.set(text, r)
  }
  return [...unique.values()]
}

export function reasonText(reason: MatchReason, zh: boolean, count?: number) {
  if (reason.ruleId === 'MENU_MATCH' && count !== undefined) return zh ? count + ' 道菜符合当前条件。' :
    count + (count === 1 ? ' dish matches' : ' dishes match') + ' your requirements.'
  if (['INGREDIENT_CYCLE', 'INGREDIENT_MISSING', 'INGREDIENT_UNCLASSIFIED'].includes(reason.ruleId)) {
    const name = reason.ingredientId?.replaceAll('_', ' ')
    return zh ? '需核实配料记录' + (name ? '（' + name + '）' : '') + '。' :
      'Confirm the recipe details' + (name ? ' for ' + name : '') + '.'
  }
  if (reason.ruleId === 'NO_INGREDIENT_RULES') return zh ? '未指定配料限制。' : 'No ingredient restrictions set.'
  if (reason.ruleId === 'INGREDIENTS_CHECKED') return zh ? '已核对配料及可能含有项，未发现冲突。' : 'No conflicts in listed or possible ingredients.'
  if (reason.ruleId === 'CROSS_CONTACT') return zh ? '已核对油锅、器具和备餐区的记录。' : 'Fryer, utensils and preparation records checked.'
  if (reason.ruleId === 'INGREDIENTS_INCOMPLETE') return zh ? '需向商家确认完整配料。' : 'Confirm the full ingredient list with staff.'
  return zh ? reason.messageZh : reason.messageEn
}

export function dishReason(item: DishResult) {
  return item.conflicts[0] ?? item.pendingChecks[0] ??
    item.matchedRules.find(r => r.ruleId === 'INGREDIENTS_CHECKED') ?? item.matchedRules[0]
}

export function ReasonList({ checks, zh, count }: { checks: MatchReason[]; zh: boolean; count?: number }) {
  if (!checks.length) return null
  return <ul className="rd-reasons">
    {checks.map((r, i) => {
      const Icon = statusIcon[r.status]
      return <li key={i} data-check={r.status}>
        <Icon size={16} aria-hidden="true" /><span>{reasonText(r, zh, count)}</span>
      </li>
    })}
  </ul>
}
