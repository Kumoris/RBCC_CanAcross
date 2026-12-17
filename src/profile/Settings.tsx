import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Check, ChevronDown, ChevronRight, CircleCheck, CloudOff, Globe2, Landmark, Languages, Leaf, LoaderCircle,
  NutOff, Pencil, RotateCcw, Sparkles } from 'lucide-react'
import flag from 'country-flag-icons/unicode'
import { users } from '../lib/guide'
import type { Persona } from './persona'
import { buildProfile } from './document.js'
import { Editor, titles, type Panel, type Section } from './Editor'
import { profileTags, summaries } from './options'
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
const demoSummaries: Record<string, Record<Section, [string, string] | []>> = {
  amir: { diet: ['Halal', '清真饮食'], veg: [], allergy: [], taste: [] },
  maya: { diet: [], veg: ['Vegetarian', '素食'], allergy: [], taste: [] },
  linh: { diet: [], veg: [], allergy: [], taste: ['Soft & silky', '柔软、丝滑'] },
  alex: { diet: [], veg: [], allergy: ['Peanuts', '花生'], taste: [] },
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
  const tags = mine ? profileTags(profile.answers, zh) : Object.values(demoSummaries[user.id]).flatMap(pair => pair[zh ? 1 : 0] || [])
  const summary = summaries(profile.answers, zh)
  const failed = sync === 'offline' || sync === 'memory'
  const syncLabel = sync === 'saving' ? t('Saving…', '保存中…') :
    failed ? t('Not synced · Retry', '尚未同步 · 重试') : t('Saved', '已保存')
  return <div className="settings-view">
    <div className="settings-title">
      <h1>{t('Settings', '设置')}</h1>
      <a href="/" className="ca-replay">{t('Return to the welcome page', '???????')} ?</a>
      {mine && (failed
        ? <button className="sync error" onClick={retry}><CloudOff size={16} />{syncLabel}</button>
        : <span className="sync" role="status">{sync === 'saving' ? <LoaderCircle size={16} /> : <CircleCheck size={17} />}{syncLabel}</span>)}
    </div>
    <section className="identity" aria-label={t('My profile', '我的画像')}>
      <div className="identity-info">
        <img className="profile-avatar" src={user.avatar} alt="" />
        <div className="identity-text">
          <h2>{user.name}</h2>
          <div className="region">{user.homeCountry ? <span aria-hidden="true">{flag(user.homeCountry)}</span> : <Globe2 size={15} />}{user.country}</div>
        </div>
        {mine ? <button className="profile-edit" onClick={() => open('basic')}>
          <Pencil size={15} />{t('Edit profile', '编辑资料')}
        </button> : <span className="demo">Demo</span>}
      </div>
      <div className="profile-tags">
        {(expanded ? tags : tags.slice(0, 4)).map(tag => <span title={tag} key={tag}>{tag}</span>)}
        {tags.length > 4 && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t('Show less', '收起') : '+' + (tags.length - 4)}
        </button>}
        {!tags.length && <button onClick={() => open('diet')}>{t('Add dietary preferences', '添加饮食偏好')} <ChevronRight size={15} /></button>}
      </div>
    </section>
    <div className="settings-grid">
      <section className="settings-list" aria-label={t('Dining preferences', '饮食偏好')}>
        {mine && <button className="setting-row" onClick={editGuide}>
          <Pencil size={17} /><strong>{t('Edit dining questionnaire', '编辑饮食问卷')}</strong><ChevronRight className="row-arrow" />
        </button>}
        {displaySections.map(key => {
          const Icon = icons[key]
          const detail = mine ? summary[key].join(zh ? '、' : ', ') : demoSummaries[user.id]?.[key]?.[zh ? 1 : 0]
          return <button type="button" key={key} className="setting-row" disabled={!mine} onClick={() => open(key)}>
            <span className={'symbol ' + key}><Icon /></span>
            <span className="row-copy">
              <strong>{titles(zh)[key]}</strong>
              <span>{detail || (mine && profile.answers.completed.includes(key) ? t('No selection', '未选择') : t('Not set', '未设置'))}</span>
            </span>
            {mine && <ChevronRight aria-hidden="true" className="row-arrow" />}
          </button>
        })}
      </section>
      <div className="settings-actions">
        <section className="settings-list" aria-label={t('App settings', '应用设置')}>
          <div className="setting-row">
            <Languages className="utility-icon" /><strong>{t('Language', '语言')}</strong>
            <div className="language-toggle">
              {['en', 'zh-CN'].map(locale => <button key={locale} aria-pressed={zh === (locale === 'zh-CN')}
                onClick={() => {
                  if (!mine) return setDemoLanguage(locale === 'zh-CN')
                  if (locale !== profile.basicInfo.language) save(buildProfile({ ...profile.basicInfo, language: locale }, profile.answers))
                }}>{locale === 'en' ? 'EN' : '中文'}</button>)}
            </div>
          </div>
          <label className="setting-row demo-picker">
            <ArrowLeftRight className="utility-icon" />
            <strong>{t('Switch demo user', '切换演示用户')}</strong>
            <span className="current-choice">{mine ? t('Me', '我') : user.name}<ChevronDown size={16} /></span>
            <UserPicker {...props} />
          </label>
        </section>
        {mine ? <button className="reset-row" onClick={() => open('reset')}>
          <RotateCcw size={17} />{t('Reset preferences', '重置偏好')}
        </button> : <button className="reset-row return-mine" onClick={() => change('mine')}>
          <Check size={17} />{t('Use my profile', '切换回我的画像')}
        </button>}
        {failed && <p role="alert">{sync === 'memory' ? t('Save failed. Keep this tab open and retry.', '保存失败，请保持页面打开并重试。') :
          t('Browser only. Retry when the demo service is available.', '仅保存在浏览器。演示服务恢复后请重试。')}</p>}
      </div>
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
