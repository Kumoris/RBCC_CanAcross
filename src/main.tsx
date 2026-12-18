import { LandingEntry } from './landing/LandingEntry'
import { fromGuide, toGuide } from './profile/guide'
import './welcome.css'
import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { Activity, lazy, StrictMode, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ChevronDown, House, IdCard, Leaf, MoonStar, NutOff, Search, Settings, Utensils, Waves,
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
import { useRestaurantVisit } from './restaurant/navigation'
import { searchPlaceholder, searchProfile } from './search/searchIntent'
import type { SearchVisit } from './search/SearchPage'
import { fetchCatalogMeta, type CatalogMeta } from './api/catalogApi'
import { filtersFromProfile } from './UnifiedFilterBar'
import { LocationProvider } from './location/LocationProvider'
import { catalogSearchNeeds } from './search/catalogSearch'
import { LocationButton } from './LocationButton'

const RestaurantPage = lazy(() => import('./taste-of-home/RestaurantPage').then(m => ({ default: m.RestaurantPage })))
const CatalogVenuePage = lazy(() => import('./taste-of-home/CatalogVenuePage').then(m => ({ default: m.CatalogVenuePage })))
const Onboarding = lazy(() => import('./onboarding/Onboarding').then(m => ({ default: m.Onboarding })))
const SearchPage = lazy(() => import('./search/SearchPage').then(m => ({ default: m.SearchPage })))
const flags: Record<string, typeof MY> = { MY, GB, VN, US }

function Header({ startSearch, ...props }: Parameters<typeof UserPicker>[0] & { startSearch: () => void }) {
  const { user, zh } = props
  const { pathname } = useLocation()
  const compact = pathname === '/search' || pathname === '/settings' || pathname === '/dietary-card' || pathname.startsWith('/restaurants/')
  return (
    <header className="bg-white border-b border-line">
      <div className={'wrap header-content' + (compact ? ' compact' : '')}>
        <Link to="/" className="brand flex items-center gap-2">
          <img src="/canacross-map.svg" alt="" />
          CanAcross
        </Link>
        {!compact && <Link className="search flex items-center gap-3" to="/search" state={{ fromHome: true }} onClick={startSearch}>
          <Search size={20} /> <span>{searchPlaceholder(zh)}</span>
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
        <img className="tea-restaurant" src="/images/canton-tower-dining.jpg" alt="Canton Tower seen from a restaurant dining room" />
        <img className="tea-scene" src="/images/morning-dim-sum.jpg" alt="Shrimp dumplings and siu mai in bamboo steamers" />
      </div>
      <div className="tea-copy">
      <h1 id="welcome-title">CanAcross</h1>
      <p className="tea-intro">{zh ? '发现符合你口味和饮食要求的广州菜。' : 'Find Guangzhou dishes that fit your tastes and dietary needs.'}</p>
      <LocationButton zh={zh} />
      <div className="profile flex items-center">
        <span>{Flag && <Flag className="flag" aria-hidden="true" />}{user.country}</span>
        <span><ProfileIcon size={16} />{user.profile}</span>
      </div>
      </div>
    </section>
  )
}

function App() {
  const state = useProfile()
  const navigate = useNavigate()
  const { state: origin, pathname } = useLocation()
  const [catalog, setCatalog] = useState<CatalogMeta | null>()
  useEffect(() => {
    if (import.meta.env.VITE_CATALOG === 'mock') return setCatalog(null)
    fetchCatalogMeta().then(setCatalog, () => setCatalog(null))
  }, [])
  const fromCard = origin?.fromDietaryCard === true
  const [editing, setEditing] = useState(false)
  const visit = useRestaurantVisit()
  const search = useRef<SearchVisit | null>(null)
  const { userId, change, onCard, clearTaste } = visit
  // Let a first-time visitor open a shared restaurant URL in browse mode.
  const [direct, setDirect] = useState(visit.onDetail || visit.fromDetails || visit.tasteHome)
  useEffect(() => {
    if (state.sync !== 'loading' && !state.showGuide) setDirect(false)
    if (state.showGuide && !direct) clearTaste()
  }, [state.showGuide, state.sync, direct, clearTaste])
  const [demoLanguage, setDemoLanguage] = useState<boolean>()
  const [tab, setTab] = useState<Tab>((visit.onDetail && !visit.fromDiscover && !visit.fromSearch) || visit.tasteHome || visit.fromDetails ? 'home' : 'discover')
  const mine = useMemo(() => myPersona(state.profile), [state.profile])
  const user = users.find(u => u.id === userId) ?? mine
  const zh = user === mine && !state.showGuide ? mine.language === 'zh-CN' : demoLanguage ?? mine.language === 'zh-CN'
  const picker = { user, mine, change, zh }
  const profile = useMemo(() => effectiveProfile(user, state.profile), [user, state.profile])
  // Keep temporary filters in memory across list/detail visits, scoped to the active answers.
  const scope = JSON.stringify([userId, profile.answers])
  const [session, setSession] = useState(() => ({ scope, filters: filtersFromProfile(profile) }))
  if (session.scope !== scope) setSession({ scope, filters: filtersFromProfile(profile) })
  function switchLanguage() {
    if (user !== mine || state.showGuide) return setDemoLanguage(!zh)
    state.save(buildProfile({ ...state.profile.basicInfo, language: zh ? 'en' : 'zh-CN' }, state.profile.answers))
  }
  useEffect(() => { document.documentElement.lang = zh ? 'zh-CN' : 'en' }, [zh])

  // Keep additional checks on the restaurant opened from this exact search.
  // Only the history key travels with the link. Dietary data stays in memory.
  const source = search.current
  const searchIntent = visit.fromSearch && source?.key === origin?.searchKey && source?.userId === user.id
    ? source.filters.interpreted : undefined
  const searchNeeds = useMemo(() => catalogSearchNeeds(profile, searchIntent), [profile, searchIntent])
  const loading = <div className="loading-profile"><img src="/bowl.svg" alt="Beyond the Menu" /></div>
  if (state.sync === 'loading') return loading
  const activeProfile = searchProfile(profile, searchIntent)
  const fromList = visit.onDetail && (visit.fromDiscover || origin?.tasteList) && (origin?.tasteList?.userId ?? origin?.discoverUser) === userId
  const detailNeeds = fromList ? session.filters : undefined
  const firstVisit = state.showGuide && !direct && !onCard && !fromCard
  return (
    <Suspense fallback={loading}>
      <Header {...picker} startSearch={visit.startSearch} />
      {(editing || firstVisit) && <Suspense fallback={null}>
        <Onboarding initial={toGuide(state.profile).settings} zh={zh}
          onCancel={editing ? () => setEditing(false) : undefined}
          onComplete={settings => {
            const imported = fromGuide({ version: 1, initialized: true, settings })
            if (!imported) return false
            state.save(buildProfile(state.profile.basicInfo, imported.answers))
            setEditing(false)
            return true
          }} />
      </Suspense>}
      <main className="wrap">
        <EligibilityProvider userId={user.id} profile={activeProfile}>
          {!firstVisit && catalog === null && import.meta.env.VITE_CATALOG !== 'mock' && (pathname === '/' || pathname === '/search') &&
            <p role="status">{zh ? '广州目录暂不可用，当前展示模拟数据。' : 'Guangzhou catalog unavailable. Showing mock data.'}</p>}
          {catalog && <Activity mode={pathname === '/' ? 'visible' : 'hidden'}>
            <Greeting user={user} zh={zh} />
            <Results key={scope} user={user} zh={zh} tab={tab} setTab={setTab} taste={visit.taste}
              live={{ catalog, profile, filters: session.filters,
                setFilters: update => setSession(prev => ({ ...prev, filters: update(prev.filters) })) }} />
          </Activity>}
          {(!firstVisit || pathname === '/') && <Routes>
            <Route path="/" element={catalog ? <></> : catalog === undefined ? loading : <>
              <Greeting user={user} zh={zh} />
              <Results key={user.id} user={user} zh={zh} tab={tab} setTab={setTab} taste={visit.taste} discover={visit.discover} />
            </>} />
            <Route path="/dietary-card" element={<DietaryCardPage profile={profile} userId={user.id} zh={zh} />} />
            <Route path="/restaurants/:restaurantId" element={pathname.startsWith('/restaurants/GZ_')
              ? <CatalogVenuePage key={scope} profile={profile} zh={zh} userId={user.id} back={visit.back}
                  switchLanguage={switchLanguage} filters={detailNeeds} searchNeeds={searchNeeds} />
              : <RestaurantPage profile={profile} zh={zh}
              userId={user.id} back={visit.back} switchLanguage={switchLanguage} />} />
            <Route path="/settings" element={<>
              {fromCard && <button className="restaurant-return" onClick={() => navigate(-1)}>
                <ArrowLeft size={17} />{zh ? '返回饮食卡' : 'Back to Dietary Card'}
              </button>}
              {visit.fromDetails && <button className="restaurant-return" onClick={visit.backToRestaurant}>
                <ArrowLeft size={17} />{zh ? '返回餐厅' : 'Back to restaurant'}
              </button>}
              <SettingsPage editGuide={() => setEditing(true)} key={userId} {...picker} state={state} setDemoLanguage={setDemoLanguage} fromCard={fromCard} />
            </>} />
            <Route path="/search" element={catalog === undefined ? loading : <SearchPage catalog={catalog} key={userId} userId={userId} zh={zh} visit={search} />} />
          </Routes>}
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
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><LandingEntry><LocationProvider><App /></LocationProvider></LandingEntry></BrowserRouter></StrictMode>
)
