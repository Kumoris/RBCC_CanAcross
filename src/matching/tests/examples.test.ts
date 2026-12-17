import { expect, it } from 'vitest'
import input from '../../../docs/examples/matching-input.json'
import expected from '../../../docs/examples/matching-result.json'
import ranking from '../../../docs/examples/recommendation-input.json'
import { parseProfile } from '../../profile/document.js'
import { mockCatalog } from '../../data/mock'
import { matchRestaurants, recommendationInput, type Catalog, type MatchingProfile } from '..'

it('replays the independent JSON handoff with a v2 profile and an explicit cuisine requirement', () => {
  const profile: MatchingProfile = parseProfile(input.profile)
  expect(profile).toEqual(input.profile)
  profile.restaurantMatching.requiredCuisines = input.requiredCuisines
  const { restaurants, dishes, ingredients } = input.catalog as Catalog
  const result = matchRestaurants(profile, restaurants, dishes, ingredients)
  expect(JSON.parse(JSON.stringify(result))).toEqual(expected)
  expect(JSON.parse(JSON.stringify(recommendationInput(result)))).toEqual(ranking)
  const full = matchRestaurants(profile, mockCatalog.restaurants, mockCatalog.dishes, mockCatalog.ingredients)
  expect(full.summary).toEqual({ total: 14, matched: 1, pending: 0, excluded: 13 })
  expect(recommendationInput(full)).toEqual(recommendationInput(result))
})
