import { memo, useState } from 'react'
import { BadgeCheck, FileText, Sparkles, Store, CircleCheck } from 'lucide-react'
import DiscoverFilters from './FilterBar'
import { discover } from './guide'
import { defaultMode, emptyFilters, filterDishes, orderDishes, profileNeeds, shuffledOrder, toggleFilter, type Ordering } from './discoverFilters'
import { discoverUser } from './profile'
import type { Profile } from '../profile/guide'
import type { Persona } from '../profile/persona'
import confidenceLabels from '../data/confidence.json'
import './discover.css'

type DishPick = ReturnType<typeof discover>[number]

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
      <footer><CircleCheck size={16} /><span><strong>Ingredient screening</strong> · Confirm ingredients and venue requirements with staff</span></footer>
    </article>
  )
}

export const Discover = memo(function Discover({ persona, profile }: { persona: Persona; profile: Profile }) {
  const user = discoverUser(persona, profile)
  const [needs, setNeeds] = useState(() => profileNeeds(user))
  const recommendations = discover({ ...user, ...needs })
  const [filters, setFilters] = useState(emptyFilters)
  const [ordering, setOrdering] = useState<Ordering>(() =>
    defaultMode(user) === 'familiar' ? { mode: 'familiar' } : shuffledOrder(recommendations, 'surprise')
  )
  const visible = orderDishes(filterDishes(recommendations, filters), ordering)
  const clearFilters = () => setFilters(emptyFilters)
  return <>
    <DiscoverFilters user={user} filters={filters} mode={ordering.mode}
        needs={needs} onNeedsChange={setNeeds}
        onMode={mode => setOrdering(mode === 'familiar' ? { mode } : shuffledOrder(recommendations, mode, visible))}
        canShuffle={visible.length > 1}
        onShuffle={() => setOrdering(shuffledOrder(recommendations, ordering.mode, visible))}
        onToggle={(label, option) => setFilters(current => toggleFilter(current, label, option))}
        onClear={clearFilters} />
    <div className="cards grid sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
      {visible.map(item => <DishCard item={item} key={item.dish.id} />)}
      {!visible.length && <div className="discover-empty col-span-full text-center">
        <h2>No dishes match your current filters.</h2>
        <button className="clear-filters" onClick={clearFilters}>Clear filters</button>
      </div>}
    </div>
  </>
})
