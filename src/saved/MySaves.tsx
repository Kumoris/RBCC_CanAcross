import { useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, Store, Utensils } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useEligibilitySession } from '../eligibility/EligibilityProvider'
import { SavedDishes } from './SavedDishes'
import { SavedRestaurants } from './SavedRestaurants'
import { useSaves } from './useSavedDishes'
import '../profile/me.css'

export default function MySaves() {
  const { restaurants, dishes } = useSaves()
  const { userId } = useEligibilitySession()
  const navigate = useNavigate()
  const { search, state } = useLocation()
  const showDishes = new URLSearchParams(search).get('tab') === 'dishes'
  const [nearest, sort] = useState(false)
  const count = (showDishes ? dishes : restaurants).rows.length
  const category = showDishes ? 'dishes' : 'restaurants'

  return <section className="saved-page discover-page">
    <button className="me-link" onClick={() => state?.returnKey ? navigate(-1) : navigate('/me', { replace: true })}>
      <ArrowLeft size={18} />Back
    </button>
    <div className="me-heading">
      <h1>My saves</h1>
      {!!count && <label className="saved-sort"><span>Sort by</span>
        <select value={nearest ? 'nearest' : 'recent'} onChange={e => sort(e.target.value === 'nearest')}>
          <option value="recent">Recently saved</option><option value="nearest">Nearest</option>
        </select>
      </label>}
    </div>
    <div className="tabs saved-tabs" role="group" aria-label="Saved items">
      <button type="button" aria-pressed={!showDishes} onClick={() => showDishes && navigate('/saved', { replace: true, state })}>
        <Store aria-hidden="true" /> Restaurants ({restaurants.rows.length})
      </button>
      <button type="button" aria-pressed={showDishes} onClick={() => !showDishes && navigate('/saved?tab=dishes', { replace: true, state })}>
        <Utensils aria-hidden="true" /> Dishes ({dishes.rows.length})
      </button>
    </div>
    {!count && <div className="saved-empty">
      <Bookmark size={26} />
      <div><strong>No saved {category} yet</strong><p>Save {category} you’d like to try later.</p></div>
      <Link className="me-link" to={showDishes ? '/discover' : '/taste-of-home'} state={{ tasteUser: userId }}>
        Explore {category} <ArrowRight size={16} />
      </Link>
    </div>}
    {showDishes ? <SavedDishes nearest={nearest} /> : <SavedRestaurants nearest={nearest} />}
  </section>
}
