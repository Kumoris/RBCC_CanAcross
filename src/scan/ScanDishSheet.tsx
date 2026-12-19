import { SaveButton } from '../saved/useSavedDishes'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Check, CircleHelp, MessageSquareText, ScanSearch, X } from 'lucide-react'
import { CardViewer } from '../dietary-card/CardViewer'
import { CardContent } from '../dietary-card/CardContent'
import { generateDietaryCard } from '../dietary-card/generateDietaryCard'
import { pair } from '../dietary-card/bilingualDictionary'
import { staffQuestions } from '../restaurant/communication'
import { DishDetailSheet } from '../discover/DishDetailSheet'
import { dishTitle, localized, type DishProps, type Match, type ScanProps } from './scanTypes'

const states = {
  MATCHED: [Check, 'No Known Conflict', '未发现已知冲突'],
  NEEDS_CONFIRMATION: [CircleHelp, 'To Confirm', '待确认'],
  EXCLUDED: [Ban, 'Excluded', '已排除'],
  UNRECOGNIZED: [ScanSearch, 'Unrecognized', '菜谱未匹配'],
} as const

export function Status({ match, zh }: Pick<DishProps, 'match' | 'zh'>) {
  const [Icon, en, cn] = states[match.status]
  return <span className="lens-status" data-status={match.status}><Icon size={16} />{zh ? cn : en}</span>
}

export function reason(match: Match, zh: boolean) {
  if (!match.recipe) return zh ? '未匹配标准菜谱，请向店员核实配料。' : 'No recipe match. Verify ingredients with staff.'
  const first = match.conflicts[0] ?? match.pending.find(r => r.ingredientId) ?? match.pending[0] ?? match.recipe.matchedRules[0]
  return zh ? first?.messageZh : first?.messageEn
}

function Ingredients({ dish, match, zh }: DishProps) {
  const r = match.recipe
  const labels = (items?: string[]) => (items ?? []).map(v => localized(v, zh))
  const recipes = (tags = r?.confirmedTags) => (tags ?? [])
    .filter(tag => !['animal_derived', 'land_animal', 'meat', 'poultry', 'root_vegetable', 'medicinal_herb', 'five_pungent', 'fermented'].includes(tag.id))
    .map(t => (zh ? t.zh : t.en).split(/[（(]/)[0].trim())
  const hidden = labels(dish.potentialHiddenIngredients)
  const unknown = zh ? ['烹调用油', '汤底', '酱料', '动物油脂', '厨房交叉接触']
    : ['Cooking oil', 'Soup base', 'Sauces', 'Animal fat', 'Kitchen cross-contact']
  function group(title: string, items: string[]) {
    const unique = [...new Map(items.map(item => [item.toLowerCase(), item])).values()]
    const join = zh ? '、' : ', '
    return <div><h3>{title}</h3><p>{unique.slice(0, 8).join(join) || (zh ? '信息不足' : 'Insufficient evidence')}</p>
      {unique.length > 8 && <details><summary>{zh ? '查看其他配料' : 'More ingredients'} ({unique.length - 8})</summary>
        <p>{unique.slice(8).join(join)}</p></details>}
    </div>
  }
  return <div className="lens-ingredients">
    {!!dish.explicitIngredients?.length && group(zh ? '菜单标注' : 'Printed on Menu', labels(dish.explicitIngredients))}
    {group(zh ? '图片中可见' : 'Visually Detected', labels(dish.visibleIngredients))}
    {group(zh ? '标准菜谱常见配料' : 'Common Recipe Ingredients', recipes())}
    {group(zh ? '潜在隐藏配料' : 'Potential Hidden Ingredients', [...hidden, ...recipes(r?.likelyHiddenTags)])}
    {group(zh ? '无法核实' : 'Unable to Verify', [...unknown, ...labels(dish.unknownFactors)])}
  </div>
}

export function Analysis(props: DishProps) {
  const { dish, match, zh } = props
  const recipe = match.recipe
  const notes = [dish.cuisine, ...(dish.cookingMethods ?? []), dish.flavor].map(v => localized(v, zh)).filter(Boolean)
  const otherChecks = [...match.conflicts, ...match.pending].filter(r => (zh ? r.messageZh : r.messageEn) !== reason(match, zh))
  return <>
    {(dish.description || dish.corrected) && <p>{localized(dish.description, zh) ||
      (zh ? recipe?.flavorBridgeNotesZh : recipe?.flavorBridgeNotes)}</p>}
    {!!notes.length && <p className="lens-muted">{notes.join(' · ')}</p>}
    <div className="lens-why">
      <Status match={match} zh={zh} />
      <h3>{zh ? '与你的饮食要求有什么关系' : 'Why this matters to you'}</h3>
      <p>{reason(match, zh)}</p>
      {!!otherChecks.length && <details><summary>{zh ? '更多核对事项' : 'More checks'} ({otherChecks.length})</summary>
        {otherChecks.map((r, i) => <p key={i}>{zh ? r.messageZh : r.messageEn}</p>)}</details>}
    </div>
    <Ingredients {...props} />
    <ScanSource {...props} />
  </>
}

export function ScanSource({ dish, match: { recipe }, sample, zh }: DishProps) {
  return <p className="lens-source">{zh ? '信息来源' : 'Source'} · {dish.corrected ? zh ? '手动修正' : 'Edited name' : sample ? zh ? '预设示例' : 'Preloaded sample' : zh ? '图片识别' : 'Image analysis'}
      {recipe && <> · {zh ? '广州标准菜谱' : 'Guangzhou standard recipe'} ({recipe.nameZh})</>}
      <br />{zh ? '实际配方、用油及交叉接触均未经餐厅核实。' : 'The restaurant’s recipe, cooking oil and cross-contact have not been verified.'}</p>
}

export function staffCard({ dish, match, profile }: DishProps & Pick<ScanProps, 'profile'>) {
  const card = generateDietaryCard(profile)
  const zh = dish.nameZh || match.recipe?.nameZh || dish.nameEn
  const en = dish.nameEn || match.recipe?.nameEn || dish.nameZh
  const risks = match.risks.slice(0, 5)
  const peanut = risks.some(r => ['peanuts', 'peanut', 'peanut_oil'].includes(r.id))
  const queries = [
    pair('请问「' + zh + '」的配料、用油、汤底、酱汁和蘸料中' +
      (risks.length ? '是否含有' + risks.map(r => r.zh).join('、') + '？' : '都有哪些成分？'),
      'Could you check the ingredients, oil, stock, sauces and dips for ' + en +
      (risks.length ? ', especially ' + risks.map(r => r.en).join(', ') : '') + '?'),
    ...(peanut ? [pair('请问烹饪、酱汁或蘸料中是否使用了花生油？', 'Is peanut oil used in cooking, sauces or dips?')] : []),
    ...staffQuestions(match.pending.filter(p => p.ruleType === 'kitchen' || p.ruleType === 'certification'))
      .map(q => pair(q.zh, q.en)),
  ]
  card.sections.unshift({
    category: 'context', title: pair('请帮我核对这道菜', 'Please check this dish'),
    lines: queries.map((q, i) => ({ ...q, id: 'SCAN_' + i, source: 'scan', priority: i, category: 'context' })),
  })
  return card
}

export function ScanDishSheet(props: ScanProps & DishProps & {
  menu: boolean; close: () => void; alternatives: DishProps[]; select: (item: DishProps) => void
}) {
  const { match, zh, close, alternatives, select } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<'staff' | 'detail' | 'alternatives'>()
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const recipe = match.recipe
  return <dialog className="lens-sheet" ref={dialog} aria-labelledby="lens-title" onCancel={close}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <div>
      <div className="lens-bar"><h2 id="lens-title">{dishTitle(props)}</h2>
        {recipe && <SaveButton dishId={recipe.dishId} name={recipe.nameEn || recipe.nameZh} />}
        <button onClick={close} aria-label={zh ? '关闭' : 'Close'}><X /></button></div>
      {props.menu ? <Analysis {...props} /> : <ScanSource {...props} />}
      <div className="lens-actions">
        <button className="lens-primary" onClick={() => setPanel('staff')}><MessageSquareText />{zh ? '给店员看' : 'Show to Staff'}</button>
        <button onClick={() => setPanel('detail')}>{zh ? '查看菜品详情' : 'View Dish Details'}</button>
        <button onClick={() => setPanel('alternatives')}>{zh ? '寻找替代菜品' : 'Find Alternatives'}</button>
      </div>
      {panel === 'alternatives' && <section className="lens-more">
        <h3>{zh ? '其他可考虑的菜品' : 'Other dishes to consider'}</h3>
        {alternatives.map((a, i) => <button key={i} onClick={() => select(a)}>
          {dishTitle(a)}<Status {...a} /></button>)}
        <Link to="/discover">{zh ? '浏览广州菜品库' : 'Explore dishes in Discover'}</Link>
      </section>}
      {panel === 'detail' && !recipe && <section className="lens-more">
        <h3>{zh ? '未收录此菜谱' : 'No standard recipe available'}</h3>
        <p>{zh ? '只能展示图片中的线索，请向店员确认实际配方。' : 'Only image clues are available. Ask staff for the actual recipe.'}</p>
        <Link to="/search">{zh ? '搜索相关菜品' : 'Search for similar dishes'}</Link>
      </section>}
    </div>
    {panel === 'detail' && recipe && <DishDetailSheet dishId={recipe.dishId} preloadedDish={recipe}
      profile={props.profile} userId={props.userId} zh={zh} browse={false} close={() => setPanel(undefined)} />}
    {panel === 'staff' && <CardViewer mode="staff" close={() => setPanel(undefined)} zh={zh}>
      <CardContent card={staffCard(props)} />
    </CardViewer>}
  </dialog>
}
