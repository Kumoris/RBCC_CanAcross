import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bookmark, ChevronDown, ChevronRight, Earth, Leaf, Pencil, Settings, ShieldAlert, Utensils, WheatOff } from 'lucide-react'
import { useSaves } from '../saved/useSavedDishes'
import { Editor, type Panel } from './Editor'
import type { Profile } from './guide'
import { label, preferenceTags } from './options'
import { UserPicker, type SwitchProps } from './UserPicker'
import './me.css'

export function dietaryRows({ answers }: Profile) {
  const familiar = [...answers.familiar.map(v => label(v, false)), answers.customFamiliar].filter(Boolean)
  const tags = preferenceTags(answers, false)
  const group = (kind: string) => tags.filter(t => t.kind === kind).map(t => t.text)
  const taste = group('taste').filter(v => !familiar.includes(v))
  return [
    { name: 'Dietary restrictions', icon: WheatOff, values: [...group('diet'), ...group('veg')], panel: 'diet' },
    { name: 'Allergies', icon: ShieldAlert, values: group('allergy').map(v => v.replace(/^Allergy · /, '')), panel: 'allergy' },
    { name: 'Taste preferences', icon: Utensils, values: taste, panel: 'taste' },
    { name: 'Familiar cuisine', icon: Earth, values: familiar, panel: 'taste' },
  ] as const
}

type Props = SwitchProps & {
  profile: Profile
  save: (profile: Profile) => void
  editGuide: () => void
}

export function Me({ profile, save, editGuide, ...picker }: Props) {
  const { user } = picker
  const { view, restaurants, dishes } = useSaves()
  const [panel, open] = useState<Panel>()
  const state = { tasteUser: user.id }
  return <div className="me-page">
    <div className="me-heading">
      <h1>Me</h1>
      <Link className="me-link" to="/settings" state={state}><Settings size={18} />Settings</Link>
    </div>
    <div className="me-person">
      <label>
        <img src={user.avatar} alt="" />
        <strong>{user.name}</strong><ChevronDown size={17} />
        <UserPicker {...picker} />
      </label>
      <button className="me-link" onClick={() => open('basic')}><Pencil size={16} />Edit profile</button>
    </div>
    <section className="me-diet" aria-labelledby="my-diet">
      <div className="me-heading">
        <h2 id="my-diet"><Leaf size={25} />My Dietary Profile</h2>
        <button className="me-link" onClick={editGuide}><Pencil size={16} />Edit</button>
      </div>
      {dietaryRows(profile).map(({ name, icon: Icon, values, panel }) =>
        <button className="me-row" key={name} onClick={() => open(panel)}>
          <span><Icon size={19} />{name}</span>
          <span className="me-tags" data-section={panel}>
            {values.length ? [...new Set(values)].map(value => <span key={value}>{value}</span>) : <em>Not set</em>}
          </span>
        </button>)}
      <Link to="/dietary-card" state={state} className="me-card-link">View Dietary Card <ArrowRight size={18} /></Link>
    </section>
    <button className="me-saves" type="button" onClick={() => view('restaurants')}>
      <Bookmark size={23} aria-hidden="true" />My saves
      <span>{restaurants.rows.length + dishes.rows.length}</span><ChevronRight size={20} aria-hidden="true" />
    </button>
    {panel && <Editor panel={panel} profile={profile} close={() => open(undefined)}
      save={next => { if (next) save(next); open(undefined) }} />}
  </div>
}
