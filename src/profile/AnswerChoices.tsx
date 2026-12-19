import { Check } from 'lucide-react'
import { normalizeAnswers } from './document.js'
import type { Answers } from './guide'
import { label, options } from './options'

type Props = {
  section: 'diet' | 'allergy' | 'veg' | 'vegAvoid' | 'taste'
  zh: boolean
  initial: Answers
  answers: Answers
  set: (next: Answers) => void
}

// The full questionnaire and single-row editors share the same dependent choices.
export function AnswerChoices({ section, zh, initial, answers: a, set }: Props) {
  const t = (en: string, cn: string) => zh ? cn : en

  function picks(key: Exclude<keyof typeof options, 'veg'>, title: string) {
    const values = Object.keys(options[key])
    if (key === 'flavor') {
      if (initial.flavor.includes('silky')) values[values.indexOf('软滑')] = 'silky'
      if (initial.flavor.includes('soft')) values.push('soft')
    }
    return <fieldset className="pick-field">
      <legend>{title}</legend>
      <div className="pick-list">
        {values.map(v => {
          const selected = a[key].includes(v)
          return <button type="button" key={v} aria-pressed={selected} onClick={() => {
            const next = selected ? a[key].filter(item => item !== v) : [...a[key], v]
            set(normalizeAnswers({ ...a, [key]: next }))
          }}>
            {selected && <Check size={15} />}{label(v, zh)}
          </button>
        })}
      </div>
    </fieldset>
  }

  if (section === 'diet') return <>
    {picks('avoid', t('Individual requirements', '单项饮食要求'))}
    {a.avoid.includes('不吃猪肉') && picks('porkDetails', t('Pork ingredients', '猪来源成分'))}
    {a.avoid.includes('不吃海鲜或部分水产') && picks('seaDetails', t('Seafood to avoid', '水产范围'))}
  </>
  if (section === 'allergy') return picks('allergy', t('Common allergens (tap again to clear)', '常见过敏原（可多选，再次点击取消）'))
  if (section === 'veg' || section === 'vegAvoid') return <>
    {a.veg === '自定义' && picks('vegAvoid', t('Ingredients to avoid', '需要避开的成分'))}
    {section === 'veg' && a.veg && a.veg !== '非素食' && picks('vegExtra', t('Additional requirements (optional)', '额外要求（可多选 / 取消）'))}
  </>
  return <>
    {picks('taste', t('Familiar cuisine and tastes', '熟悉的菜系和口味'))}
    {a.taste.includes('熟悉的菜') && <>
      {picks('familiar', t('Favourite dishes', '喜欢的菜'))}
      <label className="profile-field">{t('Other familiar food', '其他熟悉的食物')}
        <input value={a.customFamiliar} onChange={e => set({ ...a, customFamiliar: e.target.value })} />
      </label>
    </>}
    {a.taste.includes('直接选口感/味道') && picks('flavor', t('Flavours & textures', '口感与味道'))}
  </>
}
