import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowLeft, BadgeCheck, ChevronDown, CircleCheck, Compass, FileText, Heart,
  House, Leaf, MapPin, MoonStar, NutOff, Search, Settings, SlidersHorizontal,
  Sparkles, Store, Utensils, Waves, X,
} from 'lucide-react'
import { discover, tasteOfHome, users } from './lib/guide'
import confidenceLabels from './data/confidence.json'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { SettingsPage, UserPicker } from './profile/Settings'
import { useProfile } from './profile/useProfile'
import { myPersona, profilePlaces } from './profile/persona'
import type { Profile } from './profile/guide'

type Persona = typeof users[number]
type DishPick = ReturnType<typeof discover>[number]
type RestaurantPick = ReturnType<typeof tasteOfHome>[number]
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

function DishCard({ item }: { item: DishPick }) {
  const { dish, restaurant, confidence, comparison } = item
  const Icon = { merchant_confirmed: BadgeCheck, brand_disclosed: FileText, ai_inferred: Sparkles }[confidence]
  return (
    <article className="card">
      <div className="photo">
        <img src={dish.image} alt="" loading="lazy" />
        <span className={`badge ${confidence}`}><Icon size={16} />{confidenceLabels[confidence]}</span>
      </div>
      <div className="info">
        <h2>{dish.nameEn}</h2>
        <p lang="zh">{dish.nameZh}</p>
        <p className="meta"><Store size={16} />{restaurant.nameEn}</p>
        {comparison && <p className="comparison"><Sparkles size={15} />{comparison}</p>}
      </div>
      <footer><CircleCheck size={16} /><span><strong>No conflicts found</strong> · Please confirm with staff</span></footer>
    </article>
  )
}

function RestaurantCard({ item: { restaurant, count }, pending, zh }: { item: RestaurantPick; pending: boolean; zh: boolean }) {
  return (
    <Link to={`/restaurants/${restaurant.id}`} className="card restaurant">
      <div className="photo">
        <img src={restaurant.image} alt="" />
        {restaurant.halalCertified && <span className="badge"><MoonStar size={16} />{zh ? '清真认证' : 'Halal-certified'}</span>}
      </div>
      <div className="info">
        <h2>{restaurant.nameEn}</h2>
        <p lang="zh">{restaurant.nameZh}</p>
        <p className="meta"><MapPin size={16} />{restaurant.district} · {restaurant.cuisine} · {restaurant.priceLevel}</p>
      </div>
      <footer><Utensils size={16} />{zh ? count + (pending ? ' 道候选菜 · 待核实' : ' 道菜未发现冲突') :
        count + (count === 1 ? ' dish' : ' dishes') + (pending ? ' · Check with staff' : ' with no conflicts found')}</footer>
    </Link>
  )
}

function Home({ user, profile, zh, tab, setTab }: { user: Persona; profile: Profile; zh: boolean; tab: Tab; setTab: (next: Tab) => void }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const recommendations = discover(user)
  const mine = user.id === 'mine'
  const { places, missingVenue, pending } = mine ? profilePlaces(user, profile, recommendations) :
    { places: tasteOfHome(user, recommendations), missingVenue: false, pending: false }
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
        <button className="filters ml-auto" aria-label="Filters" onClick={() => sheet.current?.showModal()}>
          <SlidersHorizontal size={17} /><span className="hidden sm:inline">{zh ? '筛选' : 'Filters'}</span>
        </button>
      </div>
      {tab === 'home' && mine && <div className="taste-status">
        <Link to="/settings"><Settings size={16} />{user.homeCountry ? user.country : zh ? '选择国家或地区 · 当前显示全部菜系' : 'All cuisines · Set home country'}</Link>
        {missingVenue ? <p>{zh ? '暂时没有可核实整店要求的餐厅。以下仅供询问。' :
          'No verified venues for your requirements. These places still need confirmation.'}</p>
        : pending && <p>{zh ? '请向商家核实配料、额外要求和交叉接触情况。' :
          'Confirm ingredients, special requests and cross-contact with staff.'}</p>}
      </div>}
      <div className="cards grid sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {tab === 'discover' ? recommendations.map(item => <DishCard item={item} key={item.dish.id} />)
          : places.map(item => <RestaurantCard item={item} pending={pending || missingVenue} zh={zh} key={item.restaurant.id} />)}
        {tab === 'home' && !places.length && <p>{zh ? '当前条件下暂无候选餐厅。' : 'No restaurants match your current settings.'}</p>}
      </div>
      <dialog ref={sheet} aria-labelledby="filter-heading" onClick={event => {
        if (event.target === sheet.current) sheet.current.close()
      }}>
        <div className="relative p-12 text-center">
          <button className="absolute right-3 top-3 p-2" onClick={() => sheet.current?.close()} aria-label="Close filters"><X /></button>
          <SlidersHorizontal className="mx-auto mb-4" />
          <h2 id="filter-heading">{zh ? '筛选即将上线' : 'Filters coming soon'}</h2>
        </div>
      </dialog>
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
  const [userId, change] = useState('mine')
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
          <Route path="/" element={<Home user={user} profile={state.profile} zh={zh} tab={tab} setTab={setTab} />} />
          <Route path="/settings" element={<SettingsPage key={userId} {...picker} state={state} setDemoLanguage={setDemoLanguage} />} />
          <Route path="/search" element={<Placeholder title="Search" />} />
          <Route path="/restaurants/:id" element={<Placeholder title="Restaurant details" />} />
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
