import { describe, expect, it } from 'vitest'
import { examples, parseSearchIntent, type ParsedSearchIntent } from './mockIntentParser'

const cases: [string, string, ParsedSearchIntent][] = [
  ['I want light Cantonese food without pork within 3 km.', '我想吃三公里以内清淡的广东菜，不吃猪肉。',
    { intent: 'dishes', cuisines: ['cantonese_cuisine'], intensity: 'light', extras: ['pork'], radiusKm: 3 }],
  ['I want light Cantonese food without pork.', '我想吃清淡的广东菜，不吃猪肉。',
    { intent: 'dishes', cuisines: ['cantonese_cuisine'], intensity: 'light', extras: ['pork'] }],
  ["I want something sweet and not spicy, but I'm allergic to peanuts.", '我想吃甜的，不要辣，但是我对花生过敏。',
    { intent: 'dishes', flavorPreferences: ['sweet'], spiciness: 'not_spicy', additionalAllergens: ['花生'] }],
  ['Find me a vegetarian restaurant nearby.', '帮我找附近的素食餐厅。',
    { intent: 'restaurants', cuisines: ['pure_vegetarian_venue'], radiusKm: 3 }],
  ['I want Japanese food within 5 km.', '我想吃五公里以内的日本料理。',
    { intent: 'restaurants', cuisines: ['japanese_cuisine'], radiusKm: 5 }],
  ['I want some Cantonese snacks without beef.', '我想吃广东小吃，不吃牛肉。',
    { intent: 'dishes', cuisines: ['cantonese_cuisine'], menuCategories: ['Snacks'], extras: ['beef'] }],
  ['Something sweet and not spicy.', '想吃甜的，不要辣。',
    { intent: 'dishes', flavorPreferences: ['sweet'], spiciness: 'not_spicy' }],
  ['I want something light without pork or seafood.', '想吃清淡一点的，不吃猪肉和海鲜。',
    { intent: 'dishes', intensity: 'light', extras: ['pork', 'seafood'] }],
  ['I want a mango dessert.', '我想吃芒果甜品。',
    { intent: 'dishes', search: '芒果', menuCategories: ['DessertsAndDrinks'] }],
  ['Find me a spicy Sichuan restaurant.', '我想找一家辣的川菜馆。',
    { intent: 'restaurants', cuisines: ['sichuan_hunan_hotpot'], spiciness: 'spicy' }],
  ['Find me a cheap Cantonese restaurant that is open now.', '帮我找一家现在营业的便宜粤菜馆。',
    { intent: 'restaurants', cuisines: ['cantonese_cuisine'], unsupportedRequirements: ['Price', 'Open now'] }],
]

describe('Demo interpretation', () => {
  it.each(cases)('returns only requested fields in both languages for %s', async (en, zh, expected) => {
    expect(await parseSearchIntent(en)).toEqual(expected)
    expect(await parseSearchIntent(zh)).toEqual(expected)
  })

  it('normalizes whitespace, case and trailing punctuation without guessing partial matches', async () => {
    expect(await parseSearchIntent('  I WANT   a\tMango Dessert ?!  ')).toEqual(await parseSearchIntent('我想吃芒果甜品！'))
    for (const query of ['', 'mango', '芒果', 'I want a mango dessert without dairy', '想吃甜的，不要辣。花生过敏']) {
      expect(await parseSearchIntent(query)).toBeNull()
    }
  })

  it('recognizes every suggestion and returns independent data for repeated searches', async () => {
    for (const zh of [true, false]) {
      const location = zh ? '广州南站' : 'South Station'
      const suggestions = examples(location, zh)
      for (const query of suggestions) expect(await parseSearchIntent(query, location)).not.toBeNull()
      expect(await parseSearchIntent(suggestions[1], location)).toEqual({
        intent: 'restaurants', cuisines: ['pure_vegetarian_venue'],
      })
      expect(await parseSearchIntent(suggestions[1], 'another location')).toBeNull()
      expect(await parseSearchIntent(suggestions[3])).toMatchObject({ radiusKm: 3 })
    }
    const [light] = examples('South Station', false)
    const first = await parseSearchIntent(light)
    first!.extras!.pop()
    expect((await parseSearchIntent(light))?.extras).toEqual(['pork'])
  })
})
