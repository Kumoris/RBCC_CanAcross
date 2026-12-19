import { SaveVenueButton } from '../saved/useSavedDishes'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { fetchVenueDetail, type VenueDetailResponse } from '../api/catalogApi'
import { allergenName } from '../discover/filters/model'
import { useUserLocation } from '../location/LocationProvider'
import type { DishResult, Restaurant } from '../matching'
import { blank, type Profile } from '../profile/guide'
import { dietaryLabels } from '../profile/options'
import { CatalogLocationActions } from '../taste-of-home/CatalogLocationActions'
import { DesktopMenu, tasteDescription } from '../taste-of-home/CatalogVenueMenu'
import { DietaryBanner, KitchenRisks, VenueOverview } from '../taste-of-home/DesktopVenue'
import { RecipeMatchNotice } from '../taste-of-home/RecipeMatchNotice'
import type { DiningScope } from '../taste-of-home/dining'
import { dishEvidence } from '../taste-of-home/matchEvidence'
import { ingredientList, MenuItemDetails, type MenuProps } from './MenuItemDetails'
import { districtName, reasons, restaurantCuisine, restaurantName, VenuePhoto } from './presentation'
import { recipeLabels } from './recipeEvidence'
import { RestaurantFactRows } from './RestaurantFacts'
import { RestaurantLocationActions } from './RestaurantLocation'

type Props = MenuProps & {
  alternative?: DiningScope
  profile?: Profile
  userId: string
  day: string
  back: () => void
  backText: string
  language: ReactNode
}

// The Taste of Home snapshot omits taste tags, distance, map coordinates and kitchen notes.
// Request only public catalog information. Keep all decisions and menu IDs from the worker.
function useCatalogInfo(restaurant: Restaurant) {
  const { location: { latWgs84: lat, lonWgs84: lon } } = useUserLocation()
  const [info, setInfo] = useState<VenueDetailResponse>()
  const id = restaurant.evidence === 'gz_venue' && !restaurant.mock ? restaurant.id : undefined
  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    fetchVenueDetail(id, { profile: blank(), lat, lon }, controller.signal)
      .then(data => { if (!controller.signal.aborted && data.venue.venueId === id) setInfo(data) })
      .catch(() => { if (!controller.signal.aborted) setInfo(undefined) })
    return () => controller.abort()
  }, [id, lat, lon])
  return info?.venue.venueId === id ? info : undefined
}

export function DesktopRestaurant(props: Props) {
  const { venue, criteria, dictionary, zh, day, userId, profile, back, backText, language } = props
  const r = venue.restaurant
  const info = useCatalogInfo(r)
  const [selected, select] = useState<DishResult>()
  const checked = criteria.mode !== 'browse'
  const overview = {
    nameZh: restaurantName(r, true), nameEn: restaurantName(r, false),
    cuisineZh: restaurantCuisine(r, true) ?? '', cuisineEn: restaurantCuisine(r, false) ?? '',
    district: districtName(r, zh), businessArea: r.businessArea, zoneName: info?.venue.zoneName,
    address: r.address, openingHours: r.openingHours, phones: info?.venue.phones ?? (r.phone ? [r.phone] : []),
    priceLabel: r.priceLevel, priceRmb: r.priceRmb, rating: info?.venue.rating ?? r.rating,
    distanceMeters: info?.venue.distanceMeters ?? r.distanceMeters,
    badges: r.mock ? ['Mock'] : info?.venue.badges ?? r.badges ?? [], signageBadges: info?.venue.signageBadges ?? [],
  }
  const actions = info && r.address?.trim() && info.venue.address === r.address
    && Number.isFinite(info.venue.lonGcj02) && Number.isFinite(info.venue.latGcj02)
    ? <CatalogLocationActions venue={info.venue} zh={zh} desktop />
    : <RestaurantLocationActions restaurant={r} zh={zh} />
  const tastes = new Map(info?.dishes.map(d => [r.id + '::' + d.dishId, d.tasteTags]))
  const dishes = venue.dishes.map(item => {
    const { dish, dishId, status } = item
    const ingredients = dish.ingredientEvidence === 'gz_standard_recipe'
      ? recipeLabels(dish.ingredients ?? [], dictionary) : dish.ingredients ?? []
    const taste = tastes.get(dishId)
    const evidence = dishEvidence(item, zh)
    return {
      dishId, status, nameEn: dish.nameEn, nameZh: dish.nameZh, image: dish.image, price: dish.price,
      description: taste ? tasteDescription(taste, zh) : ingredientList(ingredients.slice(0, 3), zh, dictionary),
      statusLabel: evidence.label, reason: evidence.reason,
      select: () => select(item),
    }
  })
  return <>
    <div className="venue-tools">
      <button type="button" onClick={back}><ArrowLeft size={19} />{backText}</button>
      <SaveVenueButton venueId={r.id} zh={zh} />
      {language}
    </div>
    <VenueOverview venue={overview} zh={zh} cover={<VenuePhoto item={venue} zh={zh} />} locationActions={actions} />
    <div className="venue-context">
      <DietaryBanner zh={zh} userId={userId} restricted={checked} status={venue.status}
        labels={criteria.mode === 'restricted' && profile ? dietaryLabels({ ...profile.answers, allergy: profile.answers.allergy.map(allergenName) }, zh) : []}
        checks={reasons(venue, zh)} count={venue.matchedDishCount}>
        {criteria.mode === 'unrestricted' && <p>{zh ? '已选择无饮食限制。' : 'No restrictions selected.'}</p>}
        <RecipeMatchNotice item={venue} zh={zh} alternative={props.alternative} />
      </DietaryBanner>
      <KitchenRisks zh={zh} risks={info?.venue.kitchenRiskPriors}>
        <RestaurantFactRows restaurant={r} day={day} zh={zh} />
      </KitchenRisks>
    </div>
    <DesktopMenu dishes={dishes} zh={zh} restricted={checked}
      notice={r.evidence === 'gz_venue' ? (zh ? '以下为标准菜谱，未经门店核实。' : 'Standard recipes, not verified by the restaurant.') : undefined} />
    {selected && <MenuItemDetails {...props} item={selected} close={() => select(undefined)} />}
  </>
}
