import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { confirmDraft, standardPair } from '../../ai/contract.js'
import type { InputType, Requirement, RequirementType } from '../../ai/types'
import { checkEligibility } from '../../eligibility/check'
import { buildProfile, fallbackInfo, normalizeAnswers, parseProfile } from '../../profile/document.js'
import type { Answers } from '../../profile/guide'
import { communicationData } from '../../restaurant/communication'
import { findRestaurant } from '../../restaurant/presentation'
import { CardContent } from '../CardContent'
import { cardText, generateDietaryCard } from '../generateDietaryCard'

// Fixtures represent the editable review screen, not a live provider response.
function known(type: RequirementType, canonicalId: string, originalText: string): Requirement {
  return { type, canonicalId, originalText, requiresClarification: false, ...standardPair(type, canonicalId)! }
}
function confirm(requirements: Requirement[], inputType: InputType = 'dietary_requirements') {
  const text = requirements.map(r => r.originalText).join('. ')
  return confirmDraft({
    schemaVersion: '1.0', detectedLanguage: 'mixed', requirements, clarifications: [], unresolvedRequirements: [],
    translation: { zh: requirements.map(r => r.textZh).join(' '), en: requirements.map(r => r.textEn).join(' ') },
  }, text, inputType)
}
function saved(requirements: Requirement[], manual: Partial<Answers> = {}) {
  const interpretation = confirm(requirements)
  return parseProfile(JSON.parse(JSON.stringify(buildProfile(fallbackInfo, normalizeAnswers({
    completed: ['diet'], other: interpretation.originalText, dietaryInterpretation: interpretation, ...manual,
  })))))
}

const peanut = known('allergy', 'peanut', 'I am allergic to peanuts')
const pork = known('restriction', 'pork', '不吃猪肉')
const lard = known('restriction', 'lard', '也不吃猪油')
const sauce: Requirement = {
  type: 'preference', canonicalId: null, requiresClarification: false, originalText: 'Sauce on the side',
  textZh: '请将酱汁单独盛放。', textEn: 'Please serve the sauce separately.',
}
const garlic: Requirement = {
  type: 'conditional', canonicalId: null, requiresClarification: true, originalText: 'I can eat cooked garlic but not raw garlic',
  textZh: '我可以食用熟蒜，但请不要加入生蒜。', textEn: 'I can eat cooked garlic, but please do not add raw garlic.',
}

describe('User-confirmed bilingual requirements', () => {
  it('keeps the wording and section order across the general, venue and dish cards', () => {
    const profile = saved([peanut, pork, lard, garlic, sauce])
    const result = checkEligibility(profile, { asOf: '2026-12-17' })
    const venue = findRestaurant(result, 'palm')!
    const item = venue.dishes.find(row => row.dishId === 'chicken')!
    expect(item.status).toBe('EXCLUDED')
    const contexts = [undefined, communicationData(venue, result.criteria), communicationData(venue, result.criteria, item)]
    for (const context of contexts) {
      const card = generateDietaryCard(profile, context)
      const text = cardText(card)
      expect(card.sections[1].category).toBe('allergies')
      expect(text).toMatch(/我对花生过敏。\nI am allergic to peanuts\./)
      expect(text).toContain('我不食用猪肉和猪油。\nI do not eat pork or lard.')
      expect(text).toContain(garlic.textZh + '\n' + garlic.textEn)
      expect(text).toContain('其他要求\nAdditional Requests\n' + sauce.textZh + '\n' + sauce.textEn)
      expect(text).not.toMatch(/untranslated|未翻译|canonicalId|DeepSeek|NEEDS_CONFIRMATION|Settings/i)
      expect(text).not.toContain('I do not eat garlic.')
      expect(card.notices.length).toBeGreaterThan(0)
      const html = renderToStaticMarkup(<CardContent card={card} />)
      expect(html).toContain('data-card-icon="requests"')
      expect(html).toContain('lang="zh-CN">' + sauce.textZh + '</span><span lang="en">' + sauce.textEn)
      if (context?.dish) expect(text).toMatch(/豉油鸡.*花生油.*油锅.*fryer/s)
    }
  })

  it('puts a service-only request on the card without implying an allergy or hard exclusion', () => {
    const profile = saved([sauce])
    const card = generateDietaryCard(profile)
    expect(card.sections.map(s => s.category)).toEqual(['opening', 'requests', 'closing'])
    expect(card.notices).toEqual([])
    expect(checkEligibility(profile).criteria.mode).toBe('unrestricted')
  })

  it('uses templates for known foods and honors the user’s explicit edits without duplicates', () => {
    const custom = { ...peanut, edited: true, textZh: '我对花生过敏，请留意花生制品。',
      textEn: 'I am allergic to peanuts. Please check peanut products too.' }
    const profile = saved([known('restriction', 'peanut', 'Please avoid peanuts'), pork, lard], {
      allergy: ['花生'], customAllergy: custom.originalText, allergyInterpretation: confirm([custom], 'allergens'),
      avoid: ['不吃猪肉'], porkDetails: ['猪油'],
    })
    const text = cardText(generateDietaryCard(profile))
    expect(text).toContain(custom.textZh + '\n' + custom.textEn)
    expect(text.match(/猪肉/g)).toHaveLength(1)
    expect(text.match(/lard/g)).toHaveLength(1)
    expect(text).not.toMatch(/I do not eat peanuts|我不食用花生/)
    const after = buildProfile(fallbackInfo, { ...profile.answers, other: '', customAllergy: '' })
    const savedText = cardText(generateDietaryCard(after))
    expect(savedText).toContain('I am allergic to peanuts.')
    expect(savedText).not.toContain('peanut products')
    expect(savedText).toContain('pork or lard')
  })

  it('shows an unresolved custom allergy in the priority section with its translation and cross-contact reminder', () => {
    const profile = saved([{
      type: 'allergy', canonicalId: null, requiresClarification: true, originalText: 'Allergic to Zoravia',
      textZh: '我对泽萝叶过敏。', textEn: 'I am allergic to Zoravia.',
    }])
    const card = generateDietaryCard(profile)
    expect(card.sections[1]).toMatchObject({ category: 'allergies', lines: [
      { textZh: '我对泽萝叶过敏。', emphasis: true }, { id: 'ALLERGEN_INGREDIENTS' }, { id: 'ALLERGEN_CROSS_CONTACT' },
    ] })
    expect(cardText(card)).not.toMatch(/untranslated|未翻译/)
    expect(card.notices.length).toBeGreaterThan(0)
  })

  it('uses one local certification question and one diet statement, retaining the saved venue check', () => {
    const profile = saved([known('certification', 'kosher', 'I require a kosher-certified restaurant'),
      known('vegetarian', 'vegan', 'I am vegan'), known('vegetarian', 'vegan_venue', 'Vegan-only restaurants')], {
      avoid: ['餐厅须有犹太洁食认证'], veg: '纯素', vegExtra: ['必须是纯素餐厅'],
    })
    const text = cardText(generateDietaryCard(profile))
    expect(text.match(/kosher certification\?/gi)).toHaveLength(1)
    expect(text.match(/I follow a vegan diet/g)).toHaveLength(1)
    expect(text.match(/Is this a vegan-only restaurant\?/g)).toHaveLength(1)
    expect(text).not.toMatch(/has (a )?valid kosher|已核实|已认证/)
  })

  it('does not show an old translation after editing its source text', () => {
    const profile = saved([sauce, garlic])
    const next = buildProfile(profile.basicInfo, { ...profile.answers, other: 'New unrecognized herb' })
    const text = cardText(generateDietaryCard(next))
    expect(text).toContain('untranslated')
    expect(text).not.toContain(sauce.textZh)
    expect(text).not.toContain(garlic.textEn)
  })

  it('respects edited whole-venue wording and avoids adding it twice to the context card', () => {
    const venue = { ...known('vegetarian', 'vegan_venue', 'Vegan-only restaurants'), edited: true,
      textZh: '我只接受全店纯素的餐厅。', textEn: 'I require the entire restaurant to be vegan.' }
    const profile = saved([venue], { vegExtra: ['必须是纯素餐厅'] })
    const result = checkEligibility(profile)
    const context = communicationData(findRestaurant(result, 'willow')!, result.criteria)
    const text = cardText(generateDietaryCard(profile, { ...context, pendingChecks: [] }))
    expect(text).toContain(venue.textZh + '\n' + venue.textEn)
    expect(text).not.toMatch(/I only dine at|Is this a vegan-only/)
  })

  it('does not duplicate foods already listed in a selected taboo, and retains related allergies', () => {
    const profile = saved([pork, lard, peanut], { religionTaboos: ['islam_no_pork'] })
    const text = cardText(generateDietaryCard(profile))
    expect(text).toContain('No pork & pork derivatives')
    expect(text).not.toContain('I do not eat pork')
    expect(text).toContain('I am allergic to peanuts.')
  })
})
