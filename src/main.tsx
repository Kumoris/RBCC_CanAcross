import { MY, GB, VN, US } from 'country-flag-icons/react/3x2'
import { StrictMode, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom'
import {
  ArrowLeft, BadgeCheck, ChevronDown, CircleCheck, Compass, FileText, Heart,
  House, Leaf, MapPin, MoonStar, NutOff, Search, Settings, SlidersHorizontal,
  Sparkles, Store, Utensils, Waves, X,
} from 'lucide-react'
import { discover, tasteOfHome, users } from './lib/guide'
import DiscoverFilters from './DiscoverFilters'
import {
  defaultMode, emptyFilters, filterDishes, orderDishes, profileNeeds, shuffledOrder, toggleFilter, type Ordering,
} from './lib/discoverFilters'
import confidenceLabels from './data/confidence.json'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'

type Persona = typeof users[number]
type DishPick = ReturnType<typeof discover>[number]
type RestaurantPick = ReturnType<typeof tasteOfHome>[number]
type Tab = 'discover' | 'home'
const flags: Record<string, typeof MY> = { MY, GB, VN, US }

function Header({ user, changeUser }: { user: Persona; changeUser: (user: Persona) => void }) {
  return (
    <header className="bg-white border-b border-line">
      <div className="wrap header-content">
        <Link to="/" className="brand flex items-center gap-2">
          <img src="/bowl.svg" alt="" />
          Beyond the Menu
        </Link>
        <Link className="search flex items-center gap-3" to="/search">
          <Search size={20} /> Search restaurants or dishes
        </Link>
        <label className="persona relative flex items-center justify-self-end">
          <img alt="" className="rounded-full" src={user.avatar} />
          <span className="font-bold">{user.name}</span>
          <span className="demo">Demo</span>
          <ChevronDown size={16} strokeWidth={2.3} />
          <select className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="Demo persona"
            value={user.id} onChange={e => changeUser(users.find(u => u.id === e.target.value)!)}>
            {users.map(u => <option key={u.id} value={u.id}>{u.name} · {u.profile}</option>)}
          </select>
        </label>
      </div>
    </header>
  )
}

function Greeting({ user }: { user: Persona }) {
  const Flag = flags[user.homeCountry]
  const ProfileIcon = user.templates.includes('halal') ? MoonStar :
    user.allergens.length ? NutOff : user.likes?.length ? Waves : Leaf
  return (
    <section className="greeting flex flex-col items-start justify-center">
      <p className="location flex items-center gap-1.5"><MapPin size={16} strokeWidth={2.5} /> Guangzhou, China</p>
      <h1 className="relative">Hello, {user.name}!
        <svg aria-hidden="true" viewBox="0 0 36 36" className="rays" fill="none" stroke="#ee783f" strokeWidth="4" strokeLinecap="round">
          <path d="m5 15 4-11m5 17 13-12m-8 21 12-2"/>
        </svg>
      </h1>
      <div className="profile flex items-center">
        <span>{Flag && <Flag className="flag" aria-hidden="true" />}{user.country}</span>
        <span><ProfileIcon size={16} />{user.profile}</span>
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

function RestaurantCard({ item: { restaurant, count } }: { item: RestaurantPick }) {
  return (
    <Link to={`/restaurants/${restaurant.id}`} className="card restaurant">
      <div className="photo">
        <img src={restaurant.image} alt="" />
        {restaurant.halalCertified && <span className="badge"><MoonStar size={16} />Halal-certified</span>}
      </div>
      <div className="info">
        <h2>{restaurant.nameEn}</h2>
        <p lang="zh">{restaurant.nameZh}</p>
        <p className="meta"><MapPin size={16} />{restaurant.district} · {restaurant.cuisine} · {restaurant.priceLevel}</p>
      </div>
      <footer><Utensils size={16} />{count} {count === 1 ? 'dish' : 'dishes'} with no conflicts found</footer>
    </Link>
  )
}

function Home({ user, tab, setTab }: { user: Persona; tab: Tab; setTab: (next: Tab) => void }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const [needs, setNeeds] = useState(() => profileNeeds(user))
  const recommendations = discover({ ...user, ...needs })
  const places = tab === 'home' ? tasteOfHome(user) : []
  const [filters, setFilters] = useState(emptyFilters)
  const [ordering, setOrdering] = useState<Ordering>(() =>
    defaultMode(user) === 'familiar' ? { mode: 'familiar' } : shuffledOrder(recommendations, 'surprise')
  )
  const visible = orderDishes(filterDishes(recommendations, filters), ordering)
  const clearFilters = () => setFilters(emptyFilters)
  return (
    <>
      <Greeting user={user} />
      <div className="toolbar flex items-center">
        <div className="tabs flex" role="group" aria-label="Recommendations">
          <button aria-pressed={tab === 'discover'} onClick={() => setTab('discover')}>
            <Compass /> Discover Guangzhou
          </button>
          <button aria-pressed={tab === 'home'} onClick={() => setTab('home')}>
            <Heart /> Taste of Home
          </button>
        </div>
        {tab === 'home' && <button className="filters ml-auto" aria-label="Filters" onClick={() => sheet.current?.showModal()}>
          <SlidersHorizontal size={17} /><span className="hidden sm:inline">Filters</span>
        </button>}
      </div>
      {tab === 'discover' && <DiscoverFilters user={user} filters={filters} mode={ordering.mode}
        needs={needs} onNeedsChange={setNeeds}
        onMode={mode => setOrdering(mode === 'familiar' ? { mode } : shuffledOrder(recommendations, mode, visible))}
        canShuffle={visible.length > 1}
        onShuffle={() => setOrdering(shuffledOrder(recommendations, ordering.mode, visible))}
        onToggle={(label, option) => setFilters(current => toggleFilter(current, label, option))}
        onClear={clearFilters} />}
      <div className="cards grid sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {tab === 'discover' ? visible.map(item => <DishCard item={item} key={item.dish.id} />)
          : places.map(item => <RestaurantCard item={item} key={item.restaurant.id} />)}
        {tab === 'discover' && !visible.length && <div className="discover-empty col-span-full text-center">
          <h2>No dishes match your current filters.</h2>
          <p>Try removing some optional filters. Your dietary needs will stay applied.</p>
          <button className="clear-filters" onClick={clearFilters}>Clear filters</button>
        </div>}
        {tab === 'home' && !places.length && <p>We don't have restaurants from your home country yet.</p>}
      </div>
      <dialog ref={sheet} aria-labelledby="filter-heading" onClick={event => {
        if (event.target === sheet.current) sheet.current.close()
      }}>
        <div className="relative p-12 text-center">
          <button className="absolute right-3 top-3 p-2" onClick={() => sheet.current?.close()} aria-label="Close filters"><X /></button>
          <SlidersHorizontal className="mx-auto mb-4" />
          <h2 id="filter-heading">Filters coming soon</h2>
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
  const [user, setUser] = useState(users[0])
  const [tab, setTab] = useState<Tab>('discover')
  return (
    <>
      <Header user={user} changeUser={setUser} />
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Home key={user.id} user={user} tab={tab} setTab={setTab} />} />
          <Route path="/settings" element={<Placeholder title="Settings" />} />
          <Route path="/search" element={<Placeholder title="Search" />} />
          <Route path="/restaurants/:id" element={<Placeholder title="Restaurant details" />} />
        </Routes>
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex justify-center bg-white border-t border-line">
        <NavLink to="/" onClick={() => window.scrollTo(0, 0)}>
          <House />Home
        </NavLink>
        <NavLink to="/settings"><Settings />Settings</NavLink>
      </nav>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>
)
