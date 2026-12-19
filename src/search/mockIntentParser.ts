import type { RadiusKm } from '../location/LocationProvider'
import type { Extra } from '../discover/discoverFilters'
import type { Tab } from './search'

export interface ParsedSearchIntent {
  intent: Tab
  search?: string
  cuisines?: string[]
  menuCategories?: string[]
  intensity?: 'light' | 'balanced' | 'bold'
  flavorPreferences?: string[]
  spiciness?: 'not_spicy' | 'spicy'
  radiusKm?: NonNullable<RadiusKm>
  extras?: Extra[]
  additionalAllergens?: string[]
  unsupportedRequirements?: string[]
}

const light: ParsedSearchIntent = {
  intent: 'dishes', cuisines: ['cantonese_cuisine'], intensity: 'light', extras: ['pork'],
}
const sweet: ParsedSearchIntent = { intent: 'dishes', flavorPreferences: ['sweet'], spiciness: 'not_spicy' }

const lightExample = ['Light Cantonese food without pork', '清淡的粤菜，不吃猪肉']
const sweetExample = ['Something sweet and not spicy', '想吃甜的，不要辣']
const japaneseExample = ['Japanese food within 3 km', '3 公里以内的日本料理']

function nearbySuggestion(location: string, zh: boolean) {
  return zh ? location + '附近的素食餐厅' : 'Vegetarian restaurants near ' + location
}

export function examples(location: string, zh: boolean) {
  const language = zh ? 1 : 0
  return [lightExample[language], nearbySuggestion(location, zh), sweetExample[language], japaneseExample[language]]
}

function normalize(query: string) {
  return query.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.,!?;:。，！？；：…]+$/u, '').trimEnd()
}

const demos = new Map<string, ParsedSearchIntent>()
function register(intent: ParsedSearchIntent, ...queries: string[]) {
  for (const query of queries) demos.set(normalize(query), intent)
}

register({ ...light, radiusKm: 3 },
  'I want light Cantonese food without pork within 3 km.', '我想吃三公里以内清淡的广东菜，不吃猪肉。',
  'I want light Cantonese food without pork within 3km.', '我想吃3公里以内清淡的广东菜，不吃猪肉。')
register(light, ...lightExample, 'I want light Cantonese food without pork.', '我想吃清淡的广东菜，不吃猪肉。', '想吃清淡的粤菜，不吃猪肉')
register({ ...sweet, additionalAllergens: ['花生'] },
  "I want something sweet and not spicy, but I'm allergic to peanuts.", '我想吃甜的，不要辣，但是我对花生过敏。',
  'I want something sweet and not spicy, but I’m allergic to peanuts.', '想吃甜的，不要辣，我对花生过敏')
register({ intent: 'restaurants', cuisines: ['pure_vegetarian_venue'], radiusKm: 3 },
  'Find me a vegetarian restaurant nearby.', '帮我找附近的素食餐厅。', 'Find a vegetarian restaurant nearby', '附近的素食餐厅')
register({ intent: 'restaurants', cuisines: ['japanese_cuisine'], radiusKm: 5 },
  'I want Japanese food within 5 km.', '我想吃五公里以内的日本料理。', 'I want Japanese food within 5km', '我想吃5公里以内的日本料理')
register({ intent: 'dishes', menuCategories: ['Snacks'], cuisines: ['cantonese_cuisine'], extras: ['beef'] },
  'I want some Cantonese snacks without beef.', '我想吃广东小吃，不吃牛肉。',
  'Cantonese snacks without beef', '想吃广东小吃，不吃牛肉')
register({ intent: 'restaurants', cuisines: ['japanese_cuisine'], radiusKm: 3 }, ...japaneseExample)
register(sweet, ...sweetExample, 'I want something sweet and not spicy', '我想吃甜的，不要辣')
register({ intent: 'dishes', intensity: 'light', extras: ['pork', 'seafood'] },
  'I want something light without pork or seafood.', '想吃清淡一点的，不吃猪肉和海鲜。',
  'Something light without pork or seafood', '我想吃清淡一点的，不吃猪肉和海鲜')
register({ intent: 'dishes', search: '芒果', menuCategories: ['DessertsAndDrinks'] },
  'I want a mango dessert.', '我想吃芒果甜品。', 'Find me a mango dessert', '想吃芒果甜品')
register({ intent: 'restaurants', cuisines: ['sichuan_hunan_hotpot'], spiciness: 'spicy' },
  'Find me a spicy Sichuan restaurant.', '我想找一家辣的川菜馆。',
  'Find a spicy Sichuan restaurant', '帮我找一家辣的川菜馆')
register({ intent: 'restaurants', cuisines: ['cantonese_cuisine'], unsupportedRequirements: ['Price', 'Open now'] },
  'Find me a cheap Cantonese restaurant that is open now.', '帮我找一家现在营业的便宜粤菜馆。',
  'Find a cheap Cantonese restaurant open now', '找一家现在营业的便宜粤菜馆')

export async function parseSearchIntent(query: string, location?: string): Promise<ParsedSearchIntent | null> {
  if (location && [true, false].some(zh => normalize(query) === normalize(nearbySuggestion(location, zh)))) {
    return { intent: 'restaurants', cuisines: ['pure_vegetarian_venue'] }
  }
  const intent = demos.get(normalize(query))
  return intent ? structuredClone(intent) : null
}
