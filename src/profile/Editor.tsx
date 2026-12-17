import { useEffect, useRef, useState } from 'react'
import { Camera, Check, X } from 'lucide-react'
import { avatars, buildProfile, normalizeAnswers, sections, strings } from './document.js'
import { standardAllergens, type Profile } from './guide'
import { countryList, countryName, label, options } from './options'

export type Section = typeof sections[number]
export type Panel = Section | 'basic' | 'reset'
export const titles = (zh: boolean) => ({
  basic: zh ? '编辑个人资料' : 'Edit profile',
  diet: zh ? '饮食要求与忌口' : 'Dietary requirements',
  allergy: zh ? '食物过敏' : 'Food allergies',
  veg: zh ? '素食习惯' : 'Vegetarian preferences',
  taste: zh ? '口味偏好' : 'Taste preferences',
  reset: zh ? '重置个人画像？' : 'Reset your profile?',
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

type Props = { panel: Panel; profile: Profile; close: () => void; save: (p: Profile | null) => void }
export function Editor({ panel, profile, close, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [info, changeInfo] = useState(profile.basicInfo)
  const [a, set] = useState(profile.answers)
  const [otherAllergens, setOther] = useState(a.allergy.filter(name => !standardAllergens.includes(name)).join(', '))
  const [reading, setReading] = useState(false)
  const [invalidImage, setInvalidImage] = useState(false)
  const zh = info.language === 'zh-CN'
  const t = (en: string, cn: string) => zh ? cn : en
  const reset = panel === 'reset'
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  function commit() {
    if (reset) return save(null)
    const answers = { ...a }
    if (panel === 'allergy') {
      answers.allergy = strings([...a.allergy.filter(v => standardAllergens.includes(v)), ...otherAllergens.split(/[,，、;；\n]/)])
    }
    if (panel !== 'basic') answers.completed = strings([...a.completed, panel])
    save(buildProfile(info, answers))
  }

  function select(key: keyof typeof options, value: string) {
    if (key === 'veg') {
      set(normalizeAnswers({ ...a, veg: a.veg === value ? '' : value }))
      return
    }
    const next = a[key].includes(value) ? a[key].filter(v => v !== value) : [...a[key], value]
    set(normalizeAnswers({ ...a, [key]: next }))
  }

  function picks(key: keyof typeof options, title?: string) {
    return <fieldset className="pick-field">
      {title && <legend>{title}</legend>}
      <div className="pick-list">
        {Object.keys(options[key]).map(v => {
          const selected = key === 'veg' ? a.veg === v : a[key].includes(v)
          return <button type="button" key={v} aria-pressed={selected} onClick={() => select(key, v)}>
            {selected && <Check size={15} />}{label(v, zh)}
          </button>
        })}
      </div>
    </fieldset>
  }

  return <dialog className="profile-modal" ref={dialog} aria-labelledby="edit-title" onCancel={close}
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
        {panel === 'diet' && <>
          {picks('avoid')}
          {a.avoid.includes('不吃猪肉') && picks('porkDetails', t('Pork ingredients', '猪来源成分'))}
          {a.avoid.includes('不吃海鲜或部分水产') && picks('seaDetails', t('Seafood to avoid', '水产范围'))}
          <label className="profile-field">{t('Other requirements', '其他要求')}
            <textarea rows={2} value={a.other} onChange={e => set({ ...a, other: e.target.value })} />
          </label>
        </>}
        {panel === 'allergy' && <>
          {picks('allergy')}
          <label className="profile-field">{t('Other allergens', '其他过敏原')}
            <textarea value={otherAllergens} rows={2} placeholder={t('Separate names with commas', '多个名称可用逗号分隔')}
              onChange={e => setOther(e.target.value)} />
          </label>
          <label className="profile-check"><input type="checkbox" checked={a.allergyUncertain}
            onChange={e => set({ ...a, allergyUncertain: e.target.checked })} />{t('Not sure yet', '还不确定')}</label>
        </>}
        {panel === 'veg' && <>
          {picks('veg')}
          {a.veg === '自定义' && picks('vegAvoid', t('Ingredients to avoid', '需要避开的成分'))}
          {a.veg && a.veg !== '非素食' && picks('vegExtra', t('Additional requirements', '额外要求'))}
        </>}
        {panel === 'taste' && <>
          {picks('taste')}
          {a.taste.includes('熟悉的菜') && <>
            {picks('familiar', t('Favourite dishes', '喜欢的菜'))}
            <label className="profile-field">{t('Other familiar food', '其他熟悉的食物')}
              <input value={a.customFamiliar} onChange={e => set({ ...a, customFamiliar: e.target.value })} />
            </label>
          </>}
          {a.taste.includes('直接选口感/味道') && picks('flavor', t('Flavours & textures', '口感与味道'))}
        </>}
        {reset && <p>{t('Clear your profile from this browser and the shared demo file. The four demo profiles will stay unchanged.',
          '清空此浏览器和演示服务中的个人画像，保留四位演示用户。')}</p>}
      </div>
      <div className="edit-actions">
        <button type="button" onClick={close}>{t('Cancel', '取消')}</button>
        <button className={reset ? 'danger' : ''} disabled={reading} type="submit">
          {reset ? t('Reset', '确认重置') : t('Save changes', '保存修改')}
        </button>
      </div>
    </form>
  </dialog>
}
