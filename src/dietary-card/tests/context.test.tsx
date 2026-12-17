import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { recommendationsFor } from '../../lib/guide'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import type { Answers } from '../../profile/guide'
import { myPersona } from '../../profile/persona'
import { communicationData } from '../../restaurant/communication'
import { findRestaurant } from '../../restaurant/presentation'
import { CardContent } from '../CardContent'
import { cardText, generateDietaryCard } from '../generateDietaryCard'

function example(input: Partial<Answers>, id: string, dishId?: string) {
  const profile = buildProfile({ ...fallbackInfo, name: 'Private user', country: 'GB' }, normalizeAnswers(input))
  const result = recommendationsFor(myPersona(profile), profile, { asOf: '2026-12-17' })
  const venue = findRestaurant(result, id)!
  const item = dishId ? venue.dishes.find(d => d.dishId === dishId) : undefined
  if (dishId) expect(item).toBeDefined()
  const context = communicationData(venue, result.criteria, item)
  const card = generateDietaryCard(profile, context)
  return { profile, context, card, text: cardText(card) }
}

describe('Card context and staff-facing content', () => {
  it('28 asks only once about the current branch and keeps names off the generic card', () => {
    const { profile, text } = example({ avoid: ['餐厅须有犹太洁食认证'] }, 'palm')
    expect(text).toContain('棕榈香厨\n[Mock] Palm & Spice')
    expect(text.match(/kosher/gi)).toHaveLength(1)
    expect(text).toMatch(/犹太洁食认证？/)
    expect(cardText(generateDietaryCard(profile))).not.toMatch(/棕榈香厨|Palm|Mock/)
  })

  it('does not manufacture a pending question or certification claim for a verified venue', () => {
    const { text } = example({ avoid: ['餐厅须有清真认证'] }, 'palm')
    expect(text).toContain('valid halal certification.')
    expect(text).not.toMatch(/halal certification\?|已核实|verified halal/)
  })

  it('29 identifies a pending dish and asks for missing recipe data', () => {
    const { text } = example({ avoid: ['不吃猪肉'] }, 'pearl', 'pearl-noodles')
    expect(text).toMatch(/珠廊小馆.*Pearl Arcade.*鲜汤云吞.*Wonton Soup/s)
    expect(text).toMatch(/完整配料.*broth/s)
    expect(text).not.toMatch(/有效的清真认证|shared fryer|EXCLUDED/)
  })

  it('warns about a known conflict and keeps the remaining kitchen questions', () => {
    const { text, context } = example({ allergy: ['花生'] }, 'palm', 'chicken')
    expect(text).toContain('豉油鸡\nSoy Sauce Chicken')
    expect(text).toMatch(/存在饮食冲突.*花生油.*peanut oil/s)
    expect(text).toMatch(/油锅.*fryer.*器具.*utensils.*备餐区.*preparation area/s)
    expect(text).not.toMatch(/点餐|我想点|order|适合您|allergen.free|推荐/)
    expect(context.conflicts?.length).toBeGreaterThan(0)
  })

  it('never presents a missing personal answer as a question for staff', () => {
    const { text, card } = example({ allergy: ['花生'], allergyUncertain: true }, 'palm', 'douhua')
    expect(card.notices.length).toBeGreaterThan(0)
    expect(text).not.toMatch(/Settings|请先确认过敏原|unknown allergen|过敏原尚未确认/i)
    expect(text).toContain('我对花生过敏')
  })

  it('34 copies all titles and lines in display order, without markup or private information', () => {
    const { card, text } = example({ veg: '纯素', allergy: ['花生'] }, 'saffron', 'saffron-greens')
    const blocks = card.sections.map(s => [...s.title ? [s.title] : [], ...s.lines]
      .flatMap(line => [line.textZh, line.textEn]).join('\n'))
    expect(text).toBe(blocks.join('\n\n'))
    expect(text.endsWith('谢谢您的帮助！\nThank you for your help!')).toBe(true)
    expect(text).not.toMatch(/<p>|Private user|GB|saffron-greens|ruleId|Show to Staff|\.svg/)
  })

  it('preserves explicitly selected cooking ingredients alongside a vegetarian diet', () => {
    const { profile } = example({ veg: '蛋奶素', avoid: ['不吃猪肉'], porkDetails: ['猪油', '猪骨汤'] }, 'willow')
    const text = cardText(generateDietaryCard(profile))
    expect(text).toMatch(/猪油.*猪骨汤.*lard.*pork bone broth/s)
  })

  it('39–40 renders the same bilingual body in both site languages without controls', () => {
    const { profile } = example({ allergy: ['鸡蛋', '牛奶'] }, 'willow')
    const render = () => renderToStaticMarkup(<CardContent card={generateDietaryCard(profile)} />)
    const markup = render()
    profile.basicInfo.language = 'zh-CN'
    expect(render()).toBe(markup)
    expect(markup).toMatch(/lang="zh-CN">我对.*lang="en">I am allergic to/s)
    expect(markup).not.toMatch(/<button|<select|<input|Private user/)
  })
})
