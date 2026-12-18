import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../profile/document.js'
import { analyze, matchDishes } from '../api/scanApi'
import { cardText } from '../dietary-card/generateDietaryCard'
import { Analysis, staffCard } from './ScanDishSheet'
import { ScanResults } from './ScanResults'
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

describe('Dish scan results', () => {
  function result(changes: Partial<Match>, diner = profile, zh = false) {
    return renderToStaticMarkup(<MemoryRouter>
      <ScanResults data={samples[2].data} url={samples[2].image} matches={[{ ...match, ...changes }]}
        sample correct={vi.fn()} profile={diner} zh={zh} userId="mine" />
    </MemoryRouter>)
  }
  const pending = (ingredientId: string) => ({
    ingredientId, ruleId: 'EXCLUDE_' + ingredientId.toUpperCase(), ruleType: 'ingredient' as const,
    status: 'NEEDS_CONFIRMATION' as const, messageEn: 'Please verify.', messageZh: '请核实。',
  })

  it('keeps conflicts ahead of pending foods and asks only about pending ingredients', () => {
    const html = result({
      status: 'EXCLUDED',
      conflicts: [{ ...pending('beef'), status: 'EXCLUDED', messageEn: 'Standard recipe contains beef.' }],
      pending: ['eggs', 'peanuts', 'peanut_oil', 'pork', 'alcohol', 'cooking_wine'].map(pending),
    })
    expect(html).toMatch(/Dietary conflict detected.*Standard recipe contains beef.*Check with the restaurant.*Ask the staff.*Ingredients/)
    expect(html).toContain('请问这道菜里有鸡蛋吗？')
    expect(html).toContain('Does this dish contain peanuts or peanut oil?')
    expect(html).toContain('请问这道菜含有猪肉或猪油吗？')
    expect(html).toContain('Is cooking wine or any other alcohol used in this dish?')
    expect(html.match(/Copy Chinese question/g)).toHaveLength(4)
    expect(html).not.toMatch(/过敏|allergic|Does this dish contain beef|Private name/)
  })

  it('preserves pending risks even without a recipe and separates photo and hidden evidence', () => {
    const html = result({ pending: [pending('peanuts')] })
    expect(html).toMatch(/Insufficient information.*Peanuts.*请问这道菜含有花生或花生油吗？/)
    expect(html).toMatch(/aria-expanded="true"[^>]*>.*Visible in the photo.*Rice noodles.*aria-expanded="false".*Possible hidden ingredients.*Peanut oil/)
    expect(html).not.toMatch(/Common in this recipe|More ingredients|No known conflicts|Why this matters to you/)
    expect(result({ status: 'NEEDS_CONFIRMATION', pending: [pending('eggs')] }, profile, true))
      .toMatch(/请向餐厅确认.*询问店员.*Does this dish contain egg.*图片中可见/)
  })

  it('only presents a clear check for a profile with restrictions', () => {
    expect(result({ status: 'MATCHED' })).toMatch(/No known conflicts.*Based on the available ingredient information/)
    const blank = buildProfile(fallbackInfo, normalizeAnswers({ completed: ['diet'] }))
    const html = result({ status: 'MATCHED' }, blank)
    expect(html).toContain('No dietary restrictions set')
    expect(html).not.toMatch(/No known conflicts|Ask the staff/)
  })
})
