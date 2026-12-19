import './ai-search/chat.css'
import { LandingEntry } from './landing/LandingEntry'
import { fromGuide, toGuide } from './profile/guide'
import { Activity, lazy, StrictMode, Suspense, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronDown, House, IdCard, ScanLine, Search, UserRound } from 'lucide-react'
import { Results } from './Results'
import { TasteOfHomeRoute } from './taste-of-home/TasteOfHomeRoute'
import { TasteLayout } from './taste-of-home/TasteLayout'
import { EligibilityProvider } from './eligibility/EligibilityProvider'
import { users } from './lib/guide'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import './welcome.css'
import './profile/settings.css'
import { UserPicker } from './profile/UserPicker'
import { SavedProvider, useSavedReturn } from './saved/useSavedDishes'
import { useDemoProfiles, useProfile } from './profile/useProfile'
import { demoProfile, effectiveProfile, myPersona } from './profile/persona'
import { DietaryCardPage } from './dietary-card/DietaryCardPage'
import { buildProfile } from './profile/document.js'
import { useRestaurantVisit } from './restaurant/navigation'
import { searchProfile } from './search/searchIntent'
import type { SearchVisit } from './search/SearchPage'
import { fetchCatalogMeta, type CatalogMeta } from './api/catalogApi'
import { trackTasteChanges, filtersFromProfile } from './discover/filters/model'
import { LocationProvider } from './location/LocationProvider'
import { catalogSearchNeeds } from './search/catalogSearch'
import { LocationButton } from './LocationButton'

const SettingsPage = lazy(() => import('./profile/Settings').then(m => ({ default: m.SettingsPage })))
const Me = lazy(() => import('./profile/Me').then(m => ({ default: m.Me })))
const MySaves = lazy(() => import('./saved/MySaves'))
const RestaurantPage = lazy(() => import('./taste-of-home/RestaurantPage').then(m => ({ default: m.RestaurantPage })))
const CatalogVenuePage = lazy(() => import('./taste-of-home/CatalogVenuePage').then(m => ({ default: m.CatalogVenuePage })))
const PublishedVenue = lazy(() => import('./taste-of-home/PublishedVenue'))
const Onboarding = lazy(() => import('./onboarding/Onboarding').then(m => ({ default: m.Onboarding })))
const ScanPage = lazy(() => import('./scan/ScanPage'))
const SearchPage = lazy(() => import('./search/SearchPage').then(m => ({ default: m.SearchPage })))

function Header({ startSearch, ...props }: Parameters<typeof UserPicker>[0] & { startSearch: () => void }) {
  const { user, zh } = props
  const { pathname, search: queryString } = useLocation()
  const home = /^\/(?:discover|taste-of-home)?\/?$/.test(pathname)
  const search = useMatch('/search')
  const showProfile = home ? pathname.startsWith('/taste-of-home') : !search && pathname !== '/me'
  return (
    <header inert={Boolean(search && new URLSearchParams(queryString).get('mode') === 'ai')} className={home ? 'discovery-header' : 'bg-white border-b border-line'}>
      <div className={home ? 'wrap discovery-header-content' : 'wrap header-content compact'}>
        <Link to="/" className="brand flex items-center gap-2">
          <img src="/canacross-map.svg" alt="" />
          CanAcross
        </Link>
        {home && (
          <div className="ca-search-launch"><Link className="discovery-search" to="/search" state={{ fromHome: true }} onClick={startSearch}>
            <span>{zh ? '搜索菜品或餐厅…' : "Search dishes or restaurants..."}</span>
          </Link>
            <Link className="ca-ai-toggle" to="/search?mode=ai" state={{ fromHome: true }} onClick={startSearch}><Search size={16} aria-hidden="true" />AI Search</Link>
          </div>
        )}
        {showProfile && (
          <label className="persona relative flex items-center justify-self-end">
            <img alt="" className="rounded-full" src={user.avatar} />
            <span className="font-bold">{user.name}</span>
            {user.id !== 'mine' && <span className="demo">Demo</span>}
            <ChevronDown size={16} strokeWidth={2.3} />
            <UserPicker {...props} />
          </label>
        )}
      </div>
    </header>
  )
}

function Greeting({ zh, discover }: { zh: boolean; discover: boolean }) {
  return (
    <section className="tea-welcome" aria-labelledby="welcome-title">
      <img className="tea-photo" src="/images/guangzhou-dim-sum.webp" alt="" />
      <div className="tea-copy">
        <h1 id="welcome-title">{zh ? '品味广州' : discover ? 'Taste Guangzhou' : 'TASTE GUANGZHOU'}</h1>
        <p className="tea-intro">{zh ? '发现符合你口味和饮食要求的广州菜。' : 'Find local dishes that fit your tastes and dietary needs.'}</p>
        <LocationButton zh={zh} />
      </div>
    </section>
  )
}

function App({ fromWelcome }: { fromWelcome: boolean }) {
  const [entryGuide, setEntryGuide] = useState(fromWelcome)
  const state = useProfile()
  const navigate = useNavigate()
  const { state: origin, pathname: path } = useLocation()
  const pathname = path.replace(/\/+$/, '') || '/'
  const [catalog, setCatalog] = useState<CatalogMeta | null>()
  useEffect(() => {
    if (import.meta.env.VITE_CATALOG === 'mock') return setCatalog(null)
    fetchCatalogMeta().then(setCatalog, () => setCatalog(null))
  }, [])
  const fromCard = origin?.fromDietaryCard === true
  const [editing, setEditing] = useState(false)
  const visit = useRestaurantVisit()
  const { userId, change, onCard, clearTaste } = visit
  const onSaved = pathname === '/saved'
  const background = useSavedReturn()
  const onDiscover = pathname === '/discover'
  const onHome = onDiscover || pathname === '/taste-of-home'
  const home = onHome || pathname === '/'
  const homeActive = home || (visit.onDetail && !visit.fromSearch)
  // Direct list and restaurant links support browsing before onboarding.
  const [direct, setDirect] = useState(visit.onDetail || visit.fromDetails || onHome || ['/scan', '/nearby', '/me', '/saved', '/settings'].includes(pathname))
  useEffect(() => {
    if (state.sync !== 'loading' && !state.showGuide) setDirect(false)
    if (state.showGuide && !direct) clearTaste()
  }, [state.showGuide, state.sync, direct, clearTaste])
  const [demoLanguage, setDemoLanguage] = useState<boolean>()
  const mine = useMemo(() => myPersona(state.profile), [state.profile])
  const { profiles, saveDemo } = useDemoProfiles()
  const persona = users.find(u => u.id === userId) ?? mine
  const profile = useMemo(() => effectiveProfile(persona, state.profile, profiles[persona.id]),
    [persona, state.profile, profiles])
  const user = persona === mine ? mine : { ...persona, name: profile.basicInfo.name || persona.name,
    avatar: profile.basicInfo.avatar, homeCountry: profile.basicInfo.country }
  function saveActive(next: typeof profile) {
    if (user === mine) state.save(next)
    else saveDemo(user.id, next)
  }
  function resetPreferences() {
    if (user !== mine) {
      saveDemo(user.id, buildProfile(profile.basicInfo, demoProfile(persona).answers))
      return
    }
    setDirect(false)
    state.save(null)
  }
  const zh = user === mine && !state.showGuide ? mine.language === 'zh-CN' : demoLanguage ?? mine.language === 'zh-CN'
  const picker = { user, mine, change, zh }
  // Keep temporary filters in memory across list/detail visits, scoped to the active answers.
  const scope = JSON.stringify([userId, profile.answers])
  const search = useMemo<{ current: SearchVisit | null }>(() => ({ current: null }), [scope])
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
  const searchVisit = visit.fromSearch && source?.key === origin?.searchKey && source?.userId === user.id
    ? source : undefined
  const searchIntent = searchVisit?.filters.interpreted
  const dietary = searchVisit?.dietary
  const searchNeeds = useMemo(() => catalogSearchNeeds(profile, searchIntent, dietary), [profile, searchIntent, dietary])
  const loading = <div className="loading-profile"><img src="/bowl.svg" alt="Beyond the Menu" /></div>
  if (state.sync === 'loading') return loading
  const activeProfile = searchProfile(profile, searchIntent, dietary)
  const fromList = visit.onDetail && (visit.fromDiscover || origin?.tasteList) && (origin?.tasteList?.userId ?? origin?.discoverUser) === userId
  const detailNeeds = fromList ? session.filters : undefined
  const firstVisit = entryGuide || (state.showGuide && !direct && !onCard && !fromCard)
  return (
    <Suspense fallback={loading}>
      <Header {...picker} startSearch={visit.startSearch} />
      {(editing || firstVisit) && <Suspense fallback={null}>
        <Onboarding initial={toGuide(profile).settings} zh={zh}
          onCancel={editing ? () => setEditing(false) : undefined}
          onComplete={settings => {
            const imported = fromGuide({ version: 1, initialized: true, settings })
            if (!imported) return false
            saveActive(buildProfile(profile.basicInfo, imported.answers))
            if (entryGuide) {
              setEntryGuide(false)
              navigate('/discover', { replace: true })
            }
            setEditing(false)
            return true
          }} />
      </Suspense>}
      <SavedProvider key={user.id} userId={user.id}>
      <main hidden={onSaved} data-discover={onDiscover || undefined} className={home ? 'wrap discovery-main' : 'wrap'}>
        <EligibilityProvider userId={user.id} profile={activeProfile}>
          {!firstVisit && catalog === null && import.meta.env.VITE_CATALOG !== 'mock' && (pathname === '/discover' || pathname === '/search') &&
            <p role="status">{zh ? '广州目录暂不可用，当前展示模拟数据。' : 'Guangzhou catalog unavailable. Showing mock data.'}</p>}
          {home && <Greeting zh={zh} discover={onDiscover} />}
          {onDiscover && catalog?.publicMenu && !firstVisit &&
            <Link className="merchant-menu-link" to="/restaurants/GZ_M_RONGJI">
              {zh ? '榕记点心 · 查看商家实时菜单' : 'Rong Ji Dim Sum · View live menu'} →
            </Link>}
          {!firstVisit && catalog && <Activity mode={onDiscover ? 'visible' : 'hidden'}>
            <Results key={scope} user={user} zh={zh}
              live={{ catalog, profile, filters: session.filters, restore: visit.nearbyEntry,
                setFilters: update => setSession(prev => ({ ...prev, filters: trackTasteChanges(prev.filters, update(prev.filters)) })) }} />
          </Activity>}
          {!firstVisit && <Routes location={background}>
            <Route path="/saved" element={null} />
            <Route path="/me" element={<Me {...picker} profile={profile} save={saveActive} editGuide={() => setEditing(true)} />} />
            <Route path="/" element={<Navigate replace to="/discover" />} />
            <Route path="/nearby" element={<Navigate replace to="/discover#nearby" />} />
            <Route path="/discover" element={catalog ? <></> : catalog === undefined ? loading :
              <Results key={user.id} user={user} zh={zh} discover={visit.discover} />} />
            <Route path="/taste-of-home" element={<TasteLayout zh={zh} />}>
              <Route index element={<TasteOfHomeRoute key={scope} user={user} zh={zh} taste={visit.taste} />} />
              <Route path="restaurants/:restaurantId" element={<RestaurantPage profile={profile} zh={zh}
                userId={user.id} back={visit.back} switchLanguage={switchLanguage} />} />
            </Route>
            <Route path="/scan" element={<ScanPage profile={profile} userId={userId} zh={zh} switchLanguage={switchLanguage} />} />
            <Route path="/dietary-card" element={<DietaryCardPage profile={profile} userId={user.id} zh={zh} />} />
            <Route path="/restaurants/GZ_M_RONGJI" element={
              <PublishedVenue key={user.id} profile={profile} zh={zh} userId={user.id} back={visit.back}
                filters={detailNeeds} searchNeeds={searchNeeds} switchLanguage={switchLanguage}
                saveScope={user !== mine ? undefined : (avoid, porkDetails) => {
                  const answers = profile.answers
                  const rest = answers.avoid.filter(s=>s!=='不吃猪肉')
                  state.save(buildProfile({...profile.basicInfo,language:zh?'zh-CN':'en'}, {
                    ...answers, avoid:avoid?[...rest,'不吃猪肉']:rest, porkDetails:avoid?porkDetails:[],
                    completed:[...new Set([...answers.completed,'diet'])],
                  }))
                }}/>
            } />
            <Route path="/restaurants/:restaurantId" element={background.pathname.startsWith('/restaurants/GZ_')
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
              <SettingsPage editGuide={() => setEditing(true)} resetPreferences={resetPreferences}
                key={userId} {...picker} state={{ ...state, profile }} setDemoLanguage={setDemoLanguage} fromCard={fromCard} />
            </>} />
            <Route path="/search" element={catalog === undefined ? loading : <SearchPage catalog={catalog} key={scope}
              initialDietary={catalog ? session.filters : undefined} userId={userId} zh={zh} visit={search} />} />
          </Routes>}
        </EligibilityProvider>
      </main>
      {onSaved && !firstVisit && <main className="wrap">
        <EligibilityProvider userId={user.id} profile={profile}><MySaves /></EligibilityProvider>
      </main>}
      </SavedProvider>
      <nav aria-label={zh ? '主导航' : 'Main'} className="fixed inset-x-0 bottom-0 flex justify-center bg-white border-t border-line">
        <Link to="/" className={homeActive ? 'active' : undefined} aria-current={homeActive ? 'page' : undefined} onClick={() => window.scrollTo(0, 0)}>
          <House />{zh ? '首页' : 'Home'}
        </Link>
        <NavLink to="/scan" state={{ tasteUser: userId }}><ScanLine />{zh ? '扫描' : 'Scan'}</NavLink>
        <NavLink to="/dietary-card" state={{ tasteUser: userId }}><IdCard />{zh ? '饮食卡' : 'Dietary Card'}</NavLink>
        <Link to="/me" state={{ tasteUser: user.id }}
          className={onSaved || pathname === '/me' || pathname === '/settings' ? 'active' : undefined}
          aria-current={pathname === '/me' ? 'page' : undefined} onClick={() => window.scrollTo(0, 0)}>
          <UserRound />Me
        </Link>
      </nav>
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><LandingEntry>{fromWelcome => <LocationProvider><App fromWelcome={fromWelcome} /></LocationProvider>}</LandingEntry></BrowserRouter></StrictMode>
)
