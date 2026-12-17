import { Discover } from './discover/Discover'
import type { Profile } from './profile/guide'
import { Onboarding } from './onboarding/Onboarding'
import { fromGuide, toGuide } from './profile/guide'
import './welcome.css'
import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, Compass, Heart, House, Leaf, MapPin, MoonStar, NutOff, Search, Settings, Utensils, Waves,
} from 'lucide-react'
import { catalog, recommendationsFor, users } from './lib/guide'
import { CuisineFilter, Results, type Filters } from './Results'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { SettingsPage, UserPicker } from './profile/Settings'
import { useProfile } from './profile/useProfile'
import { myPersona } from './profile/persona'
import { buildProfile } from './profile/document.js'
import { RestaurantDetails } from './restaurant/RestaurantDetails'
import { useRestaurantVisit, type TasteList } from './restaurant/navigation'
import { normalizeProfile, type MatchingResult } from './matching'

type Persona = typeof users[number]
type Tab = 'discover' | 'home'
const flags: Record<string, typeof MY> = { MY, GB, VN, US }

function Header(props: Parameters<typeof UserPicker>[0]) {
  const { user, zh } = props
  const { pathname } = useLocation()
  const compact = pathname === '/settings' || pathname.startsWith('/restaurants/')
  return (
    <header className="bg-white border-b border-line">
      <div className={'wrap header-content' + (compact ? ' compact' : '')}>
        <Link to="/" className="brand flex items-center gap-2">
          <img src="/bowl.svg" alt="" />
          Beyond the Menu
        </Link>
        {!compact && <Link className="search flex items-center gap-3" to="/search">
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
    <section className="tea-welcome" aria-labelledby="welcome-title">
      <div className="tea-photo">
        <img className="tea-scene" src="/images/morning-dim-sum.jpg" alt="Shrimp dumplings and siu mai in bamboo steamers" />
        <img className="tea-seal" src="/canacross.svg" alt="" />
      </div>
      <div className="tea-copy">
      <h1 id="welcome-title">CanAcross</h1>
      <p className="tea-intro">{zh ? '发现符合你口味和饮食要求的广州菜。' : 'Find Guangzhou dishes that fit your tastes and dietary needs.'}</p>
      <p className="tea-location"><MapPin size={16} aria-hidden="true" /> {zh ? '中国广州' : 'Guangzhou, China'}</p>
      <div className="profile flex items-center">
        <span>{Flag && <Flag className="flag" aria-hidden="true" />}{user.country}</span>
        <span><ProfileIcon size={16} />{user.profile}</span>
      </div>
      </div>
    </section>
  )
}

function Home({ user, profile, result, zh, tab, setTab, returnTo, ...filters }: Filters & {
  user: Persona; profile: Profile; result: MatchingResult | null; returnTo?: TasteList; zh: boolean; tab: Tab; setTab: (next: Tab) => void
}) {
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
        {tab === 'home' && <CuisineFilter zh={zh} {...filters} />}
      </div>
      <div hidden={tab !== 'discover'}>
        <Discover key={user.id === 'mine' ? user.id + profile.updatedAt : user.id} persona={user} profile={profile} />
      </div>
      {tab === 'home' && result && <Results key={JSON.stringify([user.id, filters.cuisines])}
        result={result} user={user} zh={zh} returnTo={returnTo} />}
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
  const [editing, setEditing] = useState(false)
  const visit = useRestaurantVisit()
  const { userId, change, cuisines, setCuisines } = visit
  // Let a first-time visitor open a shared restaurant URL in browse mode.
  const [direct, setDirect] = useState(visit.onDetail || visit.fromDetails || visit.tasteHome)
  useEffect(() => {
    if (state.sync !== 'loading' && !state.showGuide) setDirect(false)
    if (state.showGuide && !direct) setCuisines([])
  }, [state.showGuide, state.sync, direct, setCuisines])
  const [demoLanguage, setDemoLanguage] = useState<boolean>()
  const [tab, setTab] = useState<Tab>(visit.onDetail || visit.tasteHome || visit.fromDetails ? 'home' : 'discover')
  const mine = useMemo(() => myPersona(state.profile), [state.profile])
  const user = users.find(u => u.id === userId) ?? mine
  const zh = user === mine && !state.showGuide ? mine.language === 'zh-CN' : demoLanguage ?? mine.language === 'zh-CN'
  const picker = { user, mine, change, zh }
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const needsRestaurants = tab === 'home' || visit.onDetail
  const result = useMemo(() => needsRestaurants ? recommendationsFor(user, state.profile, { cuisines, asOf: day }) : null,
    [needsRestaurants, user, state.profile, cuisines, day])
  // A temporary cuisine filter is not an answer to the dietary questionnaire.
  const restaurantView = useMemo(() => {
    if (!result || user !== mine || !cuisines.length) return result
    const { mode } = normalizeProfile(state.profile, catalog.ingredients)
    return { ...result, criteria: { ...result.criteria, mode } }
  }, [user, mine, cuisines, state.profile, result])
  function switchLanguage() {
    if (user !== mine || state.showGuide) return setDemoLanguage(!zh)
    state.save(buildProfile({ ...state.profile.basicInfo, language: zh ? 'en' : 'zh-CN' }, state.profile.answers))
  }
  useEffect(() => { document.documentElement.lang = zh ? 'zh-CN' : 'en' }, [zh])
  if (state.sync === 'loading') return <div className="loading-profile"><img src="/bowl.svg" alt="Beyond the Menu" /></div>

  return (
    <>
      <Header {...picker} />
      {(editing || (state.showGuide && !direct)) && <Onboarding initial={toGuide(state.profile).settings}
        onCancel={editing ? () => setEditing(false) : undefined}
        onComplete={settings => {
          const imported = fromGuide({ version: 1, initialized: true, settings })
          if (!imported) return false
          state.save(buildProfile(state.profile.basicInfo, imported.answers))
          setEditing(false)
          return true
        }} />}
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Home user={user} profile={state.profile} result={restaurantView} zh={zh} tab={tab} setTab={setTab}
            returnTo={visit.returnTo} cuisines={cuisines} setCuisines={setCuisines} />} />
          <Route path="/restaurants/:restaurantId" element={restaurantView && <RestaurantDetails result={restaurantView} zh={zh}
            userId={user.id} day={day} back={visit.back} switchLanguage={switchLanguage} />} />
          <Route path="/settings" element={<>
            {visit.fromDetails && <button className="restaurant-return" onClick={visit.backToRestaurant}>
              <ArrowLeft size={17} />{zh ? '返回餐厅' : 'Back to restaurant'}
            </button>}
            <SettingsPage editGuide={() => setEditing(true)} key={userId} {...picker} state={state} setDemoLanguage={setDemoLanguage} />
          </>} />
          <Route path="/search" element={<Placeholder title="Search" />} />
        </Routes>
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex justify-center bg-white border-t border-line">
        <NavLink to="/" onClick={() => window.scrollTo(0, 0)}>
          <House />{zh ? '首页' : 'Home'}
        </NavLink>
        <NavLink to="/settings" state={visit.onDetail ? { fromRestaurant: true } : null}><Settings />{zh ? '设置' : 'Settings'}</NavLink>
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>
)
