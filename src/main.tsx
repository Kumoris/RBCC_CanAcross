import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, House, IdCard, Leaf, MapPin, MoonStar, NutOff, Search, Settings, Utensils, Waves,
} from 'lucide-react'
import { Results, type Tab } from './Results'
import { EligibilityProvider } from './eligibility/EligibilityProvider'
import { users } from './lib/guide'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { SettingsPage, UserPicker } from './profile/Settings'
import { useProfile } from './profile/useProfile'
import { effectiveProfile, myPersona, type Persona } from './profile/persona'
import { DietaryCardPage } from './dietary-card/DietaryCardPage'
import { buildProfile } from './profile/document.js'
import { RestaurantPage } from './taste-of-home/RestaurantPage'
import { useRestaurantVisit } from './restaurant/navigation'

const flags: Record<string, typeof MY> = { MY, GB, VN, US }

function Header(props: Parameters<typeof UserPicker>[0]) {
  const { user, zh } = props
  const { pathname } = useLocation()
  const compact = pathname === '/settings' || pathname === '/dietary-card' || pathname.startsWith('/restaurants/')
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
  const navigate = useNavigate()
  const fromCard = useLocation().state?.fromDietaryCard === true
  const visit = useRestaurantVisit()
  const { userId, change, onCard, clearTaste } = visit
  // Let a first-time visitor open a shared restaurant URL in browse mode.
  const [direct, setDirect] = useState(visit.onDetail || visit.fromDetails || visit.tasteHome)
  useEffect(() => {
    if (state.sync !== 'loading' && !state.showGuide) setDirect(false)
    if (state.showGuide && !direct) clearTaste()
  }, [state.showGuide, state.sync, direct, clearTaste])
  const [demoLanguage, setDemoLanguage] = useState<boolean>()
  const [tab, setTab] = useState<Tab>(visit.onDetail || visit.tasteHome || visit.fromDetails ? 'home' : 'discover')
  const mine = useMemo(() => myPersona(state.profile), [state.profile])
  const user = users.find(u => u.id === userId) ?? mine
  const zh = user === mine && !state.showGuide ? mine.language === 'zh-CN' : demoLanguage ?? mine.language === 'zh-CN'
  const picker = { user, mine, change, zh }
  const profile = useMemo(() => effectiveProfile(user, state.profile), [user, state.profile])
  function switchLanguage() {
    if (user !== mine || state.showGuide) return setDemoLanguage(!zh)
    state.save(buildProfile({ ...state.profile.basicInfo, language: zh ? 'en' : 'zh-CN' }, state.profile.answers))
  }
  useEffect(() => { document.documentElement.lang = zh ? 'zh-CN' : 'en' }, [zh])
  if (state.sync === 'loading') return <div className="loading-profile"><img src="/bowl.svg" alt="Beyond the Menu" /></div>
  if (state.showGuide && !direct && !onCard && !fromCard) return <iframe className="guide-frame" title="Create your plate" src="/canacross.html" />
  return (
    <>
      <Header {...picker} />
      <main className="wrap">
        <EligibilityProvider userId={user.id} profile={profile}>
          <Routes>
            <Route path="/" element={<>
              <Greeting user={user} zh={zh} />
              <Results key={user.id} user={user} zh={zh} tab={tab} setTab={setTab} taste={visit.taste} />
            </>} />
            <Route path="/dietary-card" element={<DietaryCardPage profile={profile} userId={user.id} zh={zh} />} />
            <Route path="/restaurants/:restaurantId" element={<RestaurantPage profile={profile} zh={zh}
              userId={user.id} back={visit.back} switchLanguage={switchLanguage} />} />
            <Route path="/settings" element={<>
              {fromCard && <button className="restaurant-return" onClick={() => navigate(-1)}>
                <ArrowLeft size={17} />{zh ? '返回饮食卡' : 'Back to Dietary Card'}
              </button>}
              {visit.fromDetails && <button className="restaurant-return" onClick={visit.backToRestaurant}>
                <ArrowLeft size={17} />{zh ? '返回餐厅' : 'Back to restaurant'}
              </button>}
              <SettingsPage key={userId} {...picker} state={state} setDemoLanguage={setDemoLanguage} fromCard={fromCard} />
            </>} />
            <Route path="/search" element={<Placeholder title="Search" />} />
          </Routes>
        </EligibilityProvider>
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex justify-center bg-white border-t border-line">
        <NavLink to="/" onClick={() => window.scrollTo(0, 0)}>
          <House />{zh ? '首页' : 'Home'}
        </NavLink>
        <NavLink to="/dietary-card" state={{ tasteUser: userId }}><IdCard />{zh ? '饮食卡' : 'Dietary Card'}</NavLink>
        <NavLink to="/settings" state={visit.onDetail ? { fromRestaurant: true } : onCard ? { fromDietaryCard: true } : null}>
          <Settings />{zh ? '设置' : 'Settings'}
        </NavLink>
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>
)
