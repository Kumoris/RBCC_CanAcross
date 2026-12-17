import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Info, Landmark, Leaf, NutOff, Sparkles } from 'lucide-react'
import type { FlavorPreferenceId, IntensityId, ReligionDefinition, ReligionFiltersSpec, SpicinessId } from '../api/catalogApi'
import religionFiltersRaw from '../data/religionFilters.json'
import { standardAllergens } from '../profile/guide'
import { label } from '../profile/options'
import type { Settings } from './settings.js'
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

type SectionKey = 'diet' | 'allergy' | 'veg' | 'taste'

interface Props {
  initial: Settings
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

export function Onboarding({ initial, zh = false, onComplete, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [active, setActive] = useState<SectionKey | null>(null)
  const [done, setDone] = useState<Record<string, string>>(() => {
    const d = initial.done
    return d && typeof d === 'object' ? { ...(d as Record<string, string>) } : {}
  })

  // 1. Religion (single-select Level 1 -> flat editable Level 2 taboos)
  const [religionTaboos, setReligionTaboos] = useState<string[]>(() => parseStrings(initial.religionTaboos))
  const [selectedReligionId, setSelectedReligionId] = useState<string | null>(() =>
    inferReligionFromTaboos(parseStrings(initial.religionTaboos))
  )
  const [otherNote, setOtherNote] = useState<string>(() => (typeof initial.other === 'string' ? initial.other : ''))

  // 2. Allergies
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>(() => {
    const a = initial.allergy
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      return Object.entries(a as Record<string, number>)
        .filter(([, v]) => v === 1)
        .map(([k]) => k)
    }
    return parseStrings(a)
  })
  const [customAllergensText, setCustomAllergensText] = useState<string>(() =>
    typeof initial.custom === 'string' ? initial.custom : ''
  )
  const [allergyUncertain, setAllergyUncertain] = useState<boolean>(() => initial.allergyUncertain === true)

  // 3. Vegetarian
  const [veg, setVeg] = useState<string>(() => (typeof initial.veg === 'string' ? initial.veg : ''))
  const [vegAvoid, setVegAvoid] = useState<string[]>(() => parseStrings(initial.vegAvoid))
  const [vegExtra, setVegExtra] = useState<string[]>(() => parseStrings(initial.vegExtra))

  // 4. New 3-Axis Taste Preferences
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

  useEffect(() => {
    const modal = dialog.current
    if (!modal) return
    if (!modal.open) modal.showModal()
    return () => { if (modal.open) modal.close() }
  }, [])

  const activeReligion: ReligionDefinition | undefined = selectedReligionId
    ? religionSpec.religions.find(r => r.id === selectedReligionId)
    : undefined

  const tabooLabelMap = useMemo(() => {
    const m = new Map<string, { zh: string; en: string }>()
    for (const r of religionSpec.religions) {
      for (const tb of r.taboos) m.set(tb.id, { zh: tb.nameZh, en: tb.nameEn })
    }
    return m
  }, [])

  function selectSingleReligion(rel: ReligionDefinition) {
    if (selectedReligionId === rel.id) {
      setSelectedReligionId(null)
      setReligionTaboos([])
    } else {
      setSelectedReligionId(rel.id)
      setReligionTaboos(rel.taboos.filter(t => t.defaultChecked).map(t => t.id))
    }
  }

  function toggleTaboo(id: string) {
    setReligionTaboos(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  function toggleListItem<T extends string>(setter: React.Dispatch<React.SetStateAction<T[]>>, item: T) {
    setter(prev => (prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]))
  }

  function finishSection() {
    if (active) {
      setDone(prev => ({ ...prev, [active]: 'answered' }))
      setActive(null)
    }
  }

  function submitAll() {
    const customNames = customAllergensText
      .split(/[,，、;；\n]/)
      .map(s => s.trim())
      .filter(Boolean)
    const allAllergens = [...new Set([...selectedAllergens.filter(x => standardAllergens.includes(x)), ...customNames])]
    const allergyObj: Record<string, number> = {}
    for (const a of allAllergens) allergyObj[a] = 1

    const nextDone = { ...done }
    if (religionTaboos.length || otherNote.trim()) nextDone.diet = 'answered'
    if (allAllergens.length || allergyUncertain) nextDone.allergy = 'answered'
    if (veg) nextDone.veg = 'answered'
    if (tasteIntensity || tasteFlavors.length || tasteSpiciness) nextDone.taste = 'answered'

    onComplete({
      done: nextDone,
      avoid: [],
      religionTaboos,
      porkDetails: [],
      seaDetails: [],
      other: otherNote.trim(),
      allergy: allergyObj,
      allergyUncertain,
      custom: customNames.join('、'),
      customSelected: customNames.length > 0,
      otherSelected: Boolean(otherNote.trim()),
      veg,
      vegAvoid: veg === '自定义' ? vegAvoid : [],
      vegExtra: veg && veg !== '非素食' ? vegExtra : [],
      taste: [],
      familiar: [],
      customFamiliar: '',
      flavor: [],
      tasteIntensity,
      tasteFlavors,
      tasteSpiciness,
    })
  }

  function sectionSummary(key: SectionKey) {
    if (key === 'diet') {
      if (religionTaboos.length) {
        return religionTaboos.slice(0, 2).map(id => {
          const info = tabooLabelMap.get(id)
          return info ? (zh ? info.zh : info.en) : id
        }).join(zh ? '、' : ', ') + (religionTaboos.length > 2 ? ` +${religionTaboos.length - 2}` : '')
      }
      return done.diet ? (zh ? '已设置' : 'Completed') : (zh ? '7 大宗教单选与细分禁忌' : '7 major religions & custom taboos')
    }
    if (key === 'allergy') {
      if (selectedAllergens.length) {
        return selectedAllergens.slice(0, 3).map(v => label(v, zh)).join(zh ? '、' : ', ')
      }
      return allergyUncertain ? (zh ? '还不确定' : 'Not sure yet') : (zh ? '选择常见过敏原' : 'Select food allergies')
    }
    if (key === 'veg') {
      return veg ? label(veg, zh) : (zh ? '纯素 / 蛋奶素 / 奶素 / 蛋素' : 'Vegan, lacto-ovo, lacto, ovo')
    }
    const tasteParts = [
      tasteIntensity && INTENSITY_OPTS.find(o => o.id === tasteIntensity)?.[zh ? 'zh' : 'en'],
      ...tasteFlavors.map(f => FLAVOR_OPTS.find(o => o.id === f)?.[zh ? 'zh' : 'en']),
      tasteSpiciness && SPICINESS_OPTS.find(o => o.id === tasteSpiciness)?.[zh ? 'zh' : 'en'],
    ].filter(Boolean)
    return tasteParts.length
      ? tasteParts.join(' · ')
      : (zh ? '口味轻重 · 风味偏好 · 辣度' : 'Intensity · Flavour · Spiciness')
  }

  const sections: { key: SectionKey; zh: string; en: string; Icon: typeof Landmark }[] = [
    { key: 'diet', zh: '宗教信仰', en: 'Religion', Icon: Landmark },
    { key: 'veg', zh: '素食', en: 'Vegetarian', Icon: Leaf },
    { key: 'allergy', zh: '过敏原', en: 'Allergies', Icon: NutOff },
    { key: 'taste', zh: '个人偏好', en: 'Preferences', Icon: Sparkles },
  ]

  const activeTitle = active
    ? sections.find(s => s.key === active)?.[zh ? 'zh' : 'en']
    : (zh ? '设置你的广州饮食偏好' : 'What do you like to eat?')

  return (
    <dialog
      className="user-onboarding"
      ref={dialog}
      aria-labelledby="step-title"
      onCancel={event => { event.preventDefault(); onCancel?.() }}
    >
      <div className="setup-shade">
        <section className="setup-window">
          <div className="window-body">
            <h1 id="step-title">{activeTitle}</h1>

            {!active && <>
              <p className="window-subtitle">
                {zh
                  ? '可按需选择任意板块（保存后自动同步至主页筛选器），也可直接进入探索。'
                  : 'Choose what matters to you (syncs directly to homepage filters), or jump straight to exploring.'}
              </p>
              <div className="pick-grid">
                {sections.map(({ key, zh: zTitle, en: eTitle, Icon }) => {
                  const isDone = Boolean(done[key]) ||
                    (key === 'diet' && religionTaboos.length > 0) ||
                    (key === 'allergy' && (selectedAllergens.length > 0 || allergyUncertain)) ||
                    (key === 'veg' && Boolean(veg)) ||
                    (key === 'taste' && Boolean(tasteIntensity || tasteFlavors.length || tasteSpiciness))
                  return (
                    <button
                      type="button"
                      key={key}
                      className={'pick section-card' + (isDone ? ' completed' : '')}
                      onClick={() => setActive(key)}
                    >
                      <Icon className="section-icon" size={22} aria-hidden="true" />
                      <span>
                        <strong>{zh ? zTitle : eTitle}</strong>
                        <small>{sectionSummary(key)}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            </>}

            {/* Section 1: 7 Major Religions (Single-Select Level 1 -> Editable Level 2 Taboos) */}
            {active === 'diet' && (
              <div className="onb-section">
                <p className="hint">
                  {zh
                    ? '一级单选一种宗教（再次点击可取消），系统自动勾选默认禁忌，二级可自由勾选或取消任意条目。'
                    : 'Select one religion (click again to clear) to load default taboos, then freely edit any item below.'}
                </p>
                <div className="religion-two-level onb-religion">
                  <div className="religion-level1" role="radiogroup">
                    {religionSpec.religions.map(rel => {
                      const isSel = selectedReligionId === rel.id
                      const cnt = isSel ? rel.taboos.filter(t => religionTaboos.includes(t.id)).length : 0
                      return (
                        <button
                          type="button"
                          key={rel.id}
                          role="radio"
                          aria-checked={isSel}
                          aria-selected={isSel}
                          className={'religion-l1-btn' + (isSel ? ' has-active' : '')}
                          onClick={() => selectSingleReligion(rel)}
                        >
                          <span>{zh ? rel.nameZh : rel.nameEn}</span>
                          {isSel && cnt > 0 && <span className="religion-l1-count">{cnt}</span>}
                        </button>
                      )
                    })}
                  </div>

                  <div className="religion-level2">
                    {activeReligion ? <>
                      <div className="religion-l2-head">
                        <strong>{zh ? activeReligion.nameZh : activeReligion.nameEn}</strong>
                        {religionTaboos.length > 0 && (
                          <button type="button" className="clear-filters" onClick={() => setReligionTaboos([])}>
                            {zh ? '取消全部勾选' : 'Uncheck all'}
                          </button>
                        )}
                      </div>
                      <div className="religion-taboo-list">
                        {activeReligion.taboos.map(tb => (
                          <div key={tb.id} className="religion-taboo-item">
                            <label>
                              <input
                                type="checkbox"
                                checked={religionTaboos.includes(tb.id)}
                                onChange={() => toggleTaboo(tb.id)}
                              />
                              <span className="religion-taboo-copy">
                                <span className="religion-taboo-title">{zh ? tb.nameZh : tb.nameEn}</span>
                                <span className="religion-taboo-desc">{zh ? tb.descriptionZh : tb.descriptionEn}</span>
                              </span>
                            </label>
                            {tb.ruleType === 'certification_filter' && tb.certificationRule && (
                              <p className="religion-cert-notice">
                                <Info size={13} aria-hidden="true" />
                                <span>{zh ? tb.certificationRule.noticeZh : tb.certificationRule.noticeEn}</span>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </> : (
                      <div className="religion-empty-l2">
                        <p>{zh ? '未选择宗教（不限）。' : 'No religion selected.'}</p>
                        <p>{zh ? '点击左侧任意宗教即可展开对应禁忌清单。' : 'Select a religion on the left to view its taboo checklist.'}</p>
                      </div>
                    )}
                  </div>
                </div>

                <label className="onb-field">
                  <span>{zh ? '其他补充要求（选填）' : 'Other dietary notes (optional)'}</span>
                  <textarea
                    rows={2}
                    value={otherNote}
                    onChange={e => setOtherNote(e.target.value)}
                    placeholder={zh ? '如：不吃内脏、不要香菜…' : 'e.g. No offal, no cilantro…'}
                  />
                </label>
              </div>
            )}

            {/* Section 2: Food Allergies */}
            {active === 'allergy' && (
              <div className="onb-section">
                <p className="hint">{zh ? '可多选，再次点击即可取消勾选。' : 'Select all that apply; tap again to deselect.'}</p>
                <div className="pick-grid">
                  {standardAllergens.map(item => {
                    const chosen = selectedAllergens.includes(item)
                    return (
                      <button
                        type="button"
                        key={item}
                        className={'pick' + (chosen ? ' chosen' : '')}
                        aria-pressed={chosen}
                        onClick={() => toggleListItem(setSelectedAllergens, item)}
                      >
                        <strong>{label(item, zh)}</strong>
                        <b>{chosen ? <Check size={16} /> : '+'}</b>
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    className={'pick' + (allergyUncertain ? ' chosen' : '')}
                    aria-pressed={allergyUncertain}
                    onClick={() => setAllergyUncertain(prev => !prev)}
                  >
                    <strong>{zh ? '还不确定过敏原' : 'Not sure yet'}</strong>
                    <b>{allergyUncertain ? <Check size={16} /> : '+'}</b>
                  </button>
                </div>
                <label className="onb-field">
                  <span>{zh ? '其他过敏原（选填，逗号分隔）' : 'Other allergens (comma-separated)'}</span>
                  <input
                    value={customAllergensText}
                    onChange={e => setCustomAllergensText(e.target.value)}
                    placeholder={zh ? '如：芒果、荞麦' : 'e.g. mango, buckwheat'}
                  />
                </label>
              </div>
            )}

            {/* Section 3: Vegetarian Preferences (Synced 1-to-1 with Homepage Filter) */}
            {active === 'veg' && (
              <div className="onb-section">
                <p className="hint">{zh ? '单选素食流派（再次点击可取消选择），与主页「素食」筛选器完全一致。' : 'Select one vegetarian diet (tap again to clear), synced with homepage filter.'}</p>
                <div className="pick-grid">
                  {VEG_OPTS.map(opt => {
                    const chosen = veg === opt.id
                    return (
                      <button
                        type="button"
                        key={opt.id}
                        className={'pick' + (chosen ? ' chosen' : '')}
                        aria-pressed={chosen}
                        onClick={() => {
                          const next = chosen ? '' : opt.id
                          setVeg(next)
                          if (!next) setVegExtra([])
                        }}
                      >
                        <strong>{zh ? opt.zh : opt.en}</strong>
                        <b>{chosen ? <Check size={16} /> : '+'}</b>
                      </button>
                    )
                  })}
                </div>

                <div className="onb-subblock">
                  <h3>{zh ? '额外要求（可多选 / 取消）' : 'Additional requirements (optional)'}</h3>
                  <div className="pick-grid">
                    {VEG_EXTRA_OPTS.map(opt => {
                      const chosen = vegExtra.includes(opt)
                      return (
                        <button
                          type="button"
                          key={opt}
                          className={'pick' + (chosen ? ' chosen' : '')}
                          aria-pressed={chosen}
                          onClick={() => toggleListItem(setVegExtra, opt)}
                        >
                          <strong>{label(opt, zh)}</strong>
                          <b>{chosen ? <Check size={16} /> : '+'}</b>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Section 4: New 3-Axis Taste System */}
            {active === 'taste' && (
              <div className="onb-section">
                <p className="hint">
                  {zh
                    ? '按三轴口味体系选择个人偏好（所有选项再次点击均可取消），保存后将自动同步至主页「个人偏好」筛选器。'
                    : 'Choose your taste preferences (tap any active option again to clear); syncs straight to homepage filters.'}
                </p>

                <div className="onb-subblock">
                  <h3>{zh ? '① 口味轻重（单选）' : '1. Intensity (Single select)'}</h3>
                  <div className="pick-grid">
                    {INTENSITY_OPTS.map(opt => {
                      const chosen = tasteIntensity === opt.id
                      return (
                        <button
                          type="button"
                          key={opt.id}
                          className={'pick' + (chosen ? ' chosen' : '')}
                          aria-pressed={chosen}
                          onClick={() => setTasteIntensity(prev => (prev === opt.id ? '' : opt.id))}
                        >
                          <span>
                            <strong>{zh ? opt.zh : opt.en}</strong>
                            <small>{zh ? opt.tipZh : opt.tipEn}</small>
                          </span>
                          <b>{chosen ? <Check size={16} /> : '+'}</b>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="onb-subblock">
                  <h3>{zh ? '② 风味偏好（多选）' : '2. Flavour preferences (Multi-select)'}</h3>
                  <div className="pick-grid">
                    {FLAVOR_OPTS.map(opt => {
                      const chosen = tasteFlavors.includes(opt.id)
                      return (
                        <button
                          type="button"
                          key={opt.id}
                          className={'pick' + (chosen ? ' chosen' : '')}
                          aria-pressed={chosen}
                          onClick={() => toggleListItem(setTasteFlavors, opt.id)}
                        >
                          <span>
                            <strong>{zh ? opt.zh : opt.en}</strong>
                            <small>{zh ? opt.tipZh : opt.tipEn}</small>
                          </span>
                          <b>{chosen ? <Check size={16} /> : '+'}</b>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="onb-subblock">
                  <h3>{zh ? '③ 辣度（单选）' : '3. Spiciness (Single select)'}</h3>
                  <div className="pick-grid">
                    {SPICINESS_OPTS.map(opt => {
                      const chosen = tasteSpiciness === opt.id
                      return (
                        <button
                          type="button"
                          key={opt.id}
                          className={'pick' + (chosen ? ' chosen' : '')}
                          aria-pressed={chosen}
                          onClick={() => setTasteSpiciness(prev => (prev === opt.id ? '' : opt.id))}
                        >
                          <strong>{zh ? opt.zh : opt.en}</strong>
                          <b>{chosen ? <Check size={16} /> : '+'}</b>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <footer>
            <button
              type="button"
              disabled={!active && !onCancel}
              onClick={() => {
                if (active) setActive(null)
                else onCancel?.()
              }}
            >
              ← {active ? (zh ? '返回总览' : 'Back to overview') : (zh ? '取消' : 'Cancel')}
            </button>
            <button
              type="button"
              className="next"
              onClick={() => (active ? finishSection() : submitAll())}
            >
              {active ? (zh ? '完成本项' : 'Done section') : (zh ? '开始探索广州美食' : 'Explore dishes')} <span>↗</span>
            </button>
          </footer>
        </section>
      </div>
    </dialog>
  )
}
