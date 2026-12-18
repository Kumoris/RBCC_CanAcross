import { describe, expect, it } from 'vitest'
import { mockCatalog } from '../data/mock'
import { toggleFilter } from '../discover/discoverFilters'
import { checkEligibility } from '../eligibility/check'
import type { Catalog, Dish, Restaurant } from '../matching/types'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import type { Answers } from '../profile/guide'
import { clearFilters, noFilters, normalize, searchCatalog, summary, type SearchFilters } from './search'

function session(data: Catalog = mockCatalog, answers: Partial<Answers> = { completed: ['diet'] }) {
  const profile = buildProfile({ ...fallbackInfo, country: 'US' }, normalizeAnswers(answers))
  const result = checkEligibility(profile, { data })
  const ingredients = new Map(data.ingredients.map(i => [i.id, i]))
  return (query: string, filters?: SearchFilters) => searchCatalog(result, ingredients, query, filters)
}
const search = session()
const ids = (q: string) => search(q).dishes.matches.map(d => d.dishId)
const place: Restaurant = { id: 'shop', nameEn: 'Tea Shop', nameZh: '茶楼' }
const dish: Dish = { id: 'plate', restaurantId: 'shop', nameEn: 'Bánh Cuốn', nameZh: '越南卷粉',
  ingredients: ['rice'], ingredientStatus: 'complete' }
const sample: Catalog = { restaurants: [place], dishes: [dish], ingredients: mockCatalog.ingredients }

describe('Local search', () => {
  it('normalizes case, surrounding spaces, full-width letters, accents and combining marks', () => {
    expect(normalize('  ＢáNH cuốn ')).toBe('banh cuon')
    expect(session(sample)('banh cuon').dishes.matches[0].dishId).toBe('plate')
    expect(ids('  MaNGO  ')).toContain('saffron-sago')
    expect(ids('egg')).toContain('tarts')
    expect(ids('蛋挞')).toEqual(['tarts'])
    expect(ids('dan ta')).toEqual([])
  })

  it('ranks exact, prefix, substring and metadata matches once each with stable ties', () => {
    const names = ['Steamed bun', 'Rice rolls', 'Rice', 'Rice noodles', 'Fried rice']
    const data = { ...sample, dishes: names.map((nameEn, i) => ({ ...dish, nameEn, id: String(i) })) }
    const results = session(data)('rice').dishes.matches
    expect(results.map(row => row.dishId)).toEqual(['2', '1', '3', '4', '0'])
    expect(results.map(row => row.score)).toEqual([4, 3, 3, 2, 1])
  })

  it('keeps separate venues serving identically named dishes and ignores duplicate rows', () => {
    const other = { ...place, id: 'other' }
    const data = { ...sample, restaurants: [place, place, other], dishes: [dish, dish, { ...dish, id: 'two', restaurantId: other.id }] }
    expect(session(data)('卷粉').dishes.matches.map(r => r.restaurantId)).toEqual(['shop', 'other'])
    expect(session(data)('tea').restaurants.matches).toHaveLength(2)
  })

  it('applies distance and nearest ordering to plain keywords without changing the match status', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const result = checkEligibility(profile, { data: mockCatalog })
    const ingredients = new Map(mockCatalog.ingredients.map(item => [item.id, item]))
    const near = searchCatalog(result, ingredients, 'a', noFilters, { radiusKm: 1, nearest: true })
    expect(near.restaurants.matches.map(r => r.restaurantId)).toEqual(['diner', 'palm'])
    expect(near.dishes.matches.length).toBeGreaterThan(0)
    expect(near.dishes.matches.every(row => ['diner', 'palm'].includes(row.restaurantId))).toBe(true)
    expect(near.dishes.matches.every(row => row.status === 'MATCHED')).toBe(true)
  })

  it('resolves ingredient names including compound recipes and oils without indexing IDs', () => {
    expect(ids('coconut milk')).toContain('saffron-sago')
    expect(ids('椰奶')).toContain('saffron-sago')
    expect(ids('coconut_milk')).toEqual([])
    expect(ids('dried shrimp')).toContain('tide-fish')
    expect(ids('peanut oil')).toContain('pepper-chicken')
  })

  it('uses the bilingual category, flavour and method labels, without comparison text or texture', () => {
    expect(ids('snacks')).toContain('rolls')
    expect(ids('甜味')).toContain('douhua')
    expect(ids('stir-fried')).toContain('saffron-greens')
    expect(ids('蒸')).toContain('tide-fish')
    expect(ids('silky')).toEqual([])
    expect(ids('banh cuon')).toEqual([])
  })

  it('searches the entire catalog by venue name, cuisine, tags and district irrespective of home country', () => {
    expect(search('jade kopitiam').restaurants.matches[0].score).toBe(4)
    expect(search('香厨').restaurants.matches[0].restaurantId).toBe('palm')
    expect(search('cafe').restaurants.matches.map(r => r.restaurantId)).toContain('jade')
    expect(search('印度菜').restaurants.matches).toHaveLength(3)
    expect(search('天河').restaurants.matches.map(r => r.restaurantId)).toContain('palm')
  })

  it('filters by cuisine display name when the catalog has no cuisine tags', () => {
    const data = { ...sample, restaurants: [{ ...place, cuisine: 'Cantonese' }] }
    const find = session(data)
    expect(find('粤菜', { ...noFilters, cuisines: ['cantonese'] }).restaurants.matches).toHaveLength(1)
    expect(find('茶楼', { ...noFilters, cuisines: ['indian'] }).restaurants.matches).toHaveLength(0)
  })

  it('uses optional restaurant metadata in a menu-free catalog without creating dishes', () => {
    const r = { ...place, displayName: 'Pearl Garden', businessArea: '北京路', signatureDishesRaw: ['虾饺', '茶点'] }
    const find = session({ restaurants: [r], dishes: [], ingredients: [] })
    for (const word of ['pearl', '北京路', '虾饺']) {
      const hits = find(word)
      expect(hits.dishes.found).toBe(0)
      expect(hits.restaurants.pending.map(v => v.restaurantId)).toEqual(['shop'])
      expect(summary(hits, 'all')).toMatchObject({ pending: 1, empty: 'pending', counts: { all: 0 } })
    }
  })

  it('never promotes a conflicting dish through a matching signature listing or another eligible recipe', () => {
    const r = { ...place, signatureDishesRaw: '虾饺、肠粉' }
    const data = { ...sample, restaurants: [r], dishes: [dish, { ...dish, id: 'shrimp', nameZh: '虾饺', ingredients: ['shrimp'] }] }
    const hits = session(data, { other: 'shrimp' })('虾饺')
    expect(hits.restaurants.matches[0].signatureOnly).toBe(true)
    expect(summary(hits, 'all').counts).toEqual({ all: 1, dishes: 0, restaurants: 1 })
    expect(summary(hits, 'dishes').empty).toBe('diet')
    expect(hits.dishes.pending).toEqual([])
  })

  it('counts all eligible hits beyond the preview and keeps pending counts separate by tab', () => {
    const hits = search('a')
    const { counts, pending } = summary(hits, 'all')
    expect(counts.dishes).toBeGreaterThan(3)
    expect(counts.restaurants).toBeGreaterThan(3)
    expect(counts.all).toBe(hits.dishes.matches.length + hits.restaurants.matches.length)
    expect(pending).toBeGreaterThan(0)
    expect(pending).toBe(summary(hits, 'dishes').pending + summary(hits, 'restaurants').pending)
    expect(counts.all + pending).toBe(hits.dishes.found + hits.restaurants.found)
  })

  it('combines OR within and AND across filters and keeps dish and restaurant filters independent', () => {
    const filters: SearchFilters = {
      dishes: { Category: ['Meals', 'Snacks'], Flavour: ['Ginger', 'Garlic'], 'Cooking Method': ['Steamed'] },
      cuisines: ['indian', 'vietnamese'], districts: ['Tianhe', 'Liwan'],
    }
    const hits = search('a', filters)
    expect(hits.dishes.matches.map(d => d.dishId)).toEqual(['fish', 'tide-fish'])
    expect(hits.restaurants.matches.map(r => r.restaurantId).sort()).toEqual(['lotus', 'marigold', 'saffron'])
    expect(search('a', clearFilters(filters, 'restaurants')).dishes).toEqual(hits.dishes)
    expect(search('a', clearFilters(filters, 'dishes')).restaurants).toEqual(hits.restaurants)
    expect(clearFilters(filters, 'all')).toEqual(noFilters)
  })

  it('keeps the saved allergy on exact matches and when clearing optional filters', () => {
    const find = session(mockCatalog, { allergy: ['花生'] })
    const filters = { ...noFilters, dishes: toggleFilter(noFilters.dishes, 'Category', 'Snacks') }
    for (const f of [filters, clearFilters(filters, 'all')]) {
      const hits = find('Soy Sauce Chicken', f)
      expect(summary(hits, 'all')).toMatchObject({ counts: { all: 0 }, empty: 'diet', pending: 0 })
      expect(summary(hits, 'restaurants').empty).toBe('keyword')
    }
    expect(summary(find('虾饺'), 'dishes').empty).toBe('pending')
  })

  it('distinguishes filtered matches and filtered pending records from conflicts', () => {
    const filters = { ...noFilters, dishes: toggleFilter(noFilters.dishes, 'Category', 'Meals') }
    for (const word of ['mango', '杨枝甘露']) {
      expect(summary(search(word, filters), 'dishes').empty).toBe('filters')
    }
    expect(summary(search('杨枝甘露'), 'dishes').empty).toBe('pending')
    expect(summary(search('no such recipe', filters), 'all').empty).toBe('keyword')
  })

  it('treats skipped dietary information as pending and excludes conflicting venues', () => {
    const browse = session(mockCatalog, {})('a')
    expect(summary(browse, 'all')).toMatchObject({ counts: { all: 0 }, empty: 'pending' })
    const rejected = session(mockCatalog, { avoid: ['餐厅须有清真认证'] })('Jade Kopitiam')
    expect(summary(rejected, 'restaurants')).toMatchObject({ empty: 'diet', pending: 0 })
  })

  it('applies filters and dietary checks even without a search term', () => {
    const find = session(mockCatalog, { allergy: ['花生'] })
    const all = find('')
    expect(find('   ')).toEqual(all)
    expect(all.restaurants.found).toBe(mockCatalog.restaurants.length)
    expect(all.dishes.found).toBe(mockCatalog.dishes.length)
    expect([...all.dishes.matches, ...all.dishes.pending].map(d => d.dishId)).not.toContain('chicken')
    expect(all.dishes.pending.map(d => d.dishId)).toContain('har-gow')
    const filtered = find('', { ...noFilters, dishes: toggleFilter(noFilters.dishes, 'Category', 'Snacks') })
    expect(filtered.dishes.matches.length).toBeLessThan(all.dishes.matches.length)
    expect(filtered.restaurants).toEqual(all.restaurants)
  })

  it('handles empty catalogs and missing optional metadata', () => {
    const empty = session({ dishes: [], restaurants: [], ingredients: [] })('egg')
    expect(summary(empty, 'all').empty).toBe('keyword')
    const missing = session({ ...sample, dishes: [{ ...dish, ingredients: undefined }] })('banh')
    expect(missing.dishes.pending).toHaveLength(1)
  })
})
