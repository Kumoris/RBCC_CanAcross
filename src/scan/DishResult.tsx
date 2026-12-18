import { useId, useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown, ChevronRight, CircleHelp, Eye, Info, Pencil, type LucideIcon } from 'lucide-react'
import { sensory_and_culinary_vocab } from '../../backend/catalog_data/rules/atomic_tags_taxonomy.json'
import type { BilingualTag } from '../api/catalogApi'
import { ScanSource } from './ScanDishSheet'
import { DishCheck } from './DishCheck'
import { localized, type DishProps, type ScanProps } from './scanTypes'

type Props = DishProps & Pick<ScanProps, 'profile'> & {
  photo: ReactNode
  correct: (name: string) => void
  details: () => void
}

export function DishResult({ photo, correct, details, profile, ...props }: Props) {
  const { dish, match: { recipe }, zh } = props
  const [edit, setEdit] = useState(false)
  const en = dish.nameEn || recipe?.nameEn
  const cn = dish.nameZh || recipe?.nameZh
  const methods = dish.cookingMethods?.length ? dish.cookingMethods.map(v => localized(v, zh)) :
    recipe?.cookingMethods.map(id => sensory_and_culinary_vocab.cooking_methods.find(m => m.id === id)?.[zh ? 'zh' : 'en'])
  const category = [localized(dish.cuisine, zh), ...methods ?? []].filter(Boolean).join('   /   ')
  const description = localized(dish.description, zh) || (zh ? recipe?.flavorBridgeNotesZh : recipe?.flavorBridgeNotes)
  const flavor = localized(dish.flavor, zh)

  return <article className="lens-result">
    <div className="lens-intro">
      {photo}
      {category && <p className="lens-category">{category}</p>}
      <h1 lang={en ? 'en' : 'zh-CN'}><button onClick={details}>{en || cn}</button></h1>
      <div className="lens-name">
        {en && cn && <span lang="zh-CN">{cn}</span>}
        {edit ? <form onSubmit={e => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name')).trim()
          if (name) correct(name)
        }}>
          <input name="name" autoFocus required maxLength={120} aria-label={zh ? '菜名' : 'Dish name'} defaultValue={dish.nameZh || dish.nameEn || ''} />
          <button>{zh ? '保存' : 'Save'}</button>
          <button type="button" onClick={() => setEdit(false)}>{zh ? '取消' : 'Cancel'}</button>
        </form> : <button className="lens-edit" onClick={() => setEdit(true)}><Pencil size={15} />{zh ? '修正菜名' : 'Correct name'}</button>}
      </div>
      <div className="lens-description">
        {description && <p>{description}</p>}
        {flavor && !description?.includes(flavor) && <p>{flavor}</p>}
        <button onClick={details}>{zh ? '详情与店员沟通' : 'Details & Staff Card'}<ChevronRight size={16} /></button>
      </div>
    </div>
    <div className="lens-analysis">
      <DishCheck match={props.match} profile={profile} zh={zh} />
      <Ingredients {...props} />
    </div>
  </article>
}

function IngredientGroup({ icon: Icon, title, items, zh, initial = false }: {
  icon: LucideIcon; title: string; items: string[]; zh: boolean; initial?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(initial)
  const unique = [...new Map(items.filter(Boolean).map(item => [item.toLowerCase(), item])).values()]
  if (!unique.length) return null
  return <section className="lens-group">
    <h3>
      <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon size={22} />
        <span>{title}
          {!open && <span aria-hidden="true">{unique.slice(0, 3).join(zh ? '、' : ', ')}{unique.length > 3 && '…'}</span>}
        </span>
        <ChevronDown size={20} />
      </button>
    </h3>
    <div id={id} aria-hidden={!open} className="lens-panel">
      <ul>{unique.map(item => <li key={item}>{item}</li>)}</ul>
    </div>
  </section>
}

// The catalog's confirmed tags describe a reference recipe, never this restaurant's plate.
const categories = new Set(['animal_derived', 'land_animal', 'meat', 'poultry', 'root_vegetable', 'medicinal_herb', 'five_pungent', 'fermented'])

function Ingredients(props: DishProps) {
  const { dish, match: { recipe }, zh } = props
  const [info, setInfo] = useState(false)
  const id = useId()
  const labels = (items?: string[]) => (items ?? []).map(v => localized(v, zh)).filter(Boolean)
  const tags = (items?: BilingualTag[]) => (items ?? []).filter(t => !categories.has(t.id))
    .map(t => (zh ? t.zh : t.en).split(/[（(]/)[0].trim())
  const visible = labels(dish.visibleIngredients)
  const common = tags(recipe?.confirmedTags)
  const hidden = [...labels(dish.potentialHiddenIngredients), ...tags(recipe?.likelyHiddenTags)]
  const explicit = labels(dish.explicitIngredients)
  const unknown = labels(dish.unknownFactors)
  return <section className="lens-breakdown">
    <h2>{zh ? '配料分析' : 'Ingredients'}
      <button aria-label={zh ? '信息来源' : 'Ingredient sources'} aria-expanded={info} aria-controls={id} onClick={() => setInfo(!info)}><Info size={19} /></button>
    </h2>
    <div id={id} hidden={!info}><ScanSource {...props} /></div>
    {!!explicit.length && <p><strong>{zh ? '菜单标注' : 'Listed on the menu'}</strong> {explicit.join(zh ? '、' : ', ')}</p>}
    <IngredientGroup icon={Eye} title={zh ? '图片中可见' : 'Visible in the photo'} items={visible} zh={zh} initial />
    <IngredientGroup icon={BookOpen} title={zh ? '常见配料' : 'Common in this recipe'} items={common} zh={zh} />
    <IngredientGroup icon={CircleHelp} title={zh ? '潜在隐藏配料' : 'Possible hidden ingredients'} items={hidden} zh={zh} />
    {!(visible.length || common.length || hidden.length || explicit.length) &&
      <p>{zh ? '配料信息不足，请向店员核实。' : 'Insufficient ingredient information. Ask staff for details.'}</p>}
    {!!unknown.length && <p><strong>{zh ? '无法核实' : 'Unable to verify'}</strong> {unknown.join(zh ? '、' : ', ')}</p>}
    <p>{zh ? '菜谱配料仅为推测，未经餐厅确认。' : 'Recipe suggestions are estimates, not confirmed ingredients.'}</p>
  </section>
}
