import { describe, expect, it } from 'vitest'
import { blankDish, questionFields } from '../model'
import { replaceDishSource } from '../dishReview'
import { applyAnalysis, applyReply, parseAnalysis } from './dishAnalysis'

const fixture = {
  nameZh:'葱油拌面',nameEn:'Scallion Noodles',category:'rice',ingredients:['面条','葱'],
  method:'拌制',potentialAllergens:['wheat'],followUp:{field:'sauces',questionZh:'拌面酱汁含有哪些配料？',questionEn:'What goes into the noodle sauce?'},
}
const result = parseAnalysis(fixture)!
const original = () => replaceDishSource(blankDish(),{photo:'data:image/jpeg;base64,example'})
const zh = (s:string)=>s

describe('DeepSeek photo review',()=>{
  it.each(questionFields)('applies a local answer to only the requested %s field',field=>{
    const outcome = parseAnalysis({...fixture,followUp:{...fixture.followUp,field}})!
    const draft = applyAnalysis(original(),outcome,zh)
    draft.photoReview!.reply = '商家手动回答'
    const applied = applyReply(draft)
    expect(applied.details).toEqual({...draft.details,[field]:{value:'商家手动回答',status:'unknown'}})
    expect(applied.photoReview?.state).toBe('applied')
  })
  it('rejects invalid, unsafe or incomplete responses',()=>{
    for (const bad of [null,{}, {...fixture, isDish:false},{...fixture, category:'fake'},
      {...fixture,followUp:{...fixture.followUp, field:'price'}},{...fixture,followUp:{...fixture.followUp,questionZh:''}}]) {
      expect(parseAnalysis(bad)).toBeNull()
    }
    const clean = parseAnalysis({...fixture, price:'18',cookingOil:'花生油',confirmed:true,potentialAllergens:['safe','__proto__']})!
    expect(clean).not.toHaveProperty('price')
    expect(clean.potentialAllergens).toEqual([])
    expect(clean).not.toHaveProperty('confirmed')
    const dish = applyAnalysis(original(),clean,zh)
    expect(dish.price).toBe('')
    expect(dish.details.cookingOil).toBeUndefined()
    expect(dish.details.allergens).toBeUndefined()
    expect(dish.details.crossContact).toBeUndefined()
  })
  it('only fills blanks and leaves confirmation to the merchant',()=>{
    const start = original()
    start.nameZh='本店葱油面'
    start.price='27'
    start.details.ingredients={value:'手工面',status:'confirmed'}
    const next = applyAnalysis(start,result,zh)
    expect([next.nameZh,next.nameEn,next.price]).toEqual(['本店葱油面','Scallion Noodles','27'])
    expect(next.details.ingredients).toEqual(start.details.ingredients)
    expect(next.details.method?.status).toBe('suggested')
    expect(next.details.allergens?.value).toBe('可能含有小麦')
    expect(next.details.sauces).toBeUndefined()
    next.photoReview!.reply='生抽和糖'
    const answered = applyReply(next)
    expect(answered.details.sauces).toEqual({value:'生抽和糖',status:'unknown'})
    expect(applyReply(answered)).toBe(answered)
    next.details.sauces={value:'酱油',status:'confirmed'}
    expect(applyReply(next)).toBe(next)
  })
  it('clears stale suggestions on photo change but keeps edits and confirmed fields',()=>{
    const next = applyAnalysis(original(),result,zh)
    next.nameEn='Our house noodles'
    next.details.method!.status='confirmed'
    const changed = replaceDishSource(next,{photo:'different'})
    expect(changed.photoReview).toBeUndefined()
    expect(changed.nameZh).toBe('')
    expect(changed.nameEn).toBe('Our house noodles')
    expect(changed.details.ingredients).toBeUndefined()
    expect(changed.details.method).toEqual(next.details.method)
    expect(changed.category).toBe('other')
  })
})
