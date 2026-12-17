import { describe, expect, it } from 'vitest'
import { users } from '../../lib/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { blank, fromGuide, standardAllergens, type Answers } from '../../profile/guide'
import { demoProfile } from '../../profile/persona'
import { genericCard } from '../generic'
import type { Category, DietaryCard } from '../types'

const make = (answers: Partial<Answers>) => genericCard(buildProfile(fallbackInfo, normalizeAnswers(answers)))
const categories = (card: DietaryCard) => card.sections.map(s => s.category)
function body(card: DietaryCard, category?: Category) {
  const lines = card.sections.filter(s => !category || s.category === category).flatMap(s => s.lines)
  return { zh: lines.map(l => l.textZh).join('\n'), en: lines.map(l => l.textEn).join('\n') }
}

describe('General card and profile boundaries', () => {
  it('01 distinguishes untouched and taste-only profiles from explicit answers', () => {
    expect(genericCard(blank())).toMatchObject({ state: 'empty', sections: [] })
    expect(make({ completed: ['taste'], taste: ['直接选口感/味道'], flavor: ['不辣'] }).state).toBe('empty')
  })

  it('02 recognizes completed answers with no restrictions', () => {
    const card = make({ completed: ['diet', 'allergy', 'veg'], veg: '非素食' })
    expect(card.state).toBe('unrestricted')
    expect(categories(card)).not.toContain('allergies')
  })

  it('26, 27 emits deterministic, paired, nonempty sections with allergy information first', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({
      allergy: ['花生'], avoid: ['不吃猪肉', '餐厅须有清真认证'], porkDetails: ['猪油'],
    }))
    const before = structuredClone(profile)
    const card = genericCard(profile)
    expect(genericCard(profile)).toEqual(card)
    expect(profile).toEqual(before)
    expect(categories(card)).toEqual(['opening', 'allergies', 'restrictions', 'questions', 'closing'])
    for (const section of card.sections) {
      expect(section.lines.length).toBeGreaterThan(0)
      for (const line of section.lines) {
        expect(line.category).toBe(section.category)
        expect(line.id && line.source).toBeTruthy()
        expect(Number.isFinite(line.priority)).toBe(true)
        expect(line.textZh).toMatch(/\p{Script=Han}/u)
        expect(line.textEn).toMatch(/[a-z]/i)
        expect(line.textEn).not.toMatch(/\p{Script=Han}|_/u)
      }
    }
  })

  it('30–32 updates, reset and demo selections cannot retain another profile’s allergies', () => {
    const personal = buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['牛奶'] }))
    const edited = buildProfile(personal.basicInfo, { ...personal.answers, allergy: ['芝麻'] })
    expect(body(genericCard(edited)).en).toMatch(/sesame/i)
    expect(body(genericCard(edited)).en).not.toMatch(/milk/i)
    const demo = (id: string) => genericCard(demoProfile(users.find(user => user.id === id)!))
    expect(body(demo('alex')).en).toMatch(/peanut/i)
    expect(body(demo('amir')).en).not.toMatch(/peanut|milk|sesame/i)
    expect(body(genericCard(personal)).en).toMatch(/milk/i)
    expect(genericCard(blank()).sections).toEqual([])
  })

  it('37, 39 excludes identity, faith, tastes and display language from the generated content', () => {
    const profile = fromGuide({ version: 1, initialized: true, settings: {
      faith: ['伊斯兰教'], otherFaith: 'private', allergy: { 花生: 1 },
      taste: ['熟悉的菜', '直接选口感/味道'], familiar: ['日式煎饺 · Gyoza'], flavor: ['香辣'],
    } })!
    const changed = { ...profile, basicInfo: { name: 'Private Name', country: 'IL', language: 'zh-CN', avatar: '/images/amir.webp' } }
    expect(genericCard(changed)).toEqual(genericCard(profile))
    expect(genericCard(changed)).toEqual(make({ allergy: ['花生'] }))
  })
})

describe('Food allergies', () => {
  it.each([
    ['花生', /花生/, /peanut/i], ['牛奶', /牛奶/, /milk/i],
    ['虾蟹等甲壳类', /甲壳类/, /crustacean/i], ['贝类等软体动物', /软体动物/, /mollus[ck]/i],
    ['prawns', /虾/, /shrimp|prawn/i],
  ] as const)('03, 05–08 keeps %s as an allergy and adds preparation checks', (name, zh, en) => {
    const card = make({ allergy: [name] })
    const allergy = body(card, 'allergies')
    expect(allergy.zh).toMatch(zh)
    expect(allergy.en).toMatch(en)
    expect(allergy.en).toMatch(/allerg/i)
    expect(allergy.en).not.toMatch(/severe|fatal|life-threatening/i)
    expect(body(card).en).toMatch(/sauce.*broth.*oil/is)
    expect(body(card).en).toMatch(/fryer.*utensil.*prep/is)
    expect(categories(card)).not.toContain('restrictions')
  })

  it('does not expand a free-text milk allergy into an unrequested dairy ban', () => {
    const card = make({ other: 'milk allergy' })
    expect(body(card).en).toMatch(/allergic to milk/)
    expect(body(card).en).not.toMatch(/dairy/)
    expect(body(make({ other: '牛奶过敏、不要乳制品' }), 'restrictions').en).toMatch(/dairy/)
    expect(body(make({ allergy: ['牛奶'], other: 'dairy allergy' }), 'allergies').en).toMatch(/milk and dairy/)
  })

  it('keeps identity, permission statements and uncertain allergy notes off the staff copy', () => {
    const profile = buildProfile(fallbackInfo, normalizeAnswers({ other: '我是穆斯林，I can eat peanuts，不吃猪油' }))
    profile.restaurantMatching.allergens.push({ name: 'Mystery allergy', status: 'uncertain' })
    const card = genericCard(profile)
    expect(card.notices.length).toBeGreaterThan(0)
    expect(body(card).zh).not.toMatch(/穆斯林|peanut|Mystery/)
    expect(body(card).en).toMatch(/lard/)
  })

  it('04 retains every built-in allergen and combines their names in the same bilingual line', () => {
    const card = make({ allergy: standardAllergens })
    const main = card.sections.find(s => s.category === 'allergies')!.lines.find(l => l.emphasis)!
    for (const term of ['花生', '树坚果', '牛奶', '鸡蛋', '鱼', '甲壳类', '软体动物', '大豆', '小麦', '麸质', '芝麻']) {
      expect(main.textZh).toContain(term)
    }
    for (const term of ['peanut', 'tree nut', 'milk', 'egg', 'fish', 'crustacean', 'mollus', 'soy', 'wheat', 'gluten', 'sesame']) {
      expect(main.textEn.toLowerCase()).toContain(term)
    }
    expect(main.textZh).toMatch(/、.*[和及]/)
    expect(main.textEn).toMatch(/,.* and /)
  })

  it('08 preserves untranslated custom allergens as allergies and alerts the user', () => {
    const card = make({ allergy: ['Zoravia'] })
    expect(body(card, 'allergies').zh).toContain('Zoravia')
    expect(body(card, 'allergies').en).toContain('Zoravia')
    expect(card.notices.length).toBeGreaterThan(0)
  })

  it('09, 10 keeps uncertainty private without suppressing a known allergy', () => {
    const uncertain = make({ allergyUncertain: true })
    expect(uncertain.state).toBe('review')
    expect(uncertain.notices.length).toBeGreaterThan(0)
    const both = make({ allergy: ['花生'], allergyUncertain: true })
    expect(both.state).toBe('ready')
    expect(both.notices.length).toBeGreaterThan(0)
    expect(body(both, 'allergies').en).toMatch(/allerg.*peanut/i)
    expect(body(both).en).not.toMatch(/no allergies|what am I allergic to/i)
  })
})

describe('Restrictions, venue questions and overlaps', () => {
  const pork = (porkDetails: string[]) => make({ avoid: ['不吃猪肉'], porkDetails })
  it('11–13 distinguishes pork meat, individual derivatives and the whole group', () => {
    const meatOnly = body(pork(['只避开猪肉本身']))
    expect(meatOnly.zh).toContain('猪肉')
    expect(meatOnly.en).not.toMatch(/lard|gelatin|pork[- ]derived|pork products/i)
    const selected = body(pork(['猪油', '猪骨汤', '猪源明胶']))
    for (const term of ['猪肉', '猪油', '猪骨汤', '明胶']) expect(selected.zh).toContain(term)
    for (const term of ['pork', 'lard', 'broth', 'gelatin']) expect(selected.en.toLowerCase()).toContain(term)
    expect(selected.en).toMatch(/ or /)
    expect(body(pork(['全部猪来源成分'])).en).toMatch(/deriv|products|all pork/i)
  })

  it('warns about contradictory pork selections without discarding the explicit limits', () => {
    const card = pork(['只避开猪肉本身', '猪油'])
    expect(card.notices.length).toBeGreaterThan(0)
    expect(body(card).en).toMatch(/pork/i)
    expect(body(card).en).toMatch(/lard/i)
  })

  it('does not broaden a seafood selection or guess a missing scope', () => {
    const avoid = ['不吃海鲜或部分水产']
    expect(make({ avoid }).notices.length).toBeGreaterThan(0)
    const fish = body(make({ avoid, seaDetails: ['鱼类'] }), 'restrictions')
    expect(fish.zh).toContain('鱼')
    expect(fish.en).toMatch(/\bfish\b/i)
    expect(fish.en).not.toMatch(/seafood|shellfish|shrimp|oyster/i)
    const sauces = body(make({ avoid, seaDetails: ['鱼露、蚝油、虾酱等调料'] }))
    for (const term of ['fish sauce', 'oyster sauce', 'shrimp paste']) expect(sauces.en.toLowerCase()).toContain(term)
  })

  it('keeps cooking restrictions separate from storage and preparation questions', () => {
    const card = make({ avoid: ['不含酒精或料酒', '肉类与乳制品分开'] })
    expect(body(card, 'restrictions').en).toMatch(/alcohol.*cooking wine/i)
    const check = body(card, 'questions')
    expect(check.en).toMatch(/meat.*dairy.*separat.*\?/i)
    expect(check.zh).toMatch(/肉.*(奶|乳).*分开.*？/)
  })

  it.each([['餐厅须有清真认证', 'halal'], ['餐厅须有犹太洁食认证', 'kosher']])(
    '14, 15 asks about %s without asserting certification or inventing other limits', (value, term) => {
      const card = make({ avoid: [value] })
      expect(body(card, 'questions').en.toLowerCase()).toContain(term)
      expect(body(card, 'questions').zh).toMatch(/认证.*？/)
      expect(body(card, 'questions').en).toContain('?')
      expect(categories(card)).not.toContain('restrictions')
    })

  it.each([['纯素', 'vegan'], ['蛋奶素', 'lacto-ovo'], ['蛋素', 'ovo'], ['奶素', 'lacto']])(
    '16–19 translates %s without automatically requiring a vegetarian-only restaurant', (veg, name) => {
      const card = make({ veg })
      const { zh, en } = body(card, 'vegetarian')
      expect(zh).toContain(veg)
      expect(en.toLowerCase()).toContain(name)
      if (veg === '纯素' || veg === '奶素') expect(en).toMatch(/egg/i)
      if (veg === '纯素' || veg === '蛋素') expect(en).toMatch(/dairy/i)
      if (veg === '纯素') expect(en).toMatch(/honey/i)
      expect(body(card, 'questions').en).toBe('')
    })

  it('20 names only selected custom limits and asks the stricter explicit venue question once', () => {
    const card = make({ veg: '自定义', vegAvoid: ['动物油脂', '肉汤', '鱼露、蚝油等'],
      vegExtra: ['必须是全素食餐厅', '必须是纯素餐厅', '避开葱蒜等五辛'] })
    const { en } = body(card)
    for (const term of [/animal fat/i, /stock|broth/i, /fish sauce/i, /oyster sauce/i, /allium/i]) expect(en).toMatch(term)
    expect(en).not.toMatch(/egg|dairy|honey/i)
    expect(body(card, 'questions').en).toMatch(/vegan/i)
    expect(body(card, 'questions').en.match(/\?/g)).toHaveLength(1)
  })

  it('preserves the stricter custom limits when the diet section also selects vegetarian', () => {
    const card = make({ avoid: ['吃素'], veg: '自定义', vegAvoid: ['鸡蛋', '奶制品', '蜂蜜'] })
    const { zh, en } = body(card)
    for (const term of ['鸡蛋', '乳制品', '蜂蜜']) expect(zh).toContain(term)
    for (const term of ['egg', 'dairy', 'honey']) expect(en.toLowerCase()).toContain(term)
  })

  it('21 never promises that a lacto-ovo vegetarian with a milk allergy can consume milk', () => {
    const card = make({ veg: '蛋奶素', allergy: ['牛奶'] })
    expect(body(card, 'allergies').en).toMatch(/allerg.*milk/i)
    expect(body(card).en).not.toMatch(/I (can )?(eat|drink|consume).*?(milk|dairy)/i)
    expect(body(card).zh).not.toMatch(/可以.*奶/)
  })

  it('22 gives allergies precedence over repeated equivalent ordinary limits', () => {
    const card = make({ allergy: ['鸡蛋', 'EGGS'], avoid: ['不吃蛋'], other: 'no egg' })
    expect(body(card, 'allergies').en).toMatch(/allerg.*egg/i)
    expect(body(card).en.match(/\beggs?\b/ig)).toHaveLength(1)
    expect(body(card).zh.match(/鸡蛋/g)).toHaveLength(1)
  })

  it('23–25 translates known Chinese and English aliases but preserves unrecognized free text', () => {
    const known = make({ other: '不要猪油，avoid garlic' })
    const { zh, en } = body(known)
    expect(zh).toContain('猪油')
    expect(zh).toContain('蒜')
    expect(en).toMatch(/lard/i)
    expect(en).toMatch(/garlic/i)
    const original = 'Only on Fridays avoid MysteryLeaf'
    const unknown = make({ other: original })
    expect(unknown.notices.length).toBeGreaterThan(0)
    expect(body(unknown).zh).toContain(original)
    expect(body(unknown).en).toContain(original)
  })

  it('36 keeps the complete original note in both languages, including its last character', () => {
    const original = '只在特定情况下避开某种调料'.repeat(24) + '（需核对）'
    const card = make({ other: original, allergy: standardAllergens })
    const { zh, en } = body(card)
    expect(zh).toContain(original)
    expect(en).toContain(original)
    expect(categories(card).at(-1)).toBe('closing')
  })

  it('renders dedicated bilingual religion taboos and special certification checks from religionTaboos', () => {
    const card = make({
      religionTaboos: ['islam_no_pork', 'islam_no_alcohol', 'islam_no_pork_shared_wok', 'judaism_meat_dairy_separation'],
    })
    expect(card.state).toBe('ready')
    expect(categories(card)).toContain('religion')
    expect(categories(card)).toContain('questions')
    const { zh, en } = body(card)
    expect(zh).toContain('伊斯兰教（清真）')
    expect(zh).toContain('禁猪肉及猪源制品')
    expect(zh).toContain('禁酒精及含酒调料')
    expect(zh).toContain('无猪肉')
    expect(zh).toContain('肉奶分离')
    expect(en).toContain('Islam (Halal)')
    expect(en).toContain('No pork & pork derivatives')
    expect(en).toContain('No mixing meat & dairy')
  })

  it('renders vegetarian preset and vegExtra allium/venue requirements clearly', () => {
    const card = make({
      veg: '奶素',
      vegExtra: ['避开葱蒜等五辛', '必须是全素食餐厅'],
    })
    expect(card.state).toBe('ready')
    expect(categories(card)).toContain('vegetarian')
    expect(categories(card)).toContain('questions')
    const { zh, en } = body(card)
    expect(zh).toContain('奶素')
    expect(zh).toContain('五辛')
    expect(zh).toContain('只提供素食')
    expect(en).toContain('lacto vegetarian')
    expect(en).toContain('alliums')
  })
})
