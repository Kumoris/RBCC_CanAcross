import { branchCatalog, type TasteRequest, type TasteResult } from './guangzhou'
import { matchTaste } from './matchTaste'
import { photoCatalog, withDiningDirectory } from './venueDirectory'
import { blank } from '../profile/guide'

// Run the existing engine off the UI thread, once per set of requirements.
// Only a GET for the catalog leaves this browser. No profile goes to that endpoint.
self.onmessage = async ({ data: request }: MessageEvent<TasteRequest>) => {
  try {
    const response = await fetch('/api/v1/taste-of-home/catalog', { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw new Error('Catalog unavailable')
    const catalog = branchCatalog(await response.json())
    // Saved public-menu references still use their original branch and dish IDs.
    const data = request.view === 'saved' ? withDiningDirectory(catalog)
      : photoCatalog(catalog, new Set(request.unavailableImages))
    const { day, completed, restaurantMatching, crossCulturalRecommendation } = request
    const empty = blank()
    const profile = { ...empty, restaurantMatching, crossCulturalRecommendation,
      answers: { ...empty.answers, completed } }
    const result = matchTaste(profile, data, day)
    self.postMessage({ result, ingredients: data.ingredients, day } satisfies TasteResult)
  } catch {
    self.postMessage(null)
  }
}
