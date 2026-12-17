import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { catalog } from '../data/catalog'
import type { Dish, DishResult, IngredientRef, MatchingCriteria, MatchReason, RestaurantResult } from '../matching'
import { ingredientPaths, normalizeTag, tagLabelZh } from '../matching/ingredientRules'
import { communicationData, type CommunicationSlot } from './communication'
import { Photo, ReasonList, reasons, statusIcon, statusName } from './presentation'
import { ContactFacts, sourceText } from './RestaurantFacts'

const ingredients = new Map(catalog.ingredients.map(ingredient => [ingredient.id, ingredient]))

function ingredientName(ref: IngredientRef, zh: boolean) {
  const id = typeof ref === 'string' ? ref : ref.ingredientId
  const ingredient = ingredients.get(id)
  const fallback = id.replaceAll('_', ' ')
  return zh ? ingredient?.nameZh ?? tagLabelZh(normalizeTag(id), fallback) : ingredient?.nameEn ?? fallback
}

export function ingredientList(refs: IngredientRef[], zh: boolean) {
  return refs.map(ref => ingredientName(ref, zh)).join(zh ? '、' : ', ')
}

export function pathText(check: MatchReason, zh: boolean) {
  if (!check.ingredientPath || check.ingredientPath.length < 2) return
  const names = check.ingredientPath.map(id => ingredientName(id, zh))
  if (check.ruleType === 'allergen' && check.ruleId.startsWith('ALLERGEN_')) {
    const tag = check.ruleId.slice('ALLERGEN_'.length).toLowerCase()
    names.push(zh ? tagLabelZh(tag, names.at(-1)!) + '过敏原' : tag.replaceAll('_', ' ') + ' allergen')
  }
  return names.join(' → ')
}

export function Recipe({ dish, zh }: { dish: Dish; zh: boolean }) {
  const fields = {
    ingredients: zh ? '食材' : 'Ingredients', compoundIngredients: zh ? '复合配料' : 'Blends',
    sauces: zh ? '调味酱料' : 'Sauces', cookingOil: zh ? '烹调用油' : 'Cooking oil',
    broth: zh ? '汤底' : 'Broth', allergens: zh ? '标注过敏原' : 'Declared allergens',
    mayContain: zh ? '可能含有' : 'May contain',
  }
  const sources = new Set<string>()
  const components = new Map<string, string[]>()
  for (const { ref, item } of ingredientPaths(dish, ingredients)) {
    if (ref.source) sources.add(sourceText(ref.source, zh))
    if (ref.reason) sources.add(ingredientName(ref, zh) + ' · ' + ref.reason)
    if (item?.components?.length) components.set(item.id, item.components)
  }
  if (dish.ingredientEvidence) sources.add(sourceText(dish.ingredientEvidence, zh))
  return <div className="rd-recipe">
    <dl>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(field => {
        const refs = dish[field]
        if (!refs?.length && field !== 'ingredients' && field !== 'allergens') return null
        return <div key={field}><dt>{fields[field]}</dt>
          <dd>{refs?.length ? ingredientList(refs, zh) : zh ? '未单独列明' : 'Not separately listed'}</dd>
        </div>
      })}
      {[...components].map(([id, refs]) => <div key={id}>
        <dt>{ingredientName(id, zh)}</dt><dd>{ingredientList(refs, zh)}</dd>
      </div>)}
    </dl>
    {dish.crossContact && <>
      <h3>{zh ? '这道菜的交叉接触记录' : 'Dish cross-contact records'}</h3>
      <ContactFacts contact={dish.crossContact} zh={zh} />
    </>}
    <p className="rd-source">{zh ? '信息来源' : 'Sources'} · {sources.size
      ? [...sources].join(' · ') : zh ? '未收录' : 'Not listed'}</p>
  </div>
}

export type MenuProps = {
  venue: RestaurantResult
  criteria: MatchingCriteria
  zh: boolean
  communicationSlot?: CommunicationSlot
}

export function MenuItemDetails({ item, venue, criteria, zh, close, communicationSlot }: MenuProps & {
  item: DishResult; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const sheet = dialog.current!
    sheet.showModal()
    return () => sheet.close()
  }, [])
  const { dish } = item
  const status = criteria.mode === 'browse' ? 'BROWSE' : item.status
  const Icon = statusIcon[status]
  const paths = new Set([...item.conflicts, ...item.pendingChecks].map(check => pathText(check, zh)).filter(Boolean))
  return <dialog ref={dialog} className="rd-sheet" aria-labelledby="rd-dish-title"
    onCancel={close} onClick={event => { if (event.target === dialog.current) close() }}>
    <div>
      <div className="rd-sheet-image">
        <Photo src={dish.image} food />
        <button onClick={close} aria-label={zh ? '关闭' : 'Close'}><X size={21} /></button>
      </div>
      <div className="rd-sheet-body">
        <h2 id="rd-dish-title">{zh ? dish.nameZh : dish.nameEn}</h2>
        <p className="rd-translation">{zh ? dish.nameEn : dish.nameZh}{dish.price && ' · ' + dish.price}</p>
        <div className="rd-dish-check" data-match={status}>
          <h3><Icon size={18} />{statusName(status, zh)}</h3>
          {status !== 'BROWSE' && <ReasonList checks={reasons(item, zh)
            .filter(check => status !== 'EXCLUDED' || check.status !== 'MATCHED')} zh={zh} />}
          {[...paths].map(path => <p className="rd-path" key={path}>{path}</p>)}
        </div>
        <Recipe dish={dish} zh={zh} />
        {communicationSlot?.(communicationData(venue, criteria, item))}
      </div>
    </div>
  </dialog>
}
