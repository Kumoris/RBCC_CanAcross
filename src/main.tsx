import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, Compass, Heart, House, Leaf, MapPin, MoonStar, NutOff, Search, Settings, Utensils, Waves,
} from 'lucide-react'
import { recommendationsFor, users } from './lib/guide'
import { CuisineFilter, Results, type Filters } from './Results'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { SettingsPage, UserPicker } from './profile/Settings'
import { useProfile } from './profile/useProfile'
import { myPersona } from './profile/persona'
import type { Profile } from './profile/guide'

type Persona = typeof users[number]
type Tab = 'discover' | 'home'
const flags: Record<string, typeof MY> = { MY, GB, VN, US }

function Header(props: Parameters<typeof UserPicker>[0]) {
  const { user, zh } = props
  const settings = useLocation().pathname === '/settings'
  return (
    <header className="bg-white border-b border-line">
      <div className={'wrap header-content' + (settings ? ' compact' : '')}>
        <Link to="/" className="brand flex items-center gap-2">
          <img src="/bowl.svg" alt="" />
          Beyond the Menu
        </Link>
        {!settings && <Link className="search flex items-center gap-3" to="/search">
          <Search size={20} /> {zh ? '搜索餐厅或菜品' : 'Search restaurants or dishes'}
        </Link>}
        <label className="persona relative flex items-center justify-self-end">
          <img alt="" className="rounded-full" src={user.avatar} />
          <span className="font-bold">{user.name}</span>
          {user.id !== 'mine' && <span className="demo">Demo</span>}
          <ChevronDown size={16} strokeWidth={2.3} />
          <UserPicker {...props} />
        </label>
      </div>
    </header>
  )
}

function Greeting({ user, zh }: { user: Persona; zh: boolean }) {
  const Flag = flags[user.homeCountry]
  const ProfileIcon = user.id === 'mine' && !user.templates.length ? Utensils :
    user.templates.includes('halal') ? MoonStar :
    user.allergens.length ? NutOff : user.likes?.length ? Waves : Leaf
  return (
    <section className="greeting flex flex-col items-start justify-center">
      <p className="location flex items-center gap-1.5"><MapPin size={16} strokeWidth={2.5} /> {zh ? '中国广州' : 'Guangzhou, China'}</p>
      <h1 className="relative"><span>{user.id === 'mine' && ['My profile','我的画像'].includes(user.name)
        ? zh ? '你好！' : 'Hello!' : zh ? '你好，' + user.name + '！' : 'Hello, ' + user.name + '!'}</span>
        <svg aria-hidden="true" viewBox="0 0 36 36" className="rays" fill="none" stroke="#ee783f" strokeWidth="4" strokeLinecap="round">
          <path d="m5 15 4-11m5 17 13-12m-8 21 12-2"/>
        </svg>
      </h1>
      <div className="profile flex items-center">
        <span>{Flag && <Flag className="flag" aria-hidden="true" />}<span>{user.country}</span></span>
        <span><ProfileIcon size={16} /><span>{user.profile}</span></span>
      </div>
    </section>
  )
}

function Home({ user, profile, zh, tab, setTab, ...filters }: Filters & {
  user: Persona; profile: Profile; zh: boolean; tab: Tab; setTab: (next: Tab) => void
}) {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const result = recommendationsFor(user, profile, { cuisines: filters.cuisines, asOf: day })
  return (
    <>
      <Greeting user={user} zh={zh} />
      <div className="toolbar flex items-center">
        <div className="tabs flex" role="group" aria-label="Recommendations">
          <button aria-pressed={tab === 'discover'} onClick={() => setTab('discover')}>
            <Compass /> {zh ? '探索广州' : 'Discover Guangzhou'}
          </button>
          <button aria-pressed={tab === 'home'} onClick={() => setTab('home')}>
            <Heart /> {zh ? '家乡味道' : 'Taste of Home'}
          </button>
        </div>
        <CuisineFilter zh={zh} {...filters} />
      </div>
      <Results key={JSON.stringify([tab, user.id, filters.cuisines])}
        result={result} user={user} home={tab === 'home'} zh={zh} />
    </>
  )
}

function Placeholder({ title }: { title: string }) {
  return (
    <section className="placeholder">
      <h1>{title} — coming soon</h1>
      <Link to="/" className="mt-6 inline-flex gap-2 items-center"><ArrowLeft size={18} /> Back home</Link>
    </section>
  )
}

function App() {
  const state = useProfile()
  const [userId, setUser] = useState('mine')
  const [cuisines, setCuisines] = useState<string[]>([])
  function change(id: string) {
    setCuisines([])
    setUser(id)
  }
  useEffect(() => { if (state.showGuide) setCuisines([]) }, [state.showGuide])
  const [demoLanguage, setDemoLanguage] = useState<boolean>()
  const [tab, setTab] = useState<Tab>('discover')
  const mine = myPersona(state.profile)
  const user = users.find(u => u.id === userId) ?? mine
  const zh = user === mine ? mine.language === 'zh-CN' : demoLanguage ?? mine.language === 'zh-CN'
  const picker = { user, mine, change, zh }
  useEffect(() => { document.documentElement.lang = zh ? 'zh-CN' : 'en' }, [zh])
  if (state.sync === 'loading') return <div className="loading-profile"><img src="/bowl.svg" alt="Beyond the Menu" /></div>
  if (state.showGuide) return <iframe className="guide-frame" title="Create your plate" src="/canacross.html" />
  return (
    <>
      <Header {...picker} />
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Home user={user} profile={state.profile} zh={zh} tab={tab} setTab={setTab} cuisines={cuisines} setCuisines={setCuisines} />} />
          <Route path="/settings" element={<SettingsPage key={userId} {...picker} state={state} setDemoLanguage={setDemoLanguage} />} />
          <Route path="/search" element={<Placeholder title="Search" />} />
        </Routes>
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex justify-center bg-white border-t border-line">
        <NavLink to="/" onClick={() => window.scrollTo(0, 0)}>
          <House />{zh ? '首页' : 'Home'}
        </NavLink>
        <NavLink to="/settings"><Settings />{zh ? '设置' : 'Settings'}</NavLink>
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>
)
