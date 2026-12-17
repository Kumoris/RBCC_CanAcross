import { Sparkles, X } from 'lucide-react'
import { label } from '../profile/options'
import type { filterControls } from './SearchFilters'
import type { SearchFilters } from './search'
import type { Interpretation } from './searchIntent'

type Props = {
  live?: boolean
  zh: boolean
  controls: ReturnType<typeof filterControls>
  filters: SearchFilters
  change: (filters: SearchFilters) => void
  clear: () => void
}

export function InterpretedFilters(props: Props) {
  const { filters, zh, change, clear } = props
  const active = filters.interpreted
  if (!active) return null
  const t = (en: string, cn: string) => zh ? cn : en
  const { dishChips, venueChips } = props.controls
  const chips: { text: string; remove: () => void; dietary?: boolean }[] = [...venueChips, ...dishChips]
  function add(text: string, patch: Partial<Interpretation>, dietary = false) {
    chips.push({ text, dietary, remove: () => change({ ...filters, interpreted: { ...active, ...patch } }) })
  }
  const { search, intensity, spiciness, radiusKm, extras = [], additionalAllergens = [], unsupportedRequirements = [] } = active
  if (search) add(search === '芒果' ? t('Mango', '芒果') : search, { search: undefined })
  if (intensity) add(t('Light', '清淡'), { intensity: undefined })
  if (spiciness) add(spiciness === 'spicy' ? t('Spicy', '辣') : t('Not Spicy', '不辣'), { spiciness: undefined })
  const exclusions = { pork: t('No Pork', '不吃猪肉'), beef: t('No Beef', '不吃牛肉'), seafood: t('No Seafood', '不吃海鲜') }
  for (const id of extras) add(exclusions[id], { extras: extras.filter(item => item !== id) }, true)
  for (const id of additionalAllergens) {
    const text = id === '花生' ? t('Peanut Allergy', '花生过敏') : label(id, zh) + t(' Allergy', '过敏')
    add(text, { additionalAllergens: additionalAllergens.filter(item => item !== id) }, true)
  }
  if (radiusKm != null) add(t('Within ' + radiusKm + ' km', radiusKm + ' 公里以内'), { radiusKm: undefined })
  const unsupported = unsupportedRequirements.map(item => item === 'Price' ? t(item, '价格')
    : item === 'Open now' ? t(item, '现在营业') : item)
  return <section className="search-intent" aria-live="polite">
    <div className="intent-heading">
      <h2><Sparkles size={16} />{t('Interpreted preferences', '已识别的需求')}</h2>
      <button onClick={clear}>{t('Clear all', '全部清除')}</button>
    </div>
    <div className="intent-chips">
      {chips.map(({ text, remove, dietary }, i) => <button key={text + i} className="filter-chip"
        data-dietary={dietary || undefined} aria-label={t('Remove ', '移除') + text} onClick={remove}>{text}<X size={14} /></button>)}
      {!chips.length && <p>{t('All interpreted filters removed.', '已移除全部识别条件。')}</p>}
    </div>
    {!!unsupported.length && <p className="intent-warning">
      {t("Some preferences couldn't be applied.", '部分需求无法应用。')} {unsupported.join(t(', ', '、'))}
    </p>}
    {filters.cuisines.includes('cantonese') && <p>{t('Cantonese dishes include Guangzhou classics.', '粤菜菜品包括广州经典菜式。')}</p>}
    {!props.live && intensity && <p>{t('Light excludes dishes listed as fried or made with chilli or spice mixes.', '清淡筛选会排除煎炸炒菜和列有辣椒或混合香料的菜品。')}</p>}
    {!props.live && spiciness && <p>{t('Spiciness is estimated from listed chilli ingredients.', '辣度根据已收录的辣椒配料估算。')}</p>}
    {!props.live && radiusKm != null && <p>{t('Distances use a fixed demo starting point.', '距离按固定的演示起点计算。')}</p>}
    {filters.cuisines.some(c => c === 'vegetarian' || c === 'pure_vegetarian_venue') && <p>{t('Vegetarian describes the venue category. Check certification separately.', '素食餐厅仅为餐厅分类，不代表认证。')}</p>}
  </section>
}
