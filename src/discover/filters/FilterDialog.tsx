import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight, Bean, Check, Cross, Egg, Fish, Flower, Flower2, Info, Landmark,
  Leaf, MapPin, Milk, MoonStar, Nut, Salad, Shell, ShieldAlert, Shrimp,
  Sprout, Star, Sun, Wheat, X, type LucideIcon,
} from 'lucide-react'
import type { ReligionFiltersSpec } from '../../api/catalogApi'
import { RADIUS_OPTIONS_KM, useUserLocation } from '../../location/LocationProvider'
import type { Profile } from '../../profile/guide'
import { Preview, type PreviewScope } from './Preview'
import { filterChoices, filtersFromProfile, hasPreferences, resetPreferences, toggleReligion, type Choice, type SectionId, type Selection } from './model'
import { extraOptions } from '../discoverFilters'
import { sections } from './sections'

const icons = new Map<string, LucideIcon>([
  ['islam', MoonStar], ['hinduism', Sun], ['buddhism', Flower], ['judaism', Star],
  ['jainism', Sprout], ['sikhism', Landmark], ['christianity_fasting', Cross],
  ['纯素', Leaf], ['奶素', Milk], ['蛋素', Egg], ['蛋奶素', Salad], ['自定义', Sprout],
  ['花生', Bean], ['树坚果', Nut], ['牛奶', Milk], ['鸡蛋', Egg], ['鱼', Fish],
  ['虾蟹等甲壳类', Shrimp], ['贝类等软体动物', Shell], ['大豆', Sprout], ['小麦 / 麸质', Wheat], ['芝麻', Flower2],
])

export type FilterContext = {
  zh: boolean
  profile: Profile
  spec: ReligionFiltersSpec
  cuisineIds: string[]
  venues?: PreviewScope
}

type Props = FilterContext & {
  dietaryOnly?: 'catalog' | 'fixture'
  initial: Selection
  start: SectionId
  close: () => void
  apply: (next: Selection) => void
}

function ChoiceGrid({ items, variant, title, change, children }: {
  items: Choice[]
  variant: 'card' | 'vegetarian' | 'check' | 'allergen' | 'light' | 'tile' | 'segment'
  children?: ReactNode
  title?: string
  change: (next: Selection) => void
}) {
  if (!items.length) return null
  const card = variant === 'card' || variant === 'vegetarian'
  return <fieldset className="fit-field">
    {title && <legend>{title}</legend>}
    <div className={'fit-grid fit-' + variant + (variant === 'vegetarian' ? ' fit-card' : '')}>
      {items.map(({ id, text, selected, next, note }) => {
        const Icon = icons.get(id) ?? (card ? Landmark : ShieldAlert)
        return <button key={id} type="button" aria-pressed={selected} onClick={() => change(next)}>
          {(card || variant === 'allergen') && <Icon size={card ? 22 : 19} />}
          <span className="fit-tick">{selected && <Check size={14} strokeWidth={3} />}</span>
          <span>{text}{note && <small>{note}</small>}</span>
        </button>
      })}
      {children}
    </div>
  </fieldset>
}

function PanelSection({ id, zh, children }: { id: SectionId; zh: boolean; children: ReactNode }) {
  const section = sections.find(s => s.id === id)!
  return <section data-section={id} aria-labelledby={'fit-' + id}>
    <h3 tabIndex={-1} id={'fit-' + id}>{zh ? section.cn : section.en}</h3>
    {children}
  </section>
}

export function FilterDialog({ initial, start, close, apply, profile, zh, spec, cuisineIds, venues, dietaryOnly }: Props) {
  const visible = dietaryOnly ? sections.filter(s => s.id === 'diet' || s.id === 'allergies') : sections
  const fixture = dietaryOnly === 'fixture'
  const [draft, change] = useState(initial)
  const [active, setActive] = useState<SectionId>(start)
  const dialog = useRef<HTMLDialogElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const sidebar = useRef<HTMLDivElement>(null)
  const { location } = useUserLocation()
  const options = filterChoices(draft, profile, spec, cuisineIds, zh)
  const groups: Partial<Record<SectionId, string>> = {
    diet: zh ? '饮食要求' : 'Dietary requirements',
    taste: zh ? '美食偏好' : 'Food preferences',
    distance: zh ? '位置' : 'Location',
  }

  function jump(id: SectionId, smooth = true) {
    const scroll = pane.current!
    const section = scroll.querySelector<HTMLElement>(`[data-section="${id}"]`)!
    const motion = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroll.scrollTo({ top: section.offsetTop, behavior: motion ? 'smooth' : 'instant' })
    setActive(id)
  }
  function trackSection() {
    const scroll = pane.current!
    const atEnd = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2
    const current = [...visible].reverse().find(({ id }) =>
      scroll.querySelector<HTMLElement>(`[data-section="${id}"]`)!.offsetTop <= scroll.scrollTop + 36)
    setActive(atEnd ? visible[visible.length - 1].id : current?.id ?? 'diet')
  }
  useLayoutEffect(() => {
    const node = dialog.current!
    const opener = document.activeElement
    node.showModal()
    jump(start, false)
    return () => {
      node.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [start])
  useLayoutEffect(() => {
    sidebar.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const presets = spec.religions.map(r => ({
    id: r.id, text: zh ? r.nameZh : r.nameEn, selected: r === options.religion,
    next: { ...draft, filters: toggleReligion(draft.filters, r) },
  }))
  return <dialog ref={dialog} className="fit-dialog" aria-labelledby="fit-title"
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return
      const buttons = event.currentTarget.querySelectorAll('button:enabled')
      const first = buttons[0] as HTMLButtonElement
      const last = buttons[buttons.length - 1] as HTMLButtonElement
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault()
        const destination = event.shiftKey ? last : first
        destination.focus()
      }
    }}>
    <div className="fit-head">
      <div>
        <h2 id="fit-title">{dietaryOnly ? (zh ? '我的饮食需求' : 'My dietary needs') : (zh ? '筛选' : 'Filters')}</h2>
        <p>{dietaryOnly ? (zh ? '仅对本次搜索生效。' : 'Changes apply only to this search.') : (zh ? '定制你的饮食偏好。' : 'Customize your food preferences.')}</p>
      </div>
      <button aria-label={zh ? '关闭筛选' : 'Close filters'} onClick={close}><X size={21} /></button>
    </div>
    <div className="fit-body">
      <div className="fit-index" ref={sidebar} role="navigation" aria-label={zh ? '筛选分类' : 'Filter sections'}>
        {visible.map(({ en, cn, id, Icon }) => {
          const count = options.applied.filter(o => o.section === id).length
          return <div key={id}>
            {groups[id] && <p>{groups[id]}</p>}
            <button aria-current={active === id} onClick={event => {
              jump(id)
              if (event.detail === 0) pane.current?.querySelector<HTMLElement>('#fit-' + id)?.focus({ preventScroll: true })
            }} aria-controls={'fit-' + id}>
              <Icon size={18} /><span>{zh ? cn : en}</span>{!!count && <b>{count}</b>}
            </button>
          </div>
        })}
      </div>
      <div className="fit-pane" ref={pane} onScroll={trackSection}>
        <PanelSection id="diet" zh={zh}>
          <ChoiceGrid items={options.saved} variant="check" change={change} title={zh ? '档案中的要求' : 'From your profile'} />
          {!fixture && <ChoiceGrid items={presets} variant="card" change={change} title={zh ? '宗教饮食预设' : 'Religious presets'}>
            <p className="fit-hint"><Info size={16} />{zh ? '选择一项预设后可逐条调整。配料限制不代表已获得认证。'
              : 'Choose a preset to edit its rules. Ingredient exclusions don’t imply certification.'}</p>
          </ChoiceGrid>}
          {!fixture && <ChoiceGrid items={options.rules} variant="check" change={change} title={zh ? '饮食限制与认证' : 'Restrictions & certification'} />}
          <ChoiceGrid items={options.veg} variant="vegetarian" change={change} title={zh ? '素食类型' : 'Vegetarian diets'} />
          <ChoiceGrid items={options.vegExtra} variant="check" change={change} title={zh ? '额外要求' : 'Additional requirements'} />
          <ChoiceGrid items={fixture ? options.extras.filter(o => extraOptions.some(id => id === o.id)) : options.extras} variant="check" change={change} title={zh ? '避开的食材及部位' : 'Ingredients & cuts to avoid'} />
        </PanelSection>
        <PanelSection id="allergies" zh={zh}>
          <p className="fit-hint"><Info size={15} />{zh ? '过敏原信息不完整的菜品会标记为待核实。'
            : 'Dishes with incomplete allergen information will be flagged for confirmation.'}</p>
          <ChoiceGrid items={options.allergies} variant="allergen" change={change} />
          <ChoiceGrid items={options.uncertain} variant="check" change={change} />
        </PanelSection>
        {!dietaryOnly && <>
        <PanelSection id="taste" zh={zh}>
          <ChoiceGrid items={options.intensity} variant="light" change={change} title={zh ? '口味轻重' : 'Intensity'} />
          <ChoiceGrid items={options.flavors} variant="light" change={change} title={zh ? '风味偏好' : 'Flavors'} />
          <ChoiceGrid items={options.spice} variant="segment" change={change} title={zh ? '辣度' : 'Spiciness'} />
        </PanelSection>
        <PanelSection id="cuisine" zh={zh}>
          <p className="fit-hint">{zh ? '符合任一所选菜系即可。' : 'Include any of the selected cuisines.'}</p>
          <ChoiceGrid items={options.cuisine} variant="tile" change={change} />
        </PanelSection>
        <PanelSection id="category" zh={zh}>
          <ChoiceGrid items={options.category} variant="tile" change={change} />
        </PanelSection>
        <PanelSection id="distance" zh={zh}>
          <p className="fit-hint"><MapPin size={15} />{zh ? '距' + location.labelZh : 'From ' + location.labelEn}</p>
          <ChoiceGrid items={RADIUS_OPTIONS_KM.map(km => ({
            id: String(km), text: km ? `${km} km` : zh ? '全广州' : 'All GZ',
            selected: draft.radiusKm === km, next: { ...draft, radiusKm: km },
          }))} variant="segment" change={change} />
        </PanelSection>
        </>}
      </div>
    </div>
    <div className="fit-foot">
      {!dietaryOnly && <button className="fit-reset" disabled={!hasPreferences(draft)} onClick={() => change(resetPreferences(draft))}>{zh ? '重置偏好' : 'Reset preferences'}</button>}
      <button className="fit-restore" onClick={() => change({ ...draft, filters: filtersFromProfile(profile, spec), cuisines: [] })}>
        {zh ? '恢复我的档案' : 'Restore my profile'}
      </button>
      {!dietaryOnly && <Preview draft={draft} venues={venues} profile={profile} zh={zh} />}
      <button className="fit-primary" onClick={() => apply(draft)}>{dietaryOnly ? (zh ? '应用' : 'Apply') : (zh ? '查看结果' : 'Show results')}<ArrowRight size={18} /></button>
    </div>
  </dialog>
}
