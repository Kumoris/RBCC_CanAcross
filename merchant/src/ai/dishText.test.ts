import { expect, it } from 'vitest'
import { blankDish } from '../model'
import { replaceDishSource } from '../dishReview'
import { applyDishText, parseDishText } from './dishText'

const data = {draft:{kind:'dish',fields:{
  nameZh:'玉米虾饺',price:'￥28.50',category:'dimSum',ingredients:'玉米、虾仁',method:'蒸',
  id:'external',confirmed:true,allergens:'未知',
}}}
const parsed = parseDishText(data)!
const make = ()=>replaceDishSource(blankDish(),{text:'玉米虾饺，每份28.50元。玉米和虾仁，蒸。'})

it('only accepts one dish and only suggests supplied fields',()=>{
  for (const draft of [{kind:'store',fields:{}},{kind:'menu',items:[{nameZh:'云吞'}]},{kind:'clarify'},{kind:'dish',fields:{}}]) {
    expect(parseDishText({draft})).toBeNull()
  }
  const dish = make()
  const next = applyDishText(dish,parsed)
  expect(next).toMatchObject({id:dish.id,nameZh:'玉米虾饺',price:'28.50',category:'dimSum',status:'draft'})
  expect(next.details).toEqual({ingredients:{value:'玉米、虾仁',status:'suggested'},method:{value:'蒸',status:'suggested'}})
  expect(dish.details).toEqual({})
  expect(applyDishText({...dish,input:{demo:true,text:'示例'}},parsed).textReview).toBeUndefined()
  expect(parseDishText({draft:{kind:'dish',fields:{nameZh:'虾饺',price:'时价'}}})?.question?.field).toBe('price')
})

it('preserves prior fields, edits, conflicts, and kitchen confirmations on a new analysis',()=>{
  const dish = make()
  dish.nameZh='手工玉米虾饺'
  dish.price='29'
  dish.details.method={value:'蒸制',status:'confirmed'}
  dish.details.sauces={value:'待确认',status:'conflict'}
  const next=applyDishText(dish,parsed)
  expect(next).toMatchObject({nameZh:dish.nameZh,price:'29',details:dish.details})
  expect(next.textReview?.filled).toEqual({category:'dimSum',ingredients:'玉米、虾仁'})
  next.details.ingredients!.status='confirmed'
  const edited=replaceDishSource(next,{text:'玉米虾饺 30元'})
  expect(edited.details).toEqual(next.details)
  expect(edited.category).toBe('other')
  expect(edited.textReview).toBeUndefined()
  expect(edited.price).toBe('29')
})

it('keeps photo and text suggestions separate when replacing either source',()=>{
  const dish = make()
  dish.input.photo='first'
  dish.photoReview={state:'asking',reply:'',filled:{nameEn:'Shrimp'},question:{field:'sauces',questionZh:'酱汁？',questionEn:'Sauce?'}}
  dish.nameEn='Shrimp'
  dish.details.method={value:'蒸制',status:'suggested'}
  const next=applyDishText(dish,parsed)
  const note=replaceDishSource(next,{...next.input,text:'修改介绍'})
  expect(note.details.ingredients).toBeUndefined()
  expect(note.details.method).toEqual(dish.details.method)
  expect(note.nameEn).toBe('Shrimp')
  expect(note.price).toBe('')
  const photo=replaceDishSource(next,{...next.input,photo:'second'})
  expect(photo.details.ingredients).toEqual(next.details.ingredients)
  expect(photo.details.method).toBeUndefined()
  expect(photo.price).toBe('28.50')
})
