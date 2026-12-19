import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bookmark, ChevronDown, ChevronRight, Earth, Leaf, Pencil, ShieldAlert, Utensils, WheatOff } from 'lucide-react'
import { useSaves } from '../saved/useSavedDishes'
import { Editor, type Panel } from './Editor'
import type { Profile } from './guide'
import { label, preferenceTags } from './options'
import { UserPicker, type SwitchProps } from './UserPicker'
import { SettingsPopover } from './Settings'
import type { useProfile } from './useProfile'
import './me.css'

export function dietaryRows({ answers }: Profile, zh = false) {
  const familiar = [...answers.familiar.map(v => label(v, zh)), answers.customFamiliar].filter(Boolean)
  const tags = preferenceTags(answers, zh)
  const group = (kind: string) => tags.filter(t => t.kind === kind).map(t => t.text)
  const taste = group('taste').filter(v => !familiar.includes(v))
  return [
    { name: zh ? '饮食限制' : 'Dietary restrictions', icon: WheatOff, values: [...group('diet'), ...group('veg')], panel: 'diet' },
    { name: zh ? '过敏原' : 'Allergies', icon: ShieldAlert, values: group('allergy').map(v => v.replace(/^(Allergy|过敏原) · /, '')), panel: 'allergy' },
    { name: zh ? '口味偏好' : 'Taste preferences', icon: Utensils, values: taste, panel: 'taste' },
    { name: zh ? '熟悉的菜系' : 'Familiar cuisine', icon: Earth, values: familiar, panel: 'taste' },
  ] as const
}

type Props = SwitchProps & Pick<ReturnType<typeof useProfile>, 'sync' | 'retry'> & {
  switchLanguage: () => void
  profile: Profile
  save: (profile: Profile) => void
  editGuide: () => void
}

export function Me({ profile, save, editGuide, switchLanguage, sync, retry, ...picker }: Props) {
  const { user, zh } = picker
  const { view, restaurants, dishes } = useSaves()
  const [panel, open] = useState<Panel>()
  const state = { tasteUser: user.id }
  return <div className="me-page">
    <div className="me-heading">
      <h1>{zh ? '我的' : 'Me'}</h1>
      <SettingsPopover zh={zh} switchLanguage={switchLanguage} confirmReset={() => open('reset')} />
    </div>
    <div className="me-person">
      <label>
        <img src={user.avatar} alt="" />
        <strong>{user.name}</strong><ChevronDown size={17} />
        <UserPicker {...picker} />
      </label>
      <button className="me-link" onClick={() => open('basic')}><Pencil size={16} />{zh ? '编辑资料' : 'Edit profile'}</button>
    </div>
    <section className="me-diet" aria-labelledby="my-diet">
      <div className="me-heading">
        <h2 id="my-diet"><Leaf size={25} />{zh ? '我的饮食档案' : 'My Dietary Profile'}</h2>
        <button className="me-link" onClick={editGuide}><Pencil size={16} />{zh ? '编辑' : 'Edit'}</button>
      </div>
      {dietaryRows(profile, zh).map(({ name, icon: Icon, values, panel }) =>
        <button className="me-row" key={name} onClick={() => open(panel)}>
          <span><Icon size={19} />{name}</span>
          <span className="me-tags" data-section={panel}>
            {values.length ? [...new Set(values)].map(value => <span key={value}>{value}</span>) : <em>{zh ? '未设置' : 'Not set'}</em>}
          </span>
        </button>)}
      <Link to="/dietary-card" state={state} className="me-card-link">{zh ? '查看饮食卡' : 'View Dietary Card'} <ArrowRight size={18} /></Link>
    </section>
    <button className="me-saves" type="button" onClick={() => view('restaurants')}>
      <Bookmark size={23} aria-hidden="true" />{zh ? '我的收藏' : 'My saves'}
      <span>{restaurants.rows.length + dishes.rows.length}</span><ChevronRight size={20} aria-hidden="true" />
    </button>
    {user.id === 'mine' && (sync === 'saving' || sync === 'saved') && <span className="sync sr-only" role="status">
      {sync === 'saving' ? (zh ? '保存中…' : 'Saving…') : (zh ? '已保存' : 'Saved')}
    </span>}
    {user.id === 'mine' && (sync === 'offline' || sync === 'memory') && <p className="me-sync" role="alert">
      {sync === 'memory'
        ? (zh ? '保存失败，请保持页面打开。' : 'Save failed. Keep this tab open.')
        : (zh ? '仅保存在浏览器中。' : 'Saved in this browser only.')}
      <button type="button" onClick={retry}>{zh ? '重试' : 'Retry'}</button>
    </p>}
    {panel && <Editor panel={panel} profile={profile} close={() => open(undefined)}
      save={next => { save(next); open(undefined) }} />}
  </div>
}
