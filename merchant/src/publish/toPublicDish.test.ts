import { describe, expect, it } from 'vitest'
import { blankDish, type Dish } from '../model'
import { photoMatches, publicationPhoto, toPublicDish } from './toPublicDish'

const saved: Dish = {
  ...blankDish(), id:'demo', status:'saved', nameEn:'  Shrimp rolls  ', price:'28.50',
  input:{text:'PRIVATE',photo:'data:image/jpeg;base64,PRIVATE'},
  details:{ingredients:{status:'suggested',value:'虾'},cookingOil:{status:'unknown',value:'猪油'}},
}
describe('Public dish projection',()=>{
  it('publishes the current dish photo, never other materials, and tracks replacement or removal',async()=>{
    const dish={...saved,image:'/images/fish.webp',input:{photo:'/images/rolls.webp',text:'Private note'}}
    const photo=await publicationPhoto(dish)
    expect(photo).toBe('/images/rolls.webp')
    expect(await photoMatches(dish,photo)).toBe(true)
    expect(await photoMatches(dish,null)).toBe(false)
    expect(await photoMatches(dish,'/images/fish.webp')).toBe(false)
    expect(toPublicDish(dish,photo)).not.toHaveProperty('input')
    expect(await publicationPhoto({...dish,input:{}})).toBe('/images/fish.webp')
    expect(await publicationPhoto({...saved,input:{text:'Private note'}})).toBeNull()
    expect(await photoMatches({...saved,input:{}},photo)).toBe(false)
    await expect(publicationPhoto({...saved,input:{photo:'https://example.invalid/photo.jpg'}})).rejects.toThrow('photo')
  })
  it('omits private context, source pictures, and review metadata',()=>{
    expect(toPublicDish(saved,null)).toEqual({
      nameZh:'', nameEn:'Shrimp rolls', category:'other', priceFen:2850, imageRef:null,
      facts:{ingredients:{status:'suggested',value:'虾'},cookingOil:{status:'unknown',value:'猪油'}},
    })
  })
  it('accepts a single name, zero price and an empty recipe',()=>{
    expect(toPublicDish({...saved,nameEn:'',nameZh:'茶',price:'0',details:{}},null))
      .toMatchObject({nameZh:'茶',priceFen:0,facts:{}})
  })
  it.each(['','1.234','-5','NaN','1e5','0x34','9999999999999999999'])('rejects price %s',price=>{
    expect(()=>toPublicDish({...saved,price},null)).toThrow()
  })
  it('requires saved dishes with nonempty names, nonempty confirmations and resolved conflicts',()=>{
    expect(()=>toPublicDish({...saved,status:'draft'},null)).toThrow()
    expect(()=>toPublicDish({...saved,nameEn:'  '},null)).toThrow()
    expect(()=>toPublicDish({...saved,details:{broth:{value:' ',status:'confirmed'}}},null)).toThrow()
    expect(()=>toPublicDish({...saved,details:{broth:{value:'A ? B',status:'conflict'}}},null)).toThrow()
  })
})
