import { createRequire } from 'node:module'
import { describe, it, expect } from 'vitest'
import { staffQuestions } from '../src/restaurant/communication'

const require = createRequire(import.meta.url)
const { CatalogStore } = require('./catalogStore.cjs')
const { analyzeFacts } = require('./merchantFacts.cjs')
const { venueId } = require('./localMenuStore.cjs')
const confirmed=(value:string)=>({value,status:'confirmed'})
const known={ingredients:confirmed('鲜虾、米浆'),broth:confirmed('无'),sauces:confirmed('酱油')}
const lard={...known,cookingOil:confirmed('猪油')}
const row={nameZh:'鲜虾肠粉',nameEn:'',priceFen:2850,category:'rice',dishId:'M_RONGJI_a',imageRef:null}
let items:unknown[]=[]
const store = new CatalogStore(undefined,{read:async()=>({items,revision:3})})
async function evaluate(facts:object,porkDetails:string[]=[],options:object={}){
  items=[{...row,facts}]
  const body={profile:{answers:{avoid:['不吃猪肉'],porkDetails}},...options}
  const result=await store.getVenueDetail(venueId,body)
  const direct=await store.getDishDetail(row.dishId,body)
  expect(direct.revision).toBe(result.revision)
  expect(direct.dish).toEqual(result.dishes[0])
  return direct.dish
}
describe('Merchant-only menu and evidence',()=>{
  it('keeps same-name dishes separate from the Guangzhou catalog, with no invented venue price or rating',async()=>{
    const baseline=await store.ensureLoaded()
    items=[]
    expect((await store.getVenueDetail(venueId)).venue.totalDishCount).toBe(0)
    expect(await store.getDishDetail(row.dishId)).toBeNull()
    items=[{...row,facts:lard},{...row,dishId:'M_RONGJI_b',priceFen:0,facts:{}}]
    const view=await store.getVenueDetail(venueId)
    expect(view.criteria.mode).toBe('browse')
    expect(view.venue.totalDishCount).toBe(2)
    expect(view.venue.priceRmb).toBeUndefined()
    expect(view.venue.rating).toBeUndefined()
    expect(view.dishes[0]).toMatchObject({nameEn:'鲜虾肠粉',dishPriceRmb:28.5,source:'merchant'})
    expect(view.dishes[1].dishPriceRmb).toBe(0)
    expect(store.dishesById.has(row.dishId)).toBe(false)
    expect(store.venuesById.has(venueId)).toBe(false)
    expect(await store.ensureLoaded()).toEqual(baseline)
  })
  it('asks the visitor about confirmed lard, never the kitchen',async()=>{
    for(const details of [[],['范围不确定，需再确认']]){
      const dish=await evaluate(lard,details)
      expect(dish.status).toBe('NEEDS_CONFIRMATION')
      expect(dish.pendingChecks).toMatchObject([{ruleType:'profile',ruleId:'PORK_SCOPE'}])
      expect(staffQuestions(dish.pendingChecks)).toEqual([])
    }
    expect((await evaluate(lard,['只避开猪肉本身'])).status).toBe('MATCHED')
    for(const details of [['猪油'],['全部猪来源成分']]){
      const dish=await evaluate(lard,details)
      expect(dish.status).toBe('EXCLUDED')
      expect(dish.conflicts).toContainEqual(expect.objectContaining({ingredientId:'lard'}))
    }
  })
  it('asks staff when oil or other relevant evidence is incomplete',async()=>{
    const unknown=await evaluate(known,['猪油'])
    expect(unknown.status).toBe('NEEDS_CONFIRMATION')
    expect(staffQuestions(unknown.pendingChecks)[0].zh).toContain('猪油')
    for(const facts of [{},{ingredients:confirmed('未知食材')},{...known,cookingOil:confirmed('秘制油')},
      {...known,cookingOil:confirmed('可能含有猪油')},{...known,cookingOil:{value:'Lard',status:'suggested'}},
      {...known,cookingOil:{value:'猪油',status:'unknown'}}]){
      expect((await evaluate(facts,['猪油'])).status).toBe('NEEDS_CONFIRMATION')
    }
  })
  it('uses whole names and preserves uncertainty and negation in Chinese and English',async()=>{
    for(const text of ['不含猪油','No lard','lard-free','不使用猪油','可能含有猪油','may contain lard']){
      expect(analyzeFacts({cookingOil:confirmed(text)}).confirmed.has('lard')).toBe(false)
    }
    for(const text of ['猪油','使用猪油','LARD','pork fat']){
      expect(analyzeFacts({cookingOil:confirmed(text)}).confirmed.has('lard')).toBe(true)
    }
    expect((await evaluate({...known,cookingOil:confirmed('不含猪油')},['猪油'])).status).toBe('MATCHED')
    expect((await evaluate({...lard,ingredients:confirmed('猪肉、可能含有花生')})).status).toBe('EXCLUDED')
    expect((await evaluate({...lard,ingredients:confirmed('猪肉、米浆')})).status).toBe('EXCLUDED')
  })
  it('keeps explicit allergy, religious and temporary conflicts above pending preferences',async()=>{
    for(const options of [{overrideAllergens:['虾蟹等甲壳类']},{religionTabooIds:['islam_no_pork']},{extras:['pork']}]){
      const dish=await evaluate(lard,[],options)
      expect(dish.status).toBe('EXCLUDED')
      expect(dish.conflicts.length).toBeGreaterThan(0)
    }
    const paused=await evaluate(lard,['猪油'],{pausedNeeds:['diet:不吃猪肉']})
    expect(paused.conflicts).toEqual([])
    expect(paused.pendingChecks.some((check:{ruleId:string})=>check.ruleId==='PORK_SCOPE')).toBe(false)
  })
})
