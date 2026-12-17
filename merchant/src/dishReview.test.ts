import { describe, expect, it } from 'vitest'
import { blankDish } from './model'
import { applyDishSample, applyOilReply, displayValue, reviewDish, replaceDishSource } from './dishReview'

const zh = (x: string) => x
const en = (_: string, x: string) => x
const example = () => applyDishSample(blankDish(), {photo: '/images/rolls.webp', demo: true}, zh)

describe('dish review', () => {
  it('never infers oils, sauces or cross-contact from the preset photo', () => {
    const dish = example()
    expect(dish.details.cookingOil).toBeUndefined()
    expect(dish.details.sauces).toBeUndefined()
    expect(dish.details.crossContact).toBeUndefined()
    expect(reviewDish(dish, []).verified).toHaveLength(0)
    expect(displayValue(dish.details.ingredients, en)).toBe('Shrimp, rice batter')
    expect(displayValue({value:'原材料',status:'confirmed'}, en)).toBe('原材料')
  })

  it('adds oil, sesame sauce and potential allergens as suggestions only', () => {
    const dish = applyOilReply(example(), en)
    expect(dish.details.cookingOil).toMatchObject({status:'suggested', value:'Peanut oil'})
    expect(dish.details.sauces?.value).toContain('sesame oil')
    expect(dish.details.allergens?.value).toContain('peanuts')
    expect(reviewDish(dish, []).verified).toHaveLength(0)
  })

  it('keeps soy from a voice or text sample when the follow-up adds sesame', () => {
    const dish = applyOilReply(applyDishSample(blankDish(), {photo:'/images/rolls.webp',text:'淋上酱油',demo:true}, zh), zh)
    expect(dish.details.sauces?.value).toContain('酱油、少量芝麻油')
    expect(dish.details.allergens?.value).toContain('大豆')
  })

  it('keeps merchant edits and highlights any contradictory sample suggestions', () => {
    const original = example()
    original.nameZh = '招牌鲜虾肠粉'
    original.price = '22.50'
    original.details.cookingOil = {value:'菜籽油',status:'confirmed'}
    const next = applyOilReply(applyDishSample(original, original.input, zh), zh)
    expect(next.nameZh).toBe(original.nameZh)
    expect(next.price).toBe('22.50')
    expect(next.details.cookingOil).toMatchObject({value:'菜籽油',status:'conflict',alternative:'oil'})
    expect(reviewDish(next, []).conflicts).toEqual(['cookingOil'])
    expect(original.details.cookingOil.status).toBe('confirmed')
  })

  it('never suggests shrimp on another dish in the demo catalogue', () => {
    const tart = {...blankDish(),nameZh:'酥皮蛋挞',input:{photo:'/images/tarts.webp',demo:true}}
    expect(applyDishSample(tart, example().input, zh)).toBe(tart)
    expect(applyOilReply(tart, zh)).toBe(tart)
  })

  it('detects duplicates across languages, allows edits of the same ID and validates price', () => {
    const dish = example()
    expect(reviewDish(dish, [dish]).duplicate).toBeUndefined()
    const another = {...blankDish(),nameEn:'Shrimp  Rice Rolls',price:'0'}
    expect(reviewDish(another,[dish]).duplicate).toBe(dish)
    expect(reviewDish(another,[]).invalidPrice).toBe(false)
    expect(reviewDish({...another,price:'0.123'},[]).invalidPrice).toBe(true)
    expect(reviewDish(blankDish(),[]).invalidName).toBe(true)
  })
})

it('drops unconfirmed guesses when a real photo replaces the demo', () => {
  const dish = example()
  dish.details.ingredients = {value:'鲜虾、米浆、葱花',status:'confirmed'}
  const next = replaceDishSource(dish,{photo:'data:image/jpeg;base64,test'})
  expect(next.details.ingredients).toEqual(dish.details.ingredients)
  expect(next.details.allergens).toBeUndefined()
  expect(next.details.method).toBeUndefined()
  expect(applyOilReply(next,zh)).toBe(next)
})
