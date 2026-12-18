import { afterEach, describe, expect, it, vi } from 'vitest'
import { confirmDraft } from './contract.js'
import { analyzeDietaryText } from './dietaryClient'
import { choicesFor, questionFor, reclassify, resolveAnswer, toggleAnswer, type Question } from './review'
import type { Draft, Requirement } from './types'
import { blank } from '../profile/guide'
import { dietaryLabels, profileTags, summaries } from '../profile/options'

const seafood: Requirement = {
  type: 'restriction', originalText: "I can't eat seafood.", canonicalId: 'seafood',
  textZh: '我不吃海鲜。', textEn: 'I cannot eat seafood.', requiresClarification: true,
}
const draft: Draft = {
  schemaVersion: '1.0', detectedLanguage: 'en', requirements: [seafood],
  translation: { zh: seafood.textZh, en: seafood.textEn }, clarifications: [], unresolvedRequirements: [],
}

describe('Local review and follow-up', () => {
  it('narrows the original scope without promoting avoidance to allergy', () => {
    expect(questionFor(seafood, [seafood])).toBe('seafood')
    const started = toggleAnswer('seafood', ['seafood'], 'fish')
    expect(started).toEqual(['fish'])
    const choices = toggleAnswer('seafood', started, 'mollusc')
    const resolved = resolveAnswer(seafood, 'seafood', choices)
    expect(resolved.map(row => row.canonicalId)).toEqual(['fish', 'mollusc'])
    expect(resolved.every(row => row.type === 'restriction' && !row.requiresClarification)).toBe(true)
    expect(toggleAnswer('seafood', choices, 'unsure')).toEqual(['unsure'])
    expect(resolveAnswer(seafood, 'seafood', ['unsure'])[0]).toMatchObject({ requiresClarification: true, canonicalId: null })
    expect(toggleAnswer('seafood', choices, 'unsafe-id')).toEqual(choices)
    expect(resolveAnswer(seafood, 'seafood', ['unsafe-id'])).toEqual([seafood])
  })
  it('does not ask again about stated scope, allergy or preparation exceptions', () => {
    const pork = reclassify({ ...seafood, originalText: '不吃猪肉' }, 'restriction', 'pork')
    expect(questionFor(pork, [pork])).toBe('pork')
    expect(questionFor(pork, [pork, reclassify(pork, 'restriction', 'lard')])).toBeUndefined()
    expect(questionFor({ ...pork, originalText: 'Pork meat only' }, [pork])).toBeUndefined()
    expect(questionFor({ ...seafood, originalText: 'Avoid all seafood' }, [seafood])).toBeUndefined()
    expect(questionFor({ ...seafood, type: 'conditional' }, [seafood])).toBeUndefined()
    expect(resolveAnswer(pork, 'pork', ['lard', 'pork_bone_broth']).map(r => r.canonicalId)).toEqual(['pork', 'lard', 'pork_bone_broth'])
    expect(resolveAnswer(pork, 'pork', ['unsure'])).toMatchObject([
      { canonicalId: 'pork', requiresClarification: false }, { canonicalId: null, requiresClarification: true },
    ])
  })
  it('keeps ambiguous milk sensitivity pending until explicitly classified', () => {
    const milk: Requirement = { ...seafood, type: 'unresolved', canonicalId: null, originalText: 'I am sensitive to milk.' }
    expect(questionFor(milk, [milk])).toBe('dairy')
    expect(resolveAnswer(milk, 'dairy', ['preference'])[0]).toMatchObject({ type: 'preference', canonicalId: 'milk' })
    const [chosen] = resolveAnswer(milk, 'dairy', ['allergy'])
    expect(chosen).toMatchObject({ type: 'allergy', canonicalId: 'milk', textZh: '我对牛奶过敏。' })
    expect(reclassify(chosen, 'restriction', 'milk')).toMatchObject({ textZh: '我不吃牛奶。', textEn: 'I do not eat milk.' })
  })
  it('shows only bilingual built-in options for each supported follow-up', () => {
    const nuts: Requirement = { ...seafood, type: 'allergy', originalText: 'I have a nut allergy.', canonicalId: null }
    expect(questionFor(nuts, [nuts])).toBe('nuts')
    expect(resolveAnswer(nuts, 'nuts', ['cashew'])[0]).toMatchObject({ type: 'allergy', canonicalId: 'cashew' })
    expect(toggleAnswer('nuts', ['peanut', 'cashew'], 'tree_nut')).toEqual(['peanut', 'tree_nut'])
    expect(toggleAnswer('nuts', ['tree_nut', 'peanut'], 'walnut')).toEqual(['peanut', 'walnut'])
    const veg: Requirement = { ...seafood, type: 'vegetarian', canonicalId: 'vegetarian', originalText: '我吃素' }
    expect(questionFor(veg, [veg])).toBe('vegetarian')
    expect(resolveAnswer(veg, 'vegetarian', ['lacto_ovo'])[0]).toMatchObject({ type: 'vegetarian', canonicalId: 'lacto_ovo' })
    for (const q of ['pork', 'seafood', 'nuts', 'vegetarian', 'dairy'] as Question[]) {
      for (const zh of [true, false]) {
        const prompts = choicesFor(q, zh)
        expect(prompts.choices.every(c => zh ? /[\u4e00-\u9fff]/u.test(c.label) : /[a-z]/i.test(c.label))).toBe(true)
      }
    }
  })
  it('shows confirmed notes in the correct source row, without treating requests as filters', () => {
    const other = 'Please put the sauce on the side.'
    const preference: Requirement = {
      type: 'preference', canonicalId: null, requiresClarification: false,
      originalText: other, textZh: '希望酱料另放。', textEn: other,
    }
    const dietaryInterpretation = confirmDraft({ ...draft, requirements: [preference] }, other, 'dietary_requirements')
    const answers = { ...blank().answers, other, dietaryInterpretation }
    expect(summaries(answers, true).diet).toEqual([preference.textZh])
    expect(profileTags(answers, false)).toEqual([preference.textEn])
    expect(dietaryLabels(answers, true)).toEqual([])
  })
  it('keeps a single allergy tag when another note also asks to avoid the same food', () => {
    const other = 'Please avoid peanuts.'
    const item = reclassify({ ...seafood, originalText: other }, 'restriction', 'peanut')
    const dietaryInterpretation = confirmDraft({ ...draft, requirements: [item] }, other, 'dietary_requirements')
    const answers = { ...blank().answers, allergy: ['花生'], other, dietaryInterpretation }
    expect(profileTags(answers, false)).toEqual(['Allergy · Peanuts'])
    expect(dietaryLabels(answers, true)).toEqual(['过敏原 · 花生'])
    expect(summaries(answers, true).diet).toEqual([item.textZh])
    expect(profileTags({ ...answers, allergy: [] }, true)).toEqual([item.textZh])
  })
})

describe('Single-request dietary client', () => {
  afterEach(() => vi.unstubAllGlobals())
  const call = (text: string, signal = new AbortController().signal) => analyzeDietaryText(text, 'dietary_requirements', false, signal)
  it('posts only the note, input type and language, and validates the response', async () => {
    const send = vi.fn().mockResolvedValue(Response.json(draft))
    vi.stubGlobal('fetch', send)
    expect(await call('  ' + seafood.originalText + '  ')).toMatchObject({ requirements: [seafood] })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toBe('/api/v1/dietary/interpret')
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ text: seafood.originalText, inputType: 'dietary_requirements', locale: 'en' })
  })
  it('does not send empty or oversized notes', async () => {
    const send = vi.fn()
    vi.stubGlobal('fetch', send)
    for (const input of [' ', '字'.repeat(1001)]) expect(await call(input)).toBe('invalid_input')
    expect(send).not.toHaveBeenCalled()
  })
  it('rejects stale responses even from a transport which ignores cancellation', async () => {
    const request = new AbortController()
    vi.stubGlobal('fetch', async () => {
      request.abort()
      return Response.json(draft)
    })
    expect(await call(seafood.originalText, request.signal)).toBe('unavailable')
  })
  it('only returns safe failure codes on untrusted responses', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: 'sensitive_input' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ error: 'rate_limited' }, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ ...draft, confirmed: true }))
      .mockRejectedValueOnce(new Error('private provider error'))
    vi.stubGlobal('fetch', send)
    for (const code of ['sensitive_input', 'rate_limited', 'unavailable', 'unavailable']) {
      expect(await call(seafood.originalText)).toBe(code)
    }
  })
})
