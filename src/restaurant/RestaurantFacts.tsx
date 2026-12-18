import { BadgeCheck, ChevronDown } from 'lucide-react'
import type { Certification, CertificationId, CrossContact, Restaurant } from '../matching'
import { certificationApplies } from '../matching/venueRules'
import { restaurantName } from './presentation'

export function certificationText(cert: Certification | undefined, id: string, day: string, zh: boolean) {
  if (!cert) return zh ? '未知' : 'Unknown'
  if (!certificationApplies(cert, id, day)) {
    if (cert.restaurantId !== undefined && cert.restaurantId !== id) return zh ? '适用门店待核实' : 'Branch not confirmed'
    return zh ? '已过期或有效期待核实' : 'Expired or dates unconfirmed'
  }
  if (cert.status === 'verified') return zh ? '已核实' : 'Verified'
  if (cert.status === 'not_certified') return zh ? '已确认未获认证' : 'Not certified'
  return zh ? '未知' : 'Unknown'
}

export function sourceText(source: string, zh: boolean) {
  switch (source) {
    case 'gz_venue': return zh ? '广州餐厅资料库' : 'Guangzhou restaurant catalog'
    case 'gz_standard_recipe': return zh ? '广州标准菜谱，未经门店核实' : 'Standard recipe, unverified by this branch'
    case 'gz_signage': return zh ? '招牌或分类线索，认证待核实' : 'Signage or category only, certification unverified'
    case 'menu_contains_pork': return zh ? '目录记录菜单含有猪肉' : 'Catalog lists pork on the menu'
    case 'halalCertified': return zh ? '门店清真认证记录' : 'Venue halal certification record'
    case 'merchant_confirmed': return zh ? '餐厅确认' : 'Restaurant confirmation'
    case 'brand_disclosed': return zh ? '品牌披露' : 'Brand disclosure'
    case 'ai_inferred': return zh ? '推测配料，需核实' : 'Inferred ingredient, unconfirmed'
    default: return source
  }
}

function CertificationRow({ restaurant: r, day, zh, id }: Props & { id: CertificationId }) {
  const cert = r.certifications?.[id]
  const label = id === 'halal' ? zh ? '清真认证' : 'Halal certification' : zh ? '犹太洁食认证' : 'Kosher certification'
  const line = <span className="rd-fact"><span>{label}</span>
    <strong>{certificationText(cert, r.id, day, zh)}</strong></span>
  if (!cert || !(cert.source || cert.restaurantId || cert.validFrom || cert.validUntil)) return line
  return <details className="rd-certificate">
    <summary>{line}<ChevronDown size={15} /></summary>
    <div>
      {cert.source && <p>{zh ? '来源' : 'Source'} · {sourceText(cert.source, zh)}</p>}
      {cert.restaurantId && <p>{zh ? '适用门店' : 'Branch'} · {cert.restaurantId === r.id
        ? restaurantName(r, zh) : zh ? '与本店不符' : 'Different branch'}</p>}
      {(cert.validFrom || cert.validUntil) && <p>{zh ? '有效期' : 'Validity'} · {cert.validFrom || '?'} – {cert.validUntil || '?'}</p>}
    </div>
  </details>
}

export function ContactFacts({ contact, zh }: { contact?: CrossContact; zh: boolean }) {
  const areas = { fryer: zh ? '油锅' : 'Fryer', utensils: zh ? '器具' : 'Utensils', preparation: zh ? '备餐区' : 'Prep area' }
  const channels = Object.keys(areas) as (keyof CrossContact)[]
  const values = { clear: zh ? '已核实防护措施' : 'Controls checked', risk: zh ? '有交叉接触风险' : 'Risk reported',
    unknown: zh ? '未知' : 'Unknown' }
  return <>
    {(['risk', 'unknown', 'clear'] as const).map(value => {
      const names = channels.filter(key => (contact?.[key] ?? 'unknown') === value).map(key => areas[key])
      return names.length ? <div className="rd-fact" key={value}><span>{names.join(zh ? '、' : ', ')}</span>
        <strong>{values[value]}</strong></div> : null
    })}
  </>
}

type Props = { restaurant: Restaurant; zh: boolean; day: string }
export function RestaurantFacts(props: Props) {
  const { zh } = props
  return <details className="rd-facts">
    <summary><BadgeCheck size={20} />{zh ? '饮食认证与厨房信息' : 'Certifications & kitchen'}<ChevronDown size={18} /></summary>
    <RestaurantFactRows {...props} />
  </details>
}

export function RestaurantFactRows(props: Props) {
  const { restaurant: r, zh } = props
  const venue = { vegan: zh ? '整店纯素' : 'Vegan only', vegetarian: zh ? '整店素食' : 'Vegetarian only',
    regular: zh ? '普通餐厅' : 'Regular restaurant', unknown: zh ? '未知' : 'Unknown' }
  const check = { verified: zh ? '已核实' : 'Verified', not_met: zh ? '未满足' : 'Not met', unknown: zh ? '未知' : 'Unknown' }
  return <div className="rd-facts-body">
    <CertificationRow {...props} id="halal" />
    <CertificationRow {...props} id="kosher" />
    <div className="rd-fact"><span>{zh ? '整店类型' : 'Venue type'}</span><strong>{venue[r.venueDietType ?? 'unknown']}</strong></div>
    {Object.entries(r.kitchenPractices?.checks ?? {}).map(([id, value]) => <div className="rd-fact" key={id}>
      <span>{id === 'meat_dairy_separation' ? zh ? '肉奶分离' : 'Meat and dairy separation' : id.replaceAll('_', ' ')}</span>
      <strong>{check[value]}</strong>
    </div>)}
    <h3>{zh ? '整店交叉接触记录' : 'Venue cross-contact records'}</h3>
    <ContactFacts contact={r.kitchenPractices?.crossContact} zh={zh} />
    {r.evidence && <p className="rd-source">{zh ? '门店资料' : 'Venue source'} · {sourceText(r.evidence, zh)}</p>}
  </div>
}
