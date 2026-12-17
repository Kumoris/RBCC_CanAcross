import { ContextCard } from '../dietary-card/DietaryCardPage'
import type { Profile } from '../profile/guide'
import { RestaurantDetails } from '../restaurant/RestaurantDetails'
import { useEligibility } from '../eligibility/EligibilityProvider'

type Props = {
  profile: Profile
  userId: string
  zh: boolean
  back: () => void
  switchLanguage: () => void
}

export function RestaurantPage({ profile, ...props }: Props) {
  const { result, day } = useEligibility()
  return <RestaurantDetails {...props} result={result} day={day}
    communicationSlot={context => <ContextCard context={context} profile={profile} zh={props.zh} userId={props.userId} />} />
}
