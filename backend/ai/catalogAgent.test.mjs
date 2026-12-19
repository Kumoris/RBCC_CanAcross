import { expect, it, vi } from 'vitest'
import { createCatalogAgent } from './catalogAgent.mjs'

const input = { text: 'Find dinner', locale: 'en', history: [], previous: null,
  base: { lat: 23, lon: 113, overrideAllergens: ['saved allergy'] } }
const signal = new AbortController().signal

it('feeds back an empty lookup, allows a revised lookup, and displays its actual results', async () => {
  const store = { queryVenues: vi.fn(async ({ search }) => ({
    pagination: { total: search ? 0 : 1 },
    items: search ? [] : [{ nameEn: 'Catalog restaurant', status: 'NEEDS_CONFIRMATION', distanceMeters: 350 }],
  })) }
  const complete = vi.fn(async ({ observations, ...modelInput }) => {
    expect(modelInput).not.toHaveProperty('base')
    if (!observations.length) return { raw: { action: 'lookup', filters: { intent: 'restaurants', search: 'absent', extras: ['beef'] } } }
    if (observations.length === 1) {
      expect(observations[0].venues.total).toBe(0)
      return { raw: { action: 'lookup', clearFields: ['search'], filters: { intent: 'restaurants' } } }
    }
    expect(observations[1].venues.samples[0].status).toBe('NEEDS_CONFIRMATION')
    return { raw: { action: 'finish', reply: 'Catalog restaurant needs confirmation.', result: 1 } }
  })
  const result = await createCatalogAgent(store).run({ complete, timeout: 5000 }, input, signal)
  expect(result.pages[1].items[0].nameEn).toBe('Catalog restaurant')
  expect(store.queryVenues.mock.calls[1][0]).toMatchObject({ extras: ['beef'], overrideAllergens: ['saved allergy'] })
  expect(complete).toHaveBeenCalledTimes(3)
})
it('can clarify without querying and rejects invented tool references', async () => {
  const agent = createCatalogAgent({})
  const provider = result => ({ timeout: 5000, complete: async () => ({ raw: { action: 'finish', reply: 'What cuisine?', result } }) })
  expect((await agent.run(provider(null), input, signal)).filters).toBeNull()
  await expect(agent.run(provider(0), input, signal)).rejects.toThrow('Unknown lookup')
})
it('bounds tool executions even when the model keeps asking to search', async () => {
  const queryDishes = vi.fn(async () => ({ pagination: { total: 0 }, items: [] }))
  const provider = { timeout: 5000, complete: async () => ({ raw: { action: 'lookup', filters: { intent: 'dishes' } } }) }
  await expect(createCatalogAgent({ queryDishes }).run(provider, input, signal)).rejects.toThrow('Invalid agent action')
  expect(queryDishes).toHaveBeenCalledTimes(3)
})
it('asks before showing pending-only results and changes only the preference selected on the next turn', async () => {
  const queryVenues = vi.fn(async params => ({
    counts: { matched: params.cuisines?.length ? 0 : 1, pending: params.cuisines?.length ? 7 : 0 },
    pagination: { total: params.cuisines?.length ? 7 : 1 },
    items: [{ nameEn: 'Example', status: params.cuisines?.length ? 'NEEDS_CONFIRMATION' : 'MATCHED' }],
  }))
  const agent = createCatalogAgent({ queryVenues })
  const first = vi.fn()
    .mockResolvedValueOnce({ raw: { action: 'lookup', filters: { intent: 'restaurants', cuisines: ['cantonese_cuisine'], extras: ['beef'] } } })
    .mockImplementationOnce(async ({ restaurants, radiusKm }) => {
      expect(restaurants).toEqual({ total: 7, pending: 7 })
      expect(radiusKm).toBe(1)
      return { raw: { reply: 'Seven places need confirmation. Would you prefer a different cuisine or a wider radius?' } }
    })
  const result = await agent.run({ timeout: 5000, complete: first }, { ...input, base: { ...input.base, radiusKm: 1 } }, signal)
  expect(result.filters).toBeNull()
  expect(result.pages).toEqual([null, null])
  expect(queryVenues).toHaveBeenCalledTimes(1)
  const next = vi.fn()
    .mockResolvedValueOnce({ raw: { action: 'lookup', filters: {}, clearFields: ['cuisines'] } })
    .mockResolvedValueOnce({ raw: { action: 'finish', reply: 'One match.', result: 0 } })
  const answer = await agent.run({ timeout: 5000, complete: next }, { ...input, previous: result.searchState, text: 'Different cuisine' }, signal)
  expect(answer.filters).toEqual({ intent: 'restaurants', radiusKm: 1, extras: ['beef'] })
})
it('asks once for the same unresolved requirements, then returns unverified leads without another question', async () => {
  const page = { counts: { matched: 0, pending: 2 }, pagination: { total: 2 }, items: ['A', 'B'].map(nameEn => ({ venueId: nameEn, nameEn, status: 'NEEDS_CONFIRMATION' })) }
  const agent = createCatalogAgent({ queryVenues: async () => page })
  const run = (provider, previous, pendingKey) => agent.run({ timeout: 5000, complete: provider },
    { ...input, previous, pendingKey }, signal)
  const lookup = { raw: { action: 'lookup', filters: { intent: 'restaurants', radiusKm: 1 } } }
  const ask = vi.fn().mockResolvedValueOnce(lookup).mockResolvedValueOnce({ raw: { reply: 'Which preference would you change?' } })
  const first = await run(ask, null, null)
  expect(first.pages).toEqual([null, null])
  const widen = vi.fn().mockResolvedValue({ raw: { action: 'lookup', filters: { radiusKm: 5 } } })
  const next = await run(widen, first.searchState, first.pendingKey)
  expect(widen).toHaveBeenCalledTimes(1)
  expect(next.pages[1].items).toEqual(page.items)
  expect(next.reply).toContain('None is confirmed')
  expect(next.reply).not.toContain('?')
  const wrongFlag = { ...lookup.raw, pendingPreference: 'confirmed_only' }
  for (const quote of [undefined, 'Only show verified matches', '看看其他菜系']) {
    const complete = vi.fn().mockResolvedValueOnce({ raw: { ...wrongFlag, preferenceQuote: quote } })
      .mockResolvedValueOnce({ raw: { explicit: false } })
    const leads = await agent.run({ timeout: 5000, complete }, { ...input, text: '看看其他菜系', previous: next.searchState, pendingKey: next.pendingKey }, signal)
    expect(leads.pages[1].items).toEqual(page.items)
    expect(leads.reply).toContain('None is confirmed')
    expect(complete).toHaveBeenCalledTimes(quote === '看看其他菜系' ? 2 : 1)
  }
  const text = 'Only show verified matches'
  const verify = vi.fn().mockResolvedValueOnce({ raw: { ...wrongFlag, preferenceQuote: text } })
    .mockResolvedValueOnce({ raw: { explicit: true } })
  const onlyConfirmed = await agent.run({ timeout: 5000, complete: verify }, { ...input, text, previous: next.searchState, pendingKey: next.pendingKey }, signal)
  expect(onlyConfirmed.pages).toEqual([null, null])
  const newRestriction = vi.fn().mockResolvedValueOnce({ raw: { action: 'lookup', filters: { extras: ['pork'] } } })
    .mockResolvedValueOnce({ raw: { reply: 'Should I broaden the search?' } })
  const changed = await run(newRestriction, next.searchState, next.pendingKey)
  expect(changed.pendingKey).not.toBe(next.pendingKey)
  expect(changed.pages).toEqual([null, null])
})
it('uses active menu filters for lookup and shortlists real candidates after changing cuisine', async () => {
  const base = { text: 'Find dinner', locale: 'en', history: [], context: {
    radiusKm: 3, intensity: 'balanced', spiciness: 'not_spicy', flavorPreferences: ['umami'], menuCategories: ['Meals'],
  } }
  const queryVenues = vi.fn(async () => ({ counts: { matched: 0, pending: 1 }, pagination: { total: 1 },
    items: [{ nameEn: 'Nearby kitchen', cuisineEn: 'Cantonese', distanceMeters: 180 }] }))
  const agent = createCatalogAgent({ queryVenues })
  const complete = vi.fn()
    .mockResolvedValueOnce({ raw: { action: 'lookup', filters: { intent: 'restaurants', cuisines: ['japanese_cuisine'], additionalAllergens: ['花生'] } } })
    .mockResolvedValueOnce({ raw: { reply: 'Would you like another cuisine?' } })
    .mockResolvedValueOnce({ raw: { action: 'lookup', clearFields: ['cuisines'], filters: {} } })
  const provider = { timeout: 5000, complete }
  const first = await agent.run(provider, agent.validateInput(base).input, signal)
  const second = await agent.run(provider, agent.validateInput({ ...base, text: 'Other cuisines', previous: first.searchState, pendingKey: first.pendingKey }).input, signal)
  expect(queryVenues.mock.calls[1][0]).toMatchObject({ ...base.context, overrideAllergens: ['花生'] })
  expect(second.reply).toContain('Nearby kitchen')
  expect(second.reply).toContain('180 m')
  expect(second.reply).toContain('umami')
  expect(second.reply).toContain('None is confirmed')
  expect(second.reply).not.toContain('?')
})

it('returns exactly one card with no next page for an explicit single recommendation', async () => {
  const venues = { counts: { matched: 169, pending: 0 }, pagination: { total: 169, hasMore: true },
    items: [{ nameEn: 'First', distanceMeters: 433 }, { nameEn: 'Second', distanceMeters: 434 }] }
  const complete = vi.fn().mockResolvedValueOnce({raw: {action:'lookup', count:1, rank:'distance', filters:{intent:'restaurants'}}})
    .mockImplementationOnce(async ({observations}) => {
      expect(observations[0].venues.samples.map(item => item.name)).toEqual(['First'])
      return {raw: {action:'finish',reply:'First is closest.',result:0}}
    })
  const result = await createCatalogAgent({queryVenues: async () => venues}).run(
    {timeout:5000,complete}, {...input,text:'推荐最近的一家餐厅'},signal)
  expect(result.pages[1].items).toEqual([venues.items[0]])
  expect(result.pages[1].pagination).toMatchObject({total:1,hasMore:false})
})
