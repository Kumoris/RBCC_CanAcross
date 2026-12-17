import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, MapPin, Search, Star, Store, Utensils } from 'lucide-react'
import { queryDishes, queryVenues, type DishCardItem, type VenueSummary } from './api/catalogApi'
import { DishDetailSheet } from './discover/DishDetailSheet'
import { DistanceFilter } from './location/DistanceFilter'
import { formatDistance, useUserLocation } from './location/LocationProvider'
import type { Profile } from './profile/guide'

export function SearchPage({ profile, zh }: { profile: Profile; zh: boolean }) {
  const navigate = useNavigate()
  const { location, radiusKm } = useUserLocation()
  const [term, setTerm] = useState('')
  const [venues, setVenues] = useState<VenueSummary[]>([])
  const [dishes, setDishes] = useState<DishCardItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedDish, setSelectedDish] = useState<DishCardItem | null>(null)

  useEffect(() => {
    const q = term.trim()
    if (!q) {
      setVenues([])
      setDishes([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const [vRes, dRes] = await Promise.all([
          queryVenues({ profile, lat: location.latWgs84, lon: location.lonWgs84, radiusKm, search: q, statusTab: 'all', limit: 15 }, controller.signal),
          queryDishes({ profile, lat: location.latWgs84, lon: location.lonWgs84, radiusKm, search: q, statusTab: 'all', limit: 15 }, controller.signal),
        ])
        setVenues(vRes.items)
        setDishes(dRes.items)
      } catch {
        // Ignore aborted
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [term, profile, location.latWgs84, location.lonWgs84, radiusKm])

  return (
    <section className="search-page">
      <div className="search-head">
        <Link to="/" className="search-back"><ArrowLeft size={18} />{zh ? '返回' : 'Back'}</Link>
        <h1>{zh ? '搜索广州餐厅与标准菜品' : 'Search Guangzhou restaurants & dishes'}</h1>
      </div>

      <div className="search-box-row">
        <label className="search-input-wrap">
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={term}
            onChange={e => setTerm(e.target.value)}
            placeholder={zh ? '输入菜名（如 虾饺 / 白切鸡 / 酸菜鱼）或餐厅/商圈名…' : 'Search dish (e.g. Har Gow / Char Siu) or restaurant…'}
          />
        </label>
        <DistanceFilter zh={zh} />
      </div>

      {!term.trim() ? (
        <p className="search-hint">
          {zh
            ? `将在「${location.labelZh}」${radiusKm ? `附近 ${radiusKm} km` : '全广州'}内按距离由近到远搜索 14,201 家数据齐全门店与 3,165 道标准菜。`
            : `Searches 14,201 complete Guangzhou venues and 3,165 dishes nearest-first from ${location.labelEn}.`}
        </p>
      ) : loading ? (
        <p className="search-hint">{zh ? '搜索中…' : 'Searching…'}</p>
      ) : (
        <div className="search-results-grid">
          <div>
            <h2><Utensils size={17} /> {zh ? `相关菜品（${dishes.length}）` : `Dishes (${dishes.length})`}</h2>
            {dishes.length === 0 ? (
              <p className="search-hint">{zh ? '当前距离内暂无匹配菜品' : 'No matching dishes in this radius'}</p>
            ) : (
              <div className="sheet-venue-list">
                {dishes.map(d => (
                  <button type="button" key={d.dishId} className="sheet-venue-row" onClick={() => setSelectedDish(d)}>
                    <div className="sheet-venue-main">
                      <strong>{zh ? d.nameZh : d.nameEn}</strong>
                      <span className="sheet-venue-sub">
                        {zh ? d.tasteTags.intensityZh : d.tasteTags.intensityEn}
                        {' · '}{zh ? d.tasteTags.spicinessZh : d.tasteTags.spicinessEn}
                        {' · '}<MapPin size={12} /><b>{formatDistance(d.nearestVenueDistanceMeters, zh)}</b>
                        {' · '}{zh ? `附近 ${d.nearbyVenueCount} 店` : `${d.nearbyVenueCount} nearby`}
                      </span>
                    </div>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2><Store size={17} /> {zh ? `相关餐厅（${venues.length}）` : `Restaurants (${venues.length})`}</h2>
            {venues.length === 0 ? (
              <p className="search-hint">{zh ? '当前距离内暂无匹配餐厅' : 'No matching restaurants in this radius'}</p>
            ) : (
              <div className="sheet-venue-list">
                {venues.map(v => (
                  <button
                    type="button"
                    key={v.venueId}
                    className="sheet-venue-row"
                    onClick={() => navigate(`/restaurants/${encodeURIComponent(v.venueId)}`)}
                  >
                    <div className="sheet-venue-main">
                      <strong>{zh ? v.nameZh : v.nameEn}</strong>
                      <span className="sheet-venue-sub">
                        <MapPin size={12} /><b>{formatDistance(v.distanceMeters, zh)}</b>
                        {' · '}{v.district}
                        {' · '}¥{Math.round(v.priceRmb)}/{zh ? '人' : 'pp'}
                        {' · '}<Star size={12} />{v.rating.toFixed(1)}
                      </span>
                    </div>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedDish && (
        <DishDetailSheet
          dishId={selectedDish.dishId}
          fallbackPhoto={selectedDish.nearestVenue?.coverPhoto}
          profile={profile}
          zh={zh}
          browse={false}
          showNearbyVenues
          close={() => setSelectedDish(null)}
        />
      )}
    </section>
  )
}
