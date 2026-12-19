import { useRef, useState } from 'react'
import { ChevronRight, CircleHelp, MapPin, Store, Utensils, X } from 'lucide-react'
import type { RestaurantResult } from '../matching/types'
import { useOpenRestaurant } from '../restaurant/navigation'
import { districtName, restaurantCuisine, restaurantName } from '../restaurant/presentation'
import { CardPhoto, restaurantLabel } from './RestaurantCard'
import { isRecipeMatch } from './recipePreview'
import { matchedExamples, menuCount, pendingReason } from './cardEvidence'
import type { BranchGroup } from './restaurantResults'

type CardProps = { zh: boolean; browse: boolean; userId: string; cuisines: string[] }

function priceLabel({ restaurant: r }: RestaurantResult, zh: boolean) {
  return r.priceRmb && r.priceRmb > 0 ? '¥' + Math.round(r.priceRmb) + (zh ? '/人' : '/person') : ''
}

function BranchLink({ item, zh, browse, userId, cuisines }: CardProps & { item: RestaurantResult }) {
  const r = item.restaurant
  const link = useOpenRestaurant(r.id, userId, cuisines, !browse && item.status === 'NEEDS_CONFIRMATION')
  const examples = !browse && matchedExamples(item, zh)
  return <a {...link} className="taste-branch-link">
    <span>
      <strong>{restaurantName(r, zh)}</strong>
      <span>{[districtName(r, zh), r.address || r.businessArea].filter(Boolean).join(' · ')}</span>
      <b>{[priceLabel(item, zh), !browse && isRecipeMatch(item)
        ? menuCount(item, zh) : restaurantLabel(item, zh, browse)].filter(Boolean).join(' · ')}</b>
      {examples && <span>{examples}</span>}
      {!browse && item.status === 'NEEDS_CONFIRMATION' && <span>{pendingReason(item, zh)}</span>}
    </span>
    <ChevronRight size={18} aria-hidden="true" />
  </a>
}

function matchRange(branches: RestaurantResult[], zh: boolean) {
  const counts = branches.map(b => b.matchedDishCount)
  const min = Math.min(...counts)
  const max = Math.max(...counts)
  const count = min === max ? String(max) : min + '–' + max
  if (branches.every(isRecipeMatch)) return zh ? '每店 ' + count + ' 道菜通过菜谱初筛'
    : count + (max === 1 ? ' recipe match per branch' : ' recipe matches per branch')
  return zh ? '每店 ' + count + ' 道菜符合条件' : count + (max === 1 ? ' match per branch' : ' matches per branch')
}

export function BranchGroupCard({ group, restoreId, ...props }: CardProps & { group: BranchGroup; restoreId?: string }) {
  const { zh, browse } = props
  const { branches, nameZh, nameEn } = group
  const first = branches[0]
  const title = zh ? nameZh : nameEn
  const count = branches.length + (zh ? ' 家分店' : ' branches')
  const pending = !browse && first.status === 'NEEDS_CONFIRMATION'
  const examples = !browse && matchedExamples(first, zh)
  const unverified = !browse && branches.some(isRecipeMatch)
  const note = zh ? '参考菜谱 · 未经门店核实' : 'Reference recipes · Unverified by restaurant'
  const districts = [...new Set(branches.map(b => districtName(b.restaurant, zh)).filter(Boolean))]
  const area = districts.length > 1 ? districts.length + (zh ? ' 个区' : ' districts') : districts[0]
  const cuisine = restaurantCuisine(first.restaurant, zh)
  const price = priceLabel(first, zh)
  const meta = [branches.every(b => restaurantCuisine(b.restaurant, zh) === cuisine) && cuisine,
    area, branches.every(b => priceLabel(b, zh) === price) && price].filter(Boolean)
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [district, setDistrict] = useState('')
  const selected = district ? branches.filter(b => districtName(b.restaurant, zh) === district) : branches
  const anchor = branches.find(b => b.restaurantId === restoreId) ?? first
  return <>
    <article className="card restaurant taste-chain" data-status={browse ? 'BROWSE' : first.status}>
      <div className="photo"><CardPhoto item={first} zh={zh} matchedOnly={!browse && !pending} /></div>
      <div className="info">
        <h2>{title}</h2>
        {nameZh !== nameEn && <p className="translation">{zh ? nameEn : nameZh}</p>}
        {!!meta.length && <p className="meta"><MapPin size={16} aria-hidden="true" />{meta.join(' · ')}</p>}
        {examples && <p className="taste-sample">{zh ? '分店菜品示例' : 'Sample from one branch'} · {examples}</p>}
      </div>
      <footer>
        {pending ? <CircleHelp size={17} /> : <Utensils size={17} />}
        <span>{browse ? zh ? '选择分店' : 'Choose a branch' : pending ? zh ? '分店信息待核实' : 'Confirmation needed'
          : matchRange(branches, zh)}
          {unverified && <span className="taste-unverified">{note}</span>}
        </span>
        <ChevronRight size={17} />
      </footer>
      <button type="button" className="taste-branch-open" data-venue={anchor.restaurantId} aria-haspopup="dialog"
        aria-label={zh ? '查看' + title + '的 ' + count : 'View ' + count + ' of ' + title}
        onClick={() => { setOpen(true); dialog.current?.showModal() }}>
        <span><Store size={15} aria-hidden="true" />{count}</span>
      </button>
    </article>
    <dialog ref={dialog} className="profile-modal taste-picker" aria-label={title}
      onClose={() => { setOpen(false); setDistrict('') }}
      onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
      <form method="dialog">
        <div className="edit-top">
          <h2>{title}</h2>
          <button aria-label={zh ? '关闭' : 'Close'}><X size={20} /></button>
        </div>
        {open && <>
          <div className="taste-branch-tools">
            <strong>{zh ? '选择分店' : 'Choose a branch'} · {selected.length}</strong>
            {districts.length > 1 && <select value={district} onChange={e => setDistrict(e.target.value)}
              aria-label={zh ? '按区筛选分店' : 'Filter branches by district'}>
              <option value="">{zh ? '全部区域' : 'All districts'}</option>
              {districts.map(d => <option key={d} value={d}>{d}</option>)}
            </select>}
          </div>
          {unverified && <p className="taste-unverified">{note}</p>}
          <div key={district} className="taste-branch-list">
            {selected.map(item => <BranchLink key={item.restaurantId} item={item} {...props} />)}
          </div>
        </>}
      </form>
    </dialog>
  </>
}
