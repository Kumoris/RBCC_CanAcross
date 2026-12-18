import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { analyze, matchDishes } from '../api/scanApi'
import { cardText } from '../dietary-card/generateDietaryCard'
import { Analysis, staffCard } from './ScanDishSheet'
import { samples } from './samples'
import type { Match } from './scanTypes'

const profile = buildProfile({ ...fallbackInfo, name: 'Private name' }, normalizeAnswers({ allergy: ['peanut'] }))
const match: Match = { recipe: null, status: 'UNRECOGNIZED', conflicts: [], pending: [],
  risks: [{ id: 'peanuts', zh: '花生', en: 'peanuts' }] }
const dish = samples[2].data.dishes[0]

describe('Lens presentation and client boundaries', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('addresses the relevant dish, allergy and oils in both languages without identity', () => {
    const text = cardText(staffCard({ profile, dish, match, zh: false, sample: true }))
    expect(text).toContain('干炒牛河')
    expect(text).toContain('花生油')
    expect(text).toContain('peanut oil')
    expect(text).not.toContain('Private name')
  })
  it('separates sample clues, possible ingredients and missing evidence', () => {
    const html = renderToStaticMarkup(<Analysis sample dish={dish} match={match} zh={false} />)
    expect(html).toMatch(/Unrecognized.*Visually Detected.*Common Recipe Ingredients.*Insufficient evidence.*Potential Hidden Ingredients.*Peanut oil.*Unable to Verify.*Preloaded sample/)
    expect(html).not.toContain('Image analysis')
  })
  it('sends the photo only for recognition and filters profile fields on rematch', async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json(samples[0].data))
    vi.stubGlobal('fetch', send)
    const file = new Blob(['image'], { type: 'image/jpeg' })
    const signal = new AbortController().signal
    await analyze(file, signal)
    expect(send.mock.calls[0][1].body).toBe(file)
    await matchDishes(samples[0].data, profile, signal)
    const [path, init] = send.mock.calls[1]
    expect(path).toBe('/api/v1/scan/match')
    expect(init.body).toContain('peanut')
    expect(init.body).not.toMatch(/Private name|avatar|data:image/)
  })
  it('signals unsupported images without entering the matching stage', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ imageType: 'unsupported', dishes: [] }))
    await expect(analyze(new Blob(), new AbortController().signal)).rejects.toThrow('unsupported')
  })
})
