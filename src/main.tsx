import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, Compass, Heart, House, IdCard, Leaf, MapPin, MoonStar, NutOff, Search, Settings, Utensils, Waves,
} from 'lucide-react'
import { catalog, recommendationsFor, users } from './lib/guide'
import { CuisineFilter, Results, type Filters } from './Results'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { SettingsPage, UserPicker } from './profile/Settings'
import { useProfile } from './profile/useProfile'
import { demoProfile, myPersona } from './profile/persona'
import { ContextCard, DietaryCardPage } from './dietary-card/DietaryCardPage'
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

function Home({ user, result, zh, tab, setTab, returnTo, ...filters }: Filters & {
  user: Persona; result: MatchingResult; returnTo?: TasteList; zh: boolean; tab: Tab; setTab: (next: Tab) => void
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
        <CuisineFilter zh={zh} {...filters} />
      </div>
      <Results key={JSON.stringify([tab, user.id, filters.cuisines])}
        result={result} user={user} home={tab === 'home'} zh={zh} returnTo={returnTo} />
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
  const navigate = useNavigate()
  const fromCard = useLocation().state?.fromDietaryCard === true
  const visit = useRestaurantVisit()
  const { userId, change, cuisines, setCuisines, onCard } = visit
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
  const cardProfile = useMemo(() => user === mine ? state.profile : demoProfile(user), [mine, state.profile, user])
  const result = useMemo(() => onCard ? null : recommendationsFor(user, state.profile, { cuisines, asOf: day }),
    [onCard, user, state.profile, cuisines, day])
  // A temporary cuisine filter is not an answer to the dietary questionnaire.
  // Keep all engine decisions and the original Discover result intact.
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
  if (state.showGuide && !direct && !onCard && !fromCard) return <iframe className="guide-frame" title="Create your plate" src="/canacross.html" />
  return (
    <>
      <Header {...picker} />
      <main className="wrap">
        <Routes>
          <Route path="/" element={result && restaurantView && <Home user={user} result={tab === 'home' ? restaurantView : result} zh={zh} tab={tab} setTab={setTab}
            returnTo={visit.returnTo} cuisines={cuisines} setCuisines={setCuisines} />} />
          <Route path="/dietary-card" element={<DietaryCardPage profile={cardProfile} userId={user.id} zh={zh} />} />
          <Route path="/restaurants/:restaurantId" element={restaurantView && <RestaurantDetails result={restaurantView} zh={zh}
            communicationSlot={context => <ContextCard context={context} profile={cardProfile} zh={zh} userId={user.id} />}
            userId={user.id} day={day} back={visit.back} switchLanguage={switchLanguage} />} />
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
