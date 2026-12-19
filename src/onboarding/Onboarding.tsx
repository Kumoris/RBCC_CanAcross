import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Landmark, Leaf, Plus, ShieldAlert, Utensils, X } from 'lucide-react'
import type { FlavorPreferenceId, IntensityId, ReligionDefinition, ReligionFiltersSpec, SpicinessId } from '../api/catalogApi'
import religionFiltersRaw from '../data/religionFilters.json'
import { standardAllergens, toGuide, type Profile } from '../profile/guide'
import { AnswerChoices } from '../profile/AnswerChoices'
import { label } from '../profile/options'
import { DietaryAnalysis } from '../ai/DietaryAnalysis'
import type { Confirmed } from '../ai/types'
import type { Settings } from './settings.js'
import { Chip, PreferenceSection } from './PreferenceSection'
import './modal.css'

const religionSpec = religionFiltersRaw as ReligionFiltersSpec

const INTENSITY_OPTS: { id: IntensityId; zh: string; en: string; tipZh: string; tipEn: string }[] = [
  { id: 'light', zh: '清淡', en: 'Light', tipZh: '白粥、清蒸鱼', tipEn: 'Congee, steamed fish' },
  { id: 'balanced', zh: '适中', en: 'Balanced', tipZh: '白切鸡、干炒牛河', tipEn: 'Poached chicken, chow fun' },
  { id: 'bold', zh: '浓重', en: 'Bold', tipZh: '红烧肉、麻辣香锅', tipEn: 'Braised pork, mala pot' },
]

const FLAVOR_OPTS: { id: FlavorPreferenceId; zh: string; en: string; tipZh: string; tipEn: string }[] = [
  { id: 'umami', zh: '鲜香', en: 'Umami', tipZh: '虾饺、鱼汤', tipEn: 'Har gow, fish soup' },
  { id: 'savory', zh: '咸香', en: 'Savory', tipZh: '烧鹅、叉烧', tipEn: 'Roast goose, char siu' },
  { id: 'tangy', zh: '酸爽', en: 'Tangy', tipZh: '酸菜鱼、柠檬茶', tipEn: 'Sour fish, lemon tea' },
  { id: 'sweet', zh: '偏甜', en: 'Sweet', tipZh: '双皮奶、糖水', tipEn: 'Milk pudding, desserts' },
]

const SPICINESS_OPTS: { id: SpicinessId; zh: string; en: string }[] = [
  { id: 'not_spicy', zh: '不辣', en: 'Not Spicy' },
  { id: 'spicy', zh: '有辣', en: 'Spicy' },
]

const VEG_OPTS: readonly { id: string; zh: string; en: string }[] = [
  { id: '纯素', zh: '纯素 (Vegan)', en: 'Vegan' },
  { id: '蛋奶素', zh: '蛋奶素', en: 'Lacto-ovo vegetarian' },
  { id: '奶素', zh: '奶素（印度奶素）', en: 'Lacto vegetarian' },
  { id: '蛋素', zh: '蛋素', en: 'Ovo vegetarian' },
]
const VEG_EXTRA_OPTS: readonly string[] = ['必须是全素食餐厅', '必须是纯素餐厅', '避开葱蒜等五辛']

interface Props {
  profile: Profile
  zh?: boolean
  onComplete: (answers: Settings) => boolean
  onCancel?: () => void
}

function inferReligionFromTaboos(tabooIds: string[]): string | null {
  for (const rel of religionSpec.religions) {
    const ids = new Set(rel.taboos.map(t => t.id))
    if (tabooIds.some(id => ids.has(id))) return rel.id
  }
  return null
}

function parseStrings(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : []
}

// Keep each custom source separate from presets. Reopening an unedited
// multi-line note must preserve the exact text its confirmation belongs to.
function noteChoices(value: unknown, confirmed: unknown) {
  if (typeof value !== 'string' || !value) return []
  const lines = confirmed ? [value] : value.split('\n').map(line => line.trim()).filter(Boolean)
  return [...new Set(lines)].map(text => ({ text, selected: true }))
}

type Notes = ReturnType<typeof noteChoices>
function addNote(items: Notes, text: string) {
  return items.some(item => item.text === text)
    ? items.map(item => item.text === text ? { text, selected: true } : item)
    : [...items, { text, selected: true }]
}

function OtherOption({ zh, inputLabel, placeholder, onAdd }: {
  zh: boolean
  inputLabel: string
  placeholder: string
  onAdd: (text: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  function finish(save: boolean, returnFocus: boolean) {
    const text = input.current?.value.trim()
    if (save && text) onAdd(text)
    setEditing(false)
    if (returnFocus) requestAnimationFrame(() => button.current?.focus())
  }

  if (!editing) return (
    <button type="button" className="onb-other" ref={button} onClick={() => setEditing(true)}>
      <Plus size={17} aria-hidden="true" />{zh ? '其他' : 'Other'}
    </button>
  )

  return (
    <form className="onb-new-rule"
      onSubmit={event => { event.preventDefault(); finish(true, true) }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) finish(true, false)
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          finish(false, true)
        }
      }}>
      <input ref={input} autoFocus aria-label={inputLabel} placeholder={placeholder} />
      <button type="submit">{zh ? '添加' : 'Add'}</button>
    </form>
  )
}

export function Onboarding({ profile, zh = false, onComplete, onCancel }: Props) {
  const [initial] = useState<Settings>(() => toGuide(profile).settings)
  const [answers, setAnswers] = useState(profile.answers)
  const choices = { zh, answers, initial: profile.answers, set: setAnswers }
  const dialog = useRef<HTMLDialogElement>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const lang = zh ? 'zh' : 'en'
  const done = initial.done && typeof initial.done === 'object' ? initial.done as Record<string, string> : {}

  // 1. Religion (single-select Level 1 -> flat editable Level 2 taboos)
  const [religionTaboos, setReligionTaboos] = useState<string[]>(() => parseStrings(initial.religionTaboos))
  const [selectedReligionId, setSelectedReligionId] = useState<string | null>(() =>
    inferReligionFromTaboos(parseStrings(initial.religionTaboos))
  )
  const [customRules, setCustomRules] = useState(() => noteChoices(initial.other, initial.dietaryInterpretation))
  const selectedRules = customRules.filter(rule => rule.selected)
  const ruleCount = religionTaboos.length + selectedRules.length

  const [dietaryInterpretation, setDietary] = useState(initial.dietaryInterpretation as Confirmed | undefined)
  const [allergyInterpretation, setAllergy] = useState(initial.allergyInterpretation as Confirmed | undefined)
  const [reviewingDiet, setReviewingDiet] = useState(false)
  const [reviewingAllergy, setReviewingAllergy] = useState(false)
  const otherNote = selectedRules.map(rule => rule.text).join('\n')

  // 2. Allergies
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>(() => {
    const a = initial.allergy
    const selected = a && typeof a === 'object' && !Array.isArray(a)
      ? Object.entries(a).filter(([, status]) => status === 1).map(([name]) => name)
      : parseStrings(a)
    return [...new Set(selected)]
  })
  const [customAllergens, setCustomAllergens] = useState(() => noteChoices(initial.custom, initial.allergyInterpretation))
  const [allergyUncertain, setAllergyUncertain] = useState<boolean>(() => initial.allergyUncertain === true)
  const custom = customAllergens.filter(item => item.selected).map(item => item.text).join('\n')

  // 3. Vegetarian
  const { veg, vegExtra } = answers

  // 4. Taste intensity, flavours and spiciness
  const [tasteIntensity, setTasteIntensity] = useState<IntensityId | ''>(() => {
    const v = typeof initial.tasteIntensity === 'string' ? initial.tasteIntensity : ''
    return v === 'light' || v === 'balanced' || v === 'bold' ? v : ''
  })
  const [tasteFlavors, setTasteFlavors] = useState<FlavorPreferenceId[]>(() =>
    parseStrings(initial.tasteFlavors).filter((v): v is FlavorPreferenceId =>
      v === 'umami' || v === 'savory' || v === 'tangy' || v === 'sweet'
    )
  )
  const [tasteSpiciness, setTasteSpiciness] = useState<SpicinessId | ''>(() => {
    const v = typeof initial.tasteSpiciness === 'string' ? initial.tasteSpiciness : ''
    return v === 'not_spicy' || v === 'spicy' ? v : ''
  })

  useLayoutEffect(() => {
    const modal = dialog.current!
    const opener = document.activeElement
    modal.showModal()
    modal.querySelector('h1')?.focus({ preventScroll: true })
    return () => {
      modal.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  const activeReligion = religionSpec.religions.find(r => r.id === selectedReligionId)

  function dismiss() {
    // Discard the draft. On first visit, complete with the original, empty profile.
    if (onCancel) onCancel()
    else setSaveFailed(!onComplete(initial))
  }

  function selectSingleReligion(rel: ReligionDefinition) {
    if (selectedReligionId === rel.id) {
      setSelectedReligionId(null)
      setReligionTaboos([])
    } else {
      setSelectedReligionId(rel.id)
      setReligionTaboos(rel.taboos.filter(t => t.defaultChecked).map(t => t.id))
    }
  }

  function toggleListItem<T extends string>(setter: React.Dispatch<React.SetStateAction<T[]>>, item: T) {
    setter(prev => (prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]))
  }

  function addCustomRule(text: string) {
    if (!selectedRules.some(rule => rule.text === text)) setDietary(undefined)
    setCustomRules(rules => addNote(rules, text))
  }

  function clearRules() {
    setDietary(undefined)
    setReligionTaboos([])
    setCustomRules(rules => rules.map(rule => ({ ...rule, selected: false })))
  }

  function addAllergens(text: string) {
    if (!customAllergens.some(item => item.text === text && item.selected)) setAllergy(undefined)
    setCustomAllergens(items => addNote(items, text))
  }

  function submitAll() {
    const allergyObj = Object.fromEntries(selectedAllergens.map(item => [item, 1]))

    const nextDone = { ...done }
    if (ruleCount || answers.avoid.length) nextDone.diet = 'answered'
    if (selectedAllergens.length || custom || allergyUncertain) nextDone.allergy = 'answered'
    if (veg) nextDone.veg = 'answered'
    if (tasteIntensity || tasteFlavors.length || tasteSpiciness || answers.taste.length) nextDone.taste = 'answered'

    const saved = onComplete({
      ...toGuide({ ...profile, answers }).settings,
      done: nextDone,
      religionTaboos,
      other: otherNote,
      allergy: allergyObj,
      allergyUncertain,
      custom,
      customAllergy: custom,
      customSelected: Boolean(custom),
      dietaryInterpretation,
      allergyInterpretation,
      otherSelected: Boolean(otherNote),
      tasteIntensity,
      tasteFlavors,
      tasteSpiciness,
    })
    setSaveFailed(!saved)
  }

  return (
    <dialog className="user-onboarding" ref={dialog} aria-labelledby="onb-title" aria-describedby="onb-subtitle"
      onCancel={event => { event.preventDefault(); dismiss() }}>
      <div className="onb-photo">
        <img src="/images/morning-dim-sum.jpg" alt={zh ? '竹蒸笼里的虾饺和烧卖' : 'Har gow and siu mai in bamboo steamers'} />
        <div>
          <p>{zh ? '寻味当地，' : 'Discover local food.'}<br />{zh ? '自在如家。' : 'Feel at home.'}</p>
          <span>{zh ? '安心探索中国美食。' : 'Explore Chinese cuisine with confidence.'}</span>
        </div>
      </div>

      <div className="onb-panel">
        <header>
          <h1 id="onb-title" tabIndex={-1}>{zh ? '选出你的口味。' : 'Make it yours.'}</h1>
          <p id="onb-subtitle">{zh ? '告诉我们你的饮食偏好，帮你找到喜欢的菜。'
            : "Tell us what you eat, and we'll help you find dishes you'll love."}</p>
          <button type="button" className="onb-close" aria-label={zh ? '关闭' : 'Close'} onClick={dismiss}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="onb-preferences">
          <PreferenceSection id="diet" title={zh ? '饮食与宗教' : 'Dietary & Religious'} icon={Landmark} zh={zh} limit={3}
            choices={religionSpec.religions.map(rel => ({
              id: rel.id, text: zh ? rel.nameZh : rel.nameEn,
              selected: rel === activeReligion, toggle: () => selectSingleReligion(rel),
            }))}>
            {expanded => (activeReligion || customRules.length > 0 || expanded) && <>
              {onCancel && expanded && <div className="onb-extra"><AnswerChoices {...choices} section="diet" /></div>}
              <details className="onb-rules" key={activeReligion?.id} open>
                <summary>
                  {zh ? `饮食禁忌（已选 ${ruleCount} 项）` : `Dietary restrictions · ${ruleCount} selected`}
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <button type="button" className="onb-clear" onClick={clearRules} disabled={!ruleCount}>
                  {zh ? '清除全部' : 'Clear all'}
                </button>
                {activeReligion?.taboos.map(tb => (
                  <label key={tb.id}>
                    <input type="checkbox" checked={religionTaboos.includes(tb.id)}
                      onChange={() => toggleListItem(setReligionTaboos, tb.id)} />
                    <span>
                      {zh ? tb.nameZh : tb.nameEn}
                      {tb.ruleType === 'certification_filter' && tb.certificationRule && (
                        <small>{zh ? tb.certificationRule.noticeZh : tb.certificationRule.noticeEn}</small>
                      )}
                    </span>
                  </label>
                ))}
                {customRules.map(rule => (
                  <label key={rule.text}>
                    <input type="checkbox" checked={rule.selected} onChange={() => {
                      setDietary(undefined)
                      setCustomRules(rules => rules.map(item => item.text === rule.text
                        ? { ...item, selected: !item.selected } : item))
                    }} />
                    <span>{rule.text}</span>
                  </label>
                ))}
                <OtherOption zh={zh} onAdd={addCustomRule} inputLabel={zh ? '其他饮食要求' : 'Other dietary restriction'}
                  placeholder={zh ? '如：不要香菜' : 'e.g. No cilantro'} />
              </details>
            </>}
          </PreferenceSection>
          <DietaryAnalysis inputType="dietary_requirements" text={otherNote} zh={zh}
            value={dietaryInterpretation} onConfirm={setDietary} onBusy={setReviewingDiet} />

          <PreferenceSection id="allergy" title={zh ? '食物过敏' : 'Food Allergies'} icon={ShieldAlert} zh={zh} limit={4}
            choices={standardAllergens.map(item => ({
              id: 'allergen:' + item, text: label(item, zh),
              selected: selectedAllergens.includes(item),
              toggle: () => toggleListItem(setSelectedAllergens, item),
            })).concat(customAllergens.map(item => ({
              id: 'custom:' + item.text, text: item.text, selected: item.selected,
              toggle: () => {
                setAllergy(undefined)
                setCustomAllergens(items => items.map(option => option === item
                  ? { ...option, selected: !option.selected } : option))
              },
            })), {
              id: 'uncertain', text: zh ? '还不确定过敏原' : 'Not sure yet',
              selected: allergyUncertain, toggle: () => setAllergyUncertain(prev => !prev),
            })}>
            <OtherOption zh={zh} onAdd={addAllergens} inputLabel={zh ? '其他过敏原' : 'Other allergens'}
              placeholder={zh ? '如：芒果、荞麦' : 'e.g. Mango, buckwheat'} />
          </PreferenceSection>
          <DietaryAnalysis inputType="allergens" text={custom} zh={zh}
            value={allergyInterpretation} onConfirm={setAllergy} onBusy={setReviewingAllergy} />

          <PreferenceSection id="veg" title={zh ? '素食偏好' : 'Plant-based Diet'} icon={Leaf} zh={zh} limit={3}
            summary={vegExtra.map(item => label(item, zh)).join(' · ')}
            choices={(onCancel ? [...VEG_OPTS, { id: '自定义', en: 'Custom', zh: '自定义' }] : VEG_OPTS).map(opt => ({
              id: opt.id, text: opt[lang], selected: veg === opt.id,
              toggle: () => {
                const next = veg === opt.id ? '' : opt.id
                setAnswers({ ...answers, veg: next, vegAvoid: next === '自定义' ? answers.vegAvoid : [], vegExtra: next ? vegExtra : [] })
              },
            }))}>
            {veg === '自定义' && onCancel && <AnswerChoices {...choices} section="vegAvoid" />}
            <fieldset>
              <legend>{zh ? '额外要求（选填）' : 'Additional requirements (optional)'}</legend>
              <div className="onb-chips">
                {VEG_EXTRA_OPTS.map(opt => (
                  <Chip key={opt} text={label(opt, zh)} selected={vegExtra.includes(opt)}
                    toggle={() => setAnswers({ ...answers, vegExtra: vegExtra.includes(opt)
                      ? vegExtra.filter(item => item !== opt) : [...vegExtra, opt] })} />
                ))}
              </div>
            </fieldset>
          </PreferenceSection>

          <PreferenceSection id="taste" title={zh ? '口味偏好' : 'Taste Preferences'} icon={Utensils} zh={zh} limit={4}
            summary={[
              INTENSITY_OPTS.find(opt => opt.id === tasteIntensity)?.[lang],
              SPICINESS_OPTS.find(opt => opt.id === tasteSpiciness)?.[lang],
            ].filter(Boolean).join(' · ')}
            choices={FLAVOR_OPTS.map(opt => ({
              id: opt.id, text: opt[lang], tip: zh ? opt.tipZh : opt.tipEn,
              selected: tasteFlavors.includes(opt.id), toggle: () => toggleListItem(setTasteFlavors, opt.id),
            }))}>
            <fieldset>
              <legend>{zh ? '口味轻重' : 'Intensity'}</legend>
              <div className="onb-chips">
                {INTENSITY_OPTS.map(opt => (
                  <Chip key={opt.id} text={opt[lang]} tip={zh ? opt.tipZh : opt.tipEn}
                    selected={tasteIntensity === opt.id}
                    toggle={() => setTasteIntensity(prev => prev === opt.id ? '' : opt.id)} />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>{zh ? '辣度' : 'Spiciness'}</legend>
              <div className="onb-chips">
                {SPICINESS_OPTS.map(opt => (
                  <Chip key={opt.id} text={opt[lang]} selected={tasteSpiciness === opt.id}
                    toggle={() => setTasteSpiciness(prev => prev === opt.id ? '' : opt.id)} />
                ))}
              </div>
            </fieldset>
            {onCancel && <AnswerChoices {...choices} section="taste" />}
          </PreferenceSection>
        </div>

        {saveFailed && <p role="alert">{zh ? '请检查你的选择后重试。' : 'Please check your answers and try again.'}</p>}
        <footer>
          <button type="button" className="onb-skip" onClick={dismiss}>
            {onCancel ? (zh ? '取消' : 'Cancel') : (zh ? '暂时跳过' : 'Skip for now')}
          </button>
          <button type="button" className="onb-submit" disabled={reviewingDiet || reviewingAllergy} onClick={submitAll}>
            {onCancel ? (zh ? '保存修改' : 'Save changes') : (zh ? '探索美食' : 'Explore dishes')}
            <ArrowRight size={19} aria-hidden="true" />
          </button>
        </footer>
      </div>
    </dialog>
  )
}
