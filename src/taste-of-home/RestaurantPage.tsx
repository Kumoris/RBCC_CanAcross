import { ContextCard } from '../dietary-card/DietaryCardPage'
import type { Profile } from '../profile/guide'
import { RestaurantDetails } from '../restaurant/RestaurantDetails'
import { TasteData } from './TasteLayout'

type Props = {
  profile: Profile
  userId: string
  zh: boolean
  back: () => void
  switchLanguage: () => void
}

export function RestaurantPage({ profile, ...props }: Props) {
  return <TasteData>{({ result, day, ingredients }) =>
    <RestaurantDetails {...props} profile={profile} result={result} day={day} ingredients={ingredients}
      communicationSlot={context => <ContextCard context={context} profile={profile} zh={props.zh} userId={props.userId} />} />
  }</TasteData>
}
