import { blank, editableAllergies } from './guide'
import { useLayoutEffect, useRef, useState } from 'react'
import { Camera, Check, Info, X } from 'lucide-react'
import type { FlavorPreferenceId, IntensityId, ReligionDefinition, ReligionFiltersSpec, SpicinessId } from '../api/catalogApi'
import religionFiltersRaw from '../data/religionFilters.json'
import { avatars, buildProfile, normalizeAnswers, sections, strings } from './document.js'
import type { Profile } from './guide'
import { DietaryAnalysis } from '../ai/DietaryAnalysis'
import { countryList, countryName } from './options'
import { AnswerChoices } from './AnswerChoices'

const religionSpec = religionFiltersRaw as ReligionFiltersSpec

const INTENSITY_LIST: { id: IntensityId; zh: string; en: string }[] = [
  { id: 'light', zh: '清淡', en: 'Light' },
  { id: 'balanced', zh: '适中', en: 'Balanced' },
  { id: 'bold', zh: '浓重', en: 'Bold' },
]
const FLAVOR_LIST: { id: FlavorPreferenceId; zh: string; en: string }[] = [
  { id: 'umami', zh: '鲜香', en: 'Umami' },
  { id: 'savory', zh: '咸香', en: 'Savory' },
  { id: 'tangy', zh: '酸爽', en: 'Tangy' },
  { id: 'sweet', zh: '偏甜', en: 'Sweet' },
]
const SPICINESS_LIST: { id: SpicinessId; zh: string; en: string }[] = [
  { id: 'not_spicy', zh: '不辣', en: 'Not Spicy' },
  { id: 'spicy', zh: '有辣', en: 'Spicy' },
]

function inferRel(tabooIds: string[]): string | null {
  for (const r of religionSpec.religions) {
    const ids = new Set(r.taboos.map(t => t.id))
    if (tabooIds.some(id => ids.has(id))) return r.id
  }
  return null
}

export type Section = typeof sections[number]
export type Panel = Exclude<Section, 'veg'> | 'basic' | 'reset'
export const titles = (zh: boolean) => ({
  basic: zh ? '编辑个人资料' : 'Edit profile',
  diet: zh ? '饮食要求与信仰' : 'Dietary requirements & religion',
  allergy: zh ? '过敏原' : 'Allergies',
  taste: zh ? '个人偏好' : 'Preferences',
  reset: zh ? '重置饮食偏好？' : 'Reset dietary preferences?',
})

async function readAvatar(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) throw Error()
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 180
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 180, 180)
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 180, 180)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.86)
}

type Props = {
  panel: Panel
  profile: Profile
  close: () => void
  save: (p: Profile) => void
}
export function Editor({ panel, profile, close, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [info, changeInfo] = useState(profile.basicInfo)
  const [a, set] = useState(() => panel === 'allergy' ? editableAllergies(profile.answers) : profile.answers)
  const [selectedRelId, setSelectedRelId] = useState<string | null>(() => inferRel(profile.answers.religionTaboos ?? []))
  const [reviewing, setReviewing] = useState(false)
  const [reading, setReading] = useState(false)
  const [invalidImage, setInvalidImage] = useState(false)
  const zh = info.language === 'zh-CN'
  const t = (en: string, cn: string) => zh ? cn : en
  const reset = panel === 'reset'
  useLayoutEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  function commit() {
    if (reviewing) return
    if (reset) return save(blank(info))
    const answers = { ...a }
    if (panel !== 'basic') answers.completed = strings([...a.completed, panel])
    if (panel === 'diet' && a.veg) answers.completed = strings([...answers.completed, 'veg'])
    save(buildProfile(info, answers))
  }

  const choices = { zh, answers: a, initial: profile.answers, set }

  return <dialog className={'profile-modal' + (panel === 'diet' ? ' wide-modal' : '')} ref={dialog} aria-labelledby="edit-title"
    aria-describedby={reset ? 'reset-description' : undefined} onCancel={close}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <form onSubmit={e => { e.preventDefault(); commit() }}>
      <div className="edit-top">
        <h2 id="edit-title">{titles(zh)[panel]}</h2>
        <button type="button" aria-label={t('Close', '关闭')} onClick={close}><X size={20} /></button>
      </div>
      <div className="edit-body">
        {panel === 'basic' && <>
          <div className="avatar-options">
            {avatars.map((src, i) => <button type="button" key={src} aria-pressed={info.avatar === src}
              aria-label={t('Avatar ', '头像 ') + (i + 1)}
              onClick={() => { changeInfo({ ...info, avatar: src }); setInvalidImage(false) }}>
              <img src={src} alt="" />
            </button>)}
            <label className="upload">
              {info.avatar.startsWith('data:') ? <img src={info.avatar} alt="" /> : <Camera size={21} />}
              <input type="file" aria-label={t('Upload photo', '上传头像')} accept="image/png,image/jpeg,image/webp"
                onChange={async e => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setReading(true)
                  setInvalidImage(false)
                  try {
                    const avatar = await readAvatar(file)
                    changeInfo(prev => ({ ...prev, avatar }))
                  } catch { setInvalidImage(true) }
                  finally { setReading(false) }
                }} />
            </label>
          </div>
          {invalidImage && <p role="alert">{t('Choose a JPG, PNG or WebP up to 10 MB.', '请选择 10 MB 以内的 JPG、PNG 或 WebP。')}</p>}
          <label className="profile-field">{t('Display name', '昵称')}
            <input autoComplete="nickname" value={info.name} maxLength={48} placeholder={t('My profile', '我的画像')}
              onChange={e => changeInfo({ ...info, name: e.target.value })} />
          </label>
          <label className="profile-field">{t('Home country or region', '国家或地区')}
            <select value={info.country} onChange={e => changeInfo({ ...info, country: e.target.value })}>
              <option value="">{t('Not set', '暂不设置')}</option>
              {countryList.map(id => ({ id, name: countryName(id, zh) })).sort((a, b) => a.name.localeCompare(b.name, info.language))
                .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </>}
        {panel === 'diet' && (() => {
          const activeRel: ReligionDefinition | undefined = selectedRelId
            ? religionSpec.religions.find(r => r.id === selectedRelId)
            : undefined
          return <>
            <div className="religion-two-level">
              <div className="religion-level1" role="radiogroup">
                {religionSpec.religions.map(rel => {
                  const isSel = selectedRelId === rel.id
                  const cnt = isSel ? rel.taboos.filter(tb => (a.religionTaboos ?? []).includes(tb.id)).length : 0
                  return (
                    <button
                      type="button"
                      key={rel.id}
                      role="radio"
                      aria-checked={isSel}
                      aria-selected={isSel}
                      className={'religion-l1-btn' + (isSel ? ' has-active' : '')}
                      onClick={() => {
                        if (isSel) {
                          setSelectedRelId(null)
                          set(normalizeAnswers({ ...a, religionTaboos: [] }))
                        } else {
                          setSelectedRelId(rel.id)
                          set(normalizeAnswers({ ...a, religionTaboos: rel.taboos.filter(tb => tb.defaultChecked).map(tb => tb.id) }))
                        }
                      }}
                    >
                      <span>{zh ? rel.nameZh : rel.nameEn}</span>
                      {isSel && cnt > 0 && <span className="religion-l1-count">{cnt}</span>}
                    </button>
                  )
                })}
              </div>
              <div className="religion-level2">
                {activeRel ? (
                  <div className="religion-taboo-list">
                    {activeRel.taboos.map(tb => {
                      const checked = (a.religionTaboos ?? []).includes(tb.id)
                      return (
                        <div key={tb.id} className="religion-taboo-item">
                          <label>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const prev = a.religionTaboos ?? []
                                const next = checked ? prev.filter(x => x !== tb.id) : [...prev, tb.id]
                                set(normalizeAnswers({ ...a, religionTaboos: next }))
                              }}
                            />
                            <span className="religion-taboo-copy">
                              <span className="religion-taboo-title">{zh ? tb.nameZh : tb.nameEn}</span>
                            </span>
                          </label>
                          {tb.ruleType === 'certification_filter' && tb.certificationRule && (
                            <p className="religion-cert-notice">
                              <Info size={13} aria-hidden="true" />
                              <span>{zh ? tb.certificationRule.noticeZh : tb.certificationRule.noticeEn}</span>
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="religion-empty-l2">
                    <p>{t('No religion selected. Pick one on the left.', '当前未选择宗教，点击左侧宗教可勾选具体禁忌。')}</p>
                  </div>
                )}
              </div>
            </div>
            <AnswerChoices {...choices} section="diet" />
            <label className="profile-field">{t('Other requirements', '其他要求')}
              <textarea rows={2} data-custom-input="other" value={a.other}
                placeholder={t('e.g. Please put the sauce on the side.', '如：请将酱汁单独盛放。')}
                onChange={e => set({ ...a, other: e.target.value, dietaryInterpretation: undefined })} />
            </label>
            <DietaryAnalysis zh={zh} inputType="dietary_requirements" text={a.other} value={a.dietaryInterpretation}
              onConfirm={dietaryInterpretation => set({ ...a, dietaryInterpretation })} onBusy={setReviewing} />
          </>
        })()}
        {panel === 'allergy' && <>
          <AnswerChoices {...choices} section="allergy" />
          <label className="profile-field">{t('Other allergens', '其他过敏原')}
            <textarea data-custom-input="custom" value={a.customAllergy ?? ''} rows={2}
              placeholder={t('e.g. Mango, buckwheat', '如：芒果、荞麦')}
              onChange={e => set({ ...a, customAllergy: e.target.value, allergyInterpretation: undefined })} />
          </label>
          <DietaryAnalysis zh={zh} inputType="allergens" text={a.customAllergy ?? ''} value={a.allergyInterpretation}
            onConfirm={allergyInterpretation => set({ ...a, allergyInterpretation })} onBusy={setReviewing} />
          <label className="profile-check"><input type="checkbox" checked={a.allergyUncertain}
            onChange={e => set({ ...a, allergyUncertain: e.target.checked })} />{t('Not sure yet', '还不确定')}</label>
          {(a.allergy.length > 0 || a.customAllergy?.trim() || a.allergyUncertain) && (
            <button type="button" className="clear-filters" onClick={() => {
              set(normalizeAnswers({ ...a, allergy: [], customAllergy: '', allergyInterpretation: undefined, allergyUncertain: false }))
            }}>{t('Clear all allergies', '全部取消选择')}</button>
          )}
        </>}
        {panel === 'diet' && <>
          <fieldset className="pick-field">
            <legend>{t('Vegetarian diet (single, tap again to clear)', '素食流派（单选，再次点击取消）')}</legend>
            <div className="pick-list">
              {[
                { id: '纯素', zh: '纯素 (Vegan)', en: 'Vegan' },
                { id: '蛋奶素', zh: '蛋奶素', en: 'Lacto-ovo vegetarian' },
                { id: '奶素', zh: '奶素（印度奶素）', en: 'Lacto vegetarian' },
                { id: '自定义', zh: '自定义', en: 'Custom' },
                { id: '蛋素', zh: '蛋素', en: 'Ovo vegetarian' },
              ].map(opt => {
                const selected = a.veg === opt.id
                return (
                  <button
                    type="button"
                    key={opt.id}
                    aria-pressed={selected}
                    onClick={() => set(normalizeAnswers({
                      ...a,
                      veg: selected ? '' : opt.id,
                      vegExtra: selected ? [] : a.vegExtra,
                    }))}
                  >
                    {selected && <Check size={15} />}{zh ? opt.zh : opt.en}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <AnswerChoices {...choices} section="veg" />
          {(a.veg || a.vegExtra.length > 0) && (
            <button type="button" className="clear-filters" onClick={() => set(normalizeAnswers({ ...a, veg: '', vegAvoid: [], vegExtra: [] }))}>
              {t('Clear vegetarian filter', '全部取消选择')}
            </button>
          )}
        </>}
        {panel === 'taste' && <>
          <fieldset className="pick-field">
            <legend>{t('1. Intensity (Single)', '① 口味轻重（单选）')}</legend>
            <div className="pick-list">
              {INTENSITY_LIST.map(opt => {
                const selected = a.tasteIntensity === opt.id
                return (
                  <button
                    type="button"
                    key={opt.id}
                    aria-pressed={selected}
                    onClick={() => set(normalizeAnswers({ ...a, tasteIntensity: selected ? '' : opt.id }))}
                  >
                    {selected && <Check size={15} />}{zh ? opt.zh : opt.en}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <fieldset className="pick-field">
            <legend>{t('2. Flavour preferences (Multi)', '② 风味偏好（多选）')}</legend>
            <div className="pick-list">
              {FLAVOR_LIST.map(opt => {
                const curr = a.tasteFlavors ?? []
                const selected = curr.includes(opt.id)
                return (
                  <button
                    type="button"
                    key={opt.id}
                    aria-pressed={selected}
                    onClick={() => set(normalizeAnswers({
                      ...a,
                      tasteFlavors: selected ? curr.filter(x => x !== opt.id) : [...curr, opt.id],
                    }))}
                  >
                    {selected && <Check size={15} />}{zh ? opt.zh : opt.en}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <fieldset className="pick-field">
            <legend>{t('3. Spiciness (Single)', '③ 辣度（单选）')}</legend>
            <div className="pick-list">
              {SPICINESS_LIST.map(opt => {
                const selected = a.tasteSpiciness === opt.id
                return (
                  <button
                    type="button"
                    key={opt.id}
                    aria-pressed={selected}
                    onClick={() => set(normalizeAnswers({ ...a, tasteSpiciness: selected ? '' : opt.id }))}
                  >
                    {selected && <Check size={15} />}{zh ? opt.zh : opt.en}
                  </button>
                )
              })}
            </div>
          </fieldset>
          {(a.tasteIntensity || (a.tasteFlavors?.length ?? 0) > 0 || a.tasteSpiciness) && (
            <button
              type="button"
              className="clear-filters"
              onClick={() => set(normalizeAnswers({ ...a, tasteIntensity: '', tasteFlavors: [], tasteSpiciness: '' }))}
            >
              {t('Clear all preferences', '全部取消选择')}
            </button>
          )}
          <AnswerChoices {...choices} section="taste" />
        </>}
        {reset && <p id="reset-description">{t(
          'This will clear your dietary restrictions, allergies, taste preferences and familiar cuisines.',
          '这将清除你的饮食限制、过敏原、口味偏好和熟悉的菜系。'
        )}</p>}
      </div>
      <div className="edit-actions">
        <button type="button" onClick={close}>{t('Cancel', '取消')}</button>
        <button className={reset ? 'danger' : ''} disabled={reading || reviewing} type="submit">
          {reset ? t('Reset preferences', '重置偏好') : t('Save changes', '保存修改')}
        </button>
      </div>
    </form>
  </dialog>
}
