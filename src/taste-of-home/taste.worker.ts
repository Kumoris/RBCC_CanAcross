import { branchCatalog, tasteProfile, type TasteRequest, type TasteResult } from './guangzhou'
import { checkEligibility } from '../eligibility/check'
import { blank } from '../profile/guide'
import { recipePreview } from './recipePreview'

// Run the existing engine off the UI thread, once per set of requirements.
// Only a GET for the catalog leaves this browser. No profile goes to that endpoint.
self.onmessage = async ({ data: request }: MessageEvent<TasteRequest>) => {
  try {
    const response = await fetch('/api/v1/taste-of-home/catalog', { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw new Error('Catalog unavailable')
    const data = branchCatalog(await response.json())
    const { day, completed, restaurantMatching, crossCulturalRecommendation } = request
    const empty = blank()
    const profile = tasteProfile({ ...empty, restaurantMatching, crossCulturalRecommendation,
      answers: { ...empty.answers, completed } })
    const result = recipePreview(checkEligibility(profile, { data, asOf: day }))
    self.postMessage({ result, ingredients: data.ingredients, day } satisfies TasteResult)
  } catch {
    self.postMessage(null)
  }
}
