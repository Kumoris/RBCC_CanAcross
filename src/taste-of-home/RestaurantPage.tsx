import { Navigate, useLocation, useParams } from 'react-router-dom'
import { ContextCard } from '../dietary-card/DietaryCardPage'
import type { Profile } from '../profile/guide'
import { RestaurantDetails } from '../restaurant/RestaurantDetails'
import { TasteData } from './TasteLayout'
import { findRestaurant } from '../restaurant/presentation'
import { catalogId, directoryBranch } from './catalogBranches'

type Props = {
  profile: Profile
  userId: string
  zh: boolean
  back: () => void
  switchLanguage: () => void
}

export function RestaurantPage({ profile, ...props }: Props) {
  const { restaurantId } = useParams()
  const { state, search, hash } = useLocation()
  return <TasteData>{({ result, day, ingredients }) => {
    const id = catalogId(restaurantId)
    const venue = id && findRestaurant(result, id)
    if (venue && directoryBranch(venue.restaurant)?.oldId === restaurantId && !findRestaurant(result, restaurantId)) {
      return <Navigate replace state={state} to={{ pathname: '/taste-of-home/restaurants/' + id, search, hash }} />
    }
    return <RestaurantDetails {...props} profile={profile} result={result} day={day} ingredients={ingredients}
      communicationSlot={context => <ContextCard context={context} profile={profile} zh={props.zh} userId={props.userId} />} />
  }}</TasteData>
}
