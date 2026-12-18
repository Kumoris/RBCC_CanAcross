import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleCheck, CloudOff, Globe2, IdCard,
  Landmark, Languages, Leaf, LoaderCircle, NutOff, Pencil, Plus, RotateCcw, Sparkles } from 'lucide-react'
import { users } from '../lib/guide'
import { demoProfile, type Persona } from './persona'
import { buildProfile } from './document.js'
import { Editor, titles, type Panel, type Section } from './Editor'
import { countryName, preferenceTags, summaries } from './options'
import type { useProfile } from './useProfile'
import './settings.css'

type SwitchProps = { user: Persona; mine: Persona; change: (id: string) => void; zh: boolean }

export function UserPicker({ user, mine, change, zh }: SwitchProps) {
  return <select className="absolute inset-0 w-full cursor-pointer opacity-0"
    aria-label={zh ? '切换用户' : 'Demo persona'} value={user.id} onChange={e => change(e.target.value)}>
    <option value="mine">{zh ? '我的画像' : 'My profile'}{mine.name !== 'My profile' && mine.name !== '我的画像' ? ' · ' + mine.name : ''}</option>
    {users.map(u => <option key={u.id} value={u.id}>{u.name} · {u.profile}</option>)}
  </select>
}

const displaySections: readonly Section[] = ['diet', 'veg', 'allergy', 'taste']
const icons = { diet: Landmark, veg: Leaf, allergy: NutOff, taste: Sparkles }
const tagLimit = 4
const tagLengthLimit = 40

// Demo fixtures use catalog IDs instead of questionnaire labels.
function demoAnswers(user: Persona, zh: boolean) {
  const a = demoProfile(user).answers
  const flavors: Record<string, string> = { soft: zh ? '柔软' : 'Soft', silky: zh ? '丝滑' : 'Silky' }
  return { ...a, allergy: a.allergy.map(v => v === 'peanut' ? '花生' : v), flavor: a.flavor.map(v => flavors[v] ?? v) }
}

export function SettingsPage({ editGuide, state, setDemoLanguage, fromCard, ...props }: SwitchProps & {
  editGuide: () => void
  state: ReturnType<typeof useProfile>; setDemoLanguage: (zh: boolean) => void; fromCard?: boolean
}) {
  const { profile, sync, save, retry } = state
  const { user, change, zh } = props
  const [expanded, setExpanded] = useState(false)
  const [panel, open] = useState<Panel | null>(null)
  const navigate = useNavigate()
  const t = (en: string, cn: string) => zh ? cn : en
  const mine = user.id === 'mine'
  const answers = mine ? profile.answers : demoAnswers(user, zh)
  const tags = preferenceTags(answers, zh).map(tag => {
    const chars = Array.from(tag.text)
    return { ...tag, preview: chars.length > tagLengthLimit ? chars.slice(0, tagLengthLimit).join('') + '…' : tag.text }
  })
  const remaining = tags.length - tagLimit
  const canExpand = remaining > 0 || tags.some(tag => tag.preview !== tag.text)
  const moreLabel = remaining > 0 ? t(`+${remaining} more`, `另有 ${remaining} 项`) : t('Show more', '展开')
  const summary = summaries(answers, zh)
  const empty = {
    diet: t('Add dietary requirements', '添加饮食要求'),
    allergy: t('Add allergies', '添加过敏原'),
    veg: t('Add preference', '添加素食偏好'),
    taste: t('Set taste preferences', '设置口味偏好'),
  }
  const failed = sync === 'offline' || sync === 'memory'
  const syncLabel = sync === 'saving' ? t('Saving…', '保存中…') :
    failed ? t('Not synced · Retry', '尚未同步 · 重试') : t('Saved', '已保存')

  return <div className="settings-view">
    <div className="settings-title">
      <h1>{t('Settings', '设置')}</h1>
      <a href="/" className="ca-replay">{t('Return to the welcome page', '返回欢迎页')} ↗</a>
      {mine && (failed
        ? <button className="sync error" onClick={retry}><CloudOff size={16} />{syncLabel}</button>
        : <span className="sync" role="status">{sync === 'saving' ? <LoaderCircle size={16} /> : <CircleCheck size={17} />}{syncLabel}</span>)}
    </div>
    {mine && failed && <p role="alert">{sync === 'memory' ? t('Save failed. Keep this tab open and retry.', '保存失败，请保持页面打开并重试。') :
      t('Browser only. Retry when the demo service is available.', '仅保存在浏览器。演示服务恢复后请重试。')}</p>}

    <div className="settings-grid">
      <section className="identity" aria-label={t('My profile', '我的画像')}>
        <div className="identity-cover" />
        <div className="identity-info">
          <img className="profile-avatar" src={user.avatar} alt="" />
          <div className="identity-text">
            <h2>{user.name}</h2>
            <div className="region"><Globe2 size={15} />{countryName(user.homeCountry, zh)}</div>
          </div>
          {mine ? <button className="settings-edit" onClick={() => open('basic')}>
            <Pencil size={15} /><span>{t('Edit profile', '编辑资料')}</span>
          </button> : <span className="demo">{t('Demo', '演示')}</span>}
        </div>
        <div className="profile-tags">
          {(expanded ? tags : tags.slice(0, tagLimit)).map(({ kind, text, preview }) =>
            <span className={kind} title={text} key={kind + ':' + text}>
              {expanded ? text : preview}
            </span>)}
          {canExpand && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('Show less', '收起') : moreLabel}
          </button>}
          {!tags.length && mine && <button onClick={() => open('diet')}><Plus size={15} />{t('Add dietary preferences', '添加饮食偏好')}</button>}
        </div>
      </section>

      <section className="dining-preferences" aria-labelledby="dining-title">
        <div className="dining-heading">
          <h2 id="dining-title">{t('Dining preferences', '饮食偏好')}</h2>
          <p>{t('Personalize your restaurant and dish recommendations.', '根据你的偏好，为你推荐餐厅和菜品。')}</p>
          {mine && <button className="settings-edit" onClick={editGuide}>
            <Pencil size={15} />{t('Edit questionnaire', '编辑问卷')}
          </button>}
        </div>
        <div className="preference-grid">
          {displaySections.map(key => {
            const Icon = icons[key]
            const detail = summary[key].reduce((text, item) => {
              if (!text) return item
              if (/[。！？.!?]$/.test(text)) return text + (zh ? '' : ' ') + item
              return text + (zh ? '、' : ', ') + item
            }, '')
            return <button type="button" key={key} className="preference-card" disabled={!mine} onClick={() => open(key)}>
              <span className={'symbol ' + key}><Icon size={23} /></span>
              {mine && <ArrowUpRight aria-hidden="true" className="preference-arrow" size={20} />}
              <strong>{titles(zh)[key]}</strong>
              {detail ? <span className="preference-detail" title={detail}>{detail}</span> :
                <span className="preference-empty">{mine ? <><Plus size={15} />{empty[key]}</> : t('Not specified', '未填写')}</span>}
            </button>
          })}
        </div>
        <Link className="dietary-shortcut" to="/dietary-card" state={{ tasteUser: user.id }}>
          <span className="card-preview"><IdCard size={28} strokeWidth={1.7} /></span>
          <span>
            <strong>{t('Your dietary card', '我的饮食卡')}</strong>
            {t('Show your dietary needs to restaurant staff in Chinese.', '用中文向店员说明你的饮食需求。')}
          </span>
          <span className="shortcut-action">{t('View dietary card', '查看饮食卡')}<ArrowRight size={17} /></span>
        </Link>
      </section>

      <section className="app-preferences" aria-labelledby="app-title">
        <h2 id="app-title">{t('App preferences', '应用偏好')}</h2>
        <div className="language-row">
          <Languages size={20} />{t('Language', '语言')}
          <div className="language-toggle">
            {['en', 'zh-CN'].map(locale => <button key={locale} aria-pressed={zh === (locale === 'zh-CN')}
              onClick={() => {
                if (!mine) return setDemoLanguage(locale === 'zh-CN')
                if (locale !== profile.basicInfo.language) save(buildProfile({ ...profile.basicInfo, language: locale }, profile.answers))
              }}>{locale === 'en' ? 'EN' : '中文'}</button>)}
          </div>
        </div>
      </section>
    </div>

    <div className="settings-actions">
      <label className="demo-picker">
        <ArrowLeftRight size={16} />{t('Switch demo user', '切换演示用户')}
        <span className="current-choice">{mine ? t('Me', '我') : user.name}<ChevronDown size={15} /></span>
        <UserPicker {...props} />
      </label>
      {mine ? <button className="reset-row" onClick={() => open('reset')}>
        <RotateCcw size={16} />{t('Reset preferences', '重置偏好')}
      </button> : <button className="reset-row return-mine" onClick={() => change('mine')}>
        <Check size={16} />{t('Use my profile', '切换回我的画像')}
      </button>}
    </div>
    {panel && <Editor key={panel} panel={panel} profile={profile} close={() => open(null)} save={next => {
      open(null)
      save(next)
      if (!next) {
        if (fromCard) navigate(-1)
        else navigate('/')
      }
    }} />}
  </div>
}
