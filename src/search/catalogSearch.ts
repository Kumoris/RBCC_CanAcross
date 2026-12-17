import type { FlavorPreferenceId, MenuCategoryId } from '../api/catalogApi'
import type { Profile } from '../profile/guide'
import type { SearchFilters } from './search'
import type { Interpretation } from './searchIntent'

export function catalogSearchNeeds(profile: Profile, intent?: Interpretation) {
  return {
    extras: intent?.extras,
    overrideAllergens: intent?.additionalAllergens?.length
      ? [...new Set([...profile.answers.allergy, ...intent.additionalAllergens])] : undefined,
  }
}

export function catalogSearchParams(profile: Profile, query: string, filters: SearchFilters) {
  const { interpreted, dishes, cuisines, districts } = filters
  const common = {
    profile, ...catalogSearchNeeds(profile, interpreted),
    search: interpreted ? interpreted.search ?? '' : query.trim(),
    intensity: interpreted?.intensity, spiciness: interpreted?.spiciness,
    statusTab: 'all' as const,
  }
  const menu = {
    menuCategories: dishes.Category as MenuCategoryId[],
    flavorPreferences: dishes.Flavour as FlavorPreferenceId[],
    cookingMethods: dishes['Cooking Method'],
  }
  return {
    dishes: { ...common, ...menu, cuisines: interpreted ? cuisines : undefined },
    venues: { ...common, cuisines, districts, ...(interpreted ? menu : {}) },
  }
}
