import { mockCatalog } from '../data/mock'
import { describe, expect, it } from 'vitest'
import { checkEligibility } from '../eligibility/check'
import { tasteOfHome } from '../taste-of-home/restaurantResults'
import { buildProfile, parseProfile } from './document.js'
import { blank, fromGuide, toGuide } from './guide'
import { preferenceTags, summaries } from './options'
import { users } from '../lib/guide'

describe('My profile', () => {
  it('imports the completed guide without identity and keeps choices omitted by its recommendation payload', () => {
    const data = { version: 1, initialized: false, settings: {
      done: { diet: 'answered', veg: 'answered', taste: 'answered', allergy: 'answered' },
      faith: ['伊斯兰教'], otherFaith: 'private', avoid: ['不吃猪肉'], porkDetails: ['猪油'],
      veg: '蛋素', vegExtra: ['必须是全素食餐厅'], allergy: { 花生: 1, 牛奶: 0, 芒果: 1 }, allergyUncertain: true,
      taste: ['熟悉的菜', '尝鲜', '直接选口感/味道'], flavor: ['清淡'], familiar: ['日式煎饺 · Gyoza', '其他熟悉食物'],
      customFamiliar: 'Nasi lemak',
    } }
    expect(fromGuide(data)).toBeNull()
    const profile = fromGuide({ ...data, initialized: true })!
    expect(JSON.stringify(profile)).not.toMatch(/faith|private|伊斯兰教/i)
    expect(profile.restaurantMatching).toMatchObject({
      certifications: [], vegExtra: ['必须是全素食餐厅'], allergensUnknown: true,
      allergens: [{ name: '花生' }, { name: '芒果' }],
    })
    expect(profile.crossCulturalRecommendation).toMatchObject({
      familiar: ['日式煎饺 · Gyoza', 'Nasi lemak'], flavors: ['清淡'], explore: true,
    })
    expect(fromGuide(toGuide(profile))?.answers).toEqual(profile.answers)
  })

  it('keeps explicit empty answers and restrictions when only taste changes', () => {
    const p = blank()
    const info = { ...p.basicInfo, name: 'Test guest', country: 'MY', language: 'zh-CN' }
    const answers = { ...p.answers, completed: ['diet', 'allergy'],
      avoid: ['餐厅须有犹太洁食认证', '不吃猪肉', '不吃海鲜或部分水产'],
      porkDetails: ['猪油'], seaDetails: ['鱼类'], other: 'Test note' }
    const draft = toGuide(buildProfile(info, answers))
    const edited = fromGuide({ ...draft, settings: { ...draft.settings,
      taste: ['尝鲜'], done: { ...draft.settings.done, taste: 'answered', veg: 'skipped' } } })!
    const saved = buildProfile(info, edited.answers)
    expect(saved.basicInfo).toEqual(info)
    expect(saved.answers).toEqual({ ...answers, completed: ['diet', 'allergy', 'taste'], taste: ['尝鲜'] })
  })

  it('rebuilds the restaurant data after edits, discarding only inactive choices', () => {
    const p = blank()
    const saved = buildProfile(p.basicInfo, { ...p.answers, avoid: ['不吃猪肉'], porkDetails: ['猪油'], allergy: ['花生'] })
    const edit = parseProfile({ ...saved, answers: { ...saved.answers, avoid: [] } })
    expect(edit.restaurantMatching.porkDetails).toEqual([])
    expect(edit.answers.allergy).toEqual(['花生'])
    expect(() => parseProfile({ ...saved, answers: {} })).toThrow()
  })

  it('30 recounts Taste of Home without changing the demo personas', () => {
    const p = blank()
    const original = JSON.stringify(users)
    function counts(allergy: string[]) {
      const doc = buildProfile({ ...p.basicInfo, country: 'MY' }, { ...p.answers, avoid: ['餐厅须有清真认证'], allergy })
      return tasteOfHome(checkEligibility(doc, { data: mockCatalog }), doc.basicInfo.country).map(item => item.matchedDishCount)
    }
    expect(counts([])).toEqual([2])
    expect(counts(['花生'])).toEqual([1])
    expect(JSON.stringify(users)).toBe(original)
  })
})

describe('Settings display', () => {
  it('shows catalog rules and taste tags alongside legacy answers in both languages', () => {
    const a = { ...blank().answers, religionTaboos: ['islam_no_pork'], veg: '纯素', allergy: ['花生'],
      tasteIntensity: 'light', tasteFlavors: ['umami'], tasteSpiciness: 'not_spicy',
      taste: ['直接选口感/味道'], flavor: ['不辣', '软滑'] }
    expect(preferenceTags(a, false).slice(0, 4)).toEqual([
      { kind: 'diet', text: 'No pork & pork derivatives' },
      { kind: 'veg', text: 'Vegan' },
      { kind: 'allergy', text: 'Allergy · Peanuts' },
      { kind: 'taste', text: 'Light' },
    ])
    expect(summaries(a, false).taste).toEqual(['Light', 'Umami', 'Not Spicy', 'Silky'])
    expect(summaries(a, true).diet).toEqual(['禁猪肉及猪源制品'])
    expect(preferenceTags(a, true).filter(tag => tag.kind === 'taste').map(tag => tag.text))
      .toEqual(['清淡', '鲜香', '不辣', '软滑'])
  })

  it('keeps the context of identical text in separate preference categories', () => {
    const a = { ...blank().answers, avoid: ['不吃猪肉'], porkDetails: ['范围不确定，需再确认'],
      other: 'Mild', allergy: ['花生'], taste: ['直接选口感/味道'], flavor: ['清淡'] }
    expect(preferenceTags(a, false)).toEqual([
      { kind: 'diet', text: 'No pork' },
      { kind: 'allergy', text: 'Allergy · Peanuts' },
      { kind: 'taste', text: 'Mild' },
      { kind: 'diet', text: 'Not sure which derivatives' },
      { kind: 'diet', text: 'Mild' },
    ])
    expect(summaries(a, false).taste).toEqual(['Mild'])
    expect(summaries(a, true).diet).toEqual(['不吃猪肉', '范围不确定，需再确认', 'Mild'])
  })

  it('distinguishes missing and uncertain allergy answers in both languages', () => {
    const a = blank().answers
    expect(summaries(a, false).allergy).toEqual([])
    expect(preferenceTags(a, true)).toEqual([])
    const uncertain = { ...a, allergyUncertain: true }
    expect(summaries(uncertain, false).allergy).toEqual(['Not sure yet'])
    expect(preferenceTags(uncertain, true)).toEqual([{ kind: 'allergy', text: '过敏原待确认' }])
  })
})
