import { SaveButton } from '../saved/useSavedDishes'
import { useLayoutEffect, useRef } from 'react'
import { ArrowRight, Check, Sparkles, Store, X } from 'lucide-react'
import type { Dish, DishResult, Ingredient, MatchingCriteria, Restaurant } from '../matching/types'
import { label } from '../profile/options'
import { useOpenRestaurant, type TasteList } from '../restaurant/navigation'
import { districtName, Photo, restaurantName } from '../restaurant/presentation'
import { DietaryCheck } from './DietaryCheck'
import { IngredientBreakdown } from './IngredientBreakdown'
import { comparisonName, DishTitle, dishTags, familiarComparison, formatDistance, tagLabel } from './dishPresentation'
import type { Extra } from './discoverFilters'
import './dish-details.css'

type Props = {
  item: DishResult
  restaurant: Restaurant
  ingredients: ReadonlyMap<string, Ingredient>
  distanceMeters?: number
  zh: boolean
  criteria: MatchingCriteria
  extras: Extra[]
  familiar?: string[]
  close: () => void
  userId: string
  cuisines: string[]
  review: boolean
  remember?: (list: TasteList & { dishId: string }) => void
}

function WhyYouMightLikeIt({ dish, tags, familiar, flavors, zh }: {
  dish: Dish; tags: string[]; familiar: string[]; flavors: string[]; zh: boolean
}) {
  const comparison = familiarComparison(dish, familiar)
  const preferences = flavors.map(value => label(value, false).toLowerCase())
  const matches = tags.filter(tag => preferences.includes(tag.toLowerCase()) ||
    flavors.includes(tagLabel(tag, true)) || tag === 'Sweet' && preferences.includes('slightly sweet'))
  if (!comparison && !matches.length) return null
  return <section className="dish-why">
    <h3><Sparkles size={19} aria-hidden="true" />{zh ? '你可能喜欢的原因' : 'Why you might like it'}</h3>
    {comparison && <p>{zh ? '类似于' + comparisonName(comparison) : comparison}</p>}
    {!!matches.length && <>
      <p>{zh ? '符合你的口味偏好' : 'Matches your taste preferences'}</p>
      <ul className="dish-attributes">
        {matches.map(tag => <li className="dish-tag" key={tag}><Check size={14} />{tagLabel(tag, zh)}</li>)}
      </ul>
    </>}
  </section>
}

export function DishDetails({ item, restaurant, ingredients, distanceMeters, zh, criteria, extras, familiar,
  close, userId, cuisines, review, remember }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const sheet = dialog.current!
    sheet.showModal()
    return () => sheet.close()
  }, [])
  const { dish } = item
  const link = useOpenRestaurant(dish.restaurantId, userId, cuisines, review,
    remember && (list => remember({ ...list, dishId: item.dishId })))
  const tags = dishTags(dish, true)
  const description = zh ? dish.descriptionZh : dish.descriptionEn
  const place = [restaurantName(restaurant, zh), districtName(restaurant, zh), formatDistance(distanceMeters)].filter(Boolean)
  return <dialog ref={dialog} className="dish-details" aria-labelledby="dish-heading"
    onCancel={close} onClick={event => { if (event.target === dialog.current) close() }}>
    <div className="dish-scroll" tabIndex={0}>
      <div className="dish-hero">
        <Photo src={dish.image} food />
        <SaveButton dishId={dish.id} venueId={dish.restaurantId} name={dish.nameEn || dish.nameZh} />
        <button aria-label={zh ? '关闭' : 'Close'} onClick={close}><X size={22} /></button>
      </div>
      <div className="dish-content">
        <DishTitle dish={dish} zh={zh} id="dish-heading" />
        {!!tags.length && <ul className="dish-attributes">
          {tags.map(tag => <li key={tag} className="dish-tag">{tagLabel(tag, zh)}</li>)}
        </ul>}
        {description && <p className="dish-description">{description}</p>}
        <p className="dish-place">
          <Store size={17} aria-hidden="true" />{place.join(' · ')}
          {restaurant.mock && <span className="demo">{zh ? '模拟' : 'Mock'}</span>}
        </p>
        {familiar && <WhyYouMightLikeIt dish={dish} tags={tags} familiar={familiar}
          flavors={criteria.preferences.flavors} zh={zh} />}
        <DietaryCheck item={item} criteria={criteria} extras={extras} zh={zh} />
        <IngredientBreakdown item={item} restaurant={restaurant} ingredients={ingredients} zh={zh} />
      </div>
    </div>
    {restaurant.id === dish.restaurantId && <footer>
      <a {...link}>{zh ? '查看餐厅' : 'View Restaurant'}<ArrowRight size={19} aria-hidden="true" /></a>
    </footer>}
  </dialog>
}
