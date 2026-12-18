import { describe,expect,it } from 'vitest'
import { seed } from '../data'
import { typedDishes, reviewBatch } from '../menuRows'
import { captureStore, confirmStore, mergeStore, missingFields, nextGuideStep, sampleStore, setStoreField } from '../storeFlow'
import { addMenuAnalysis, maxMenuItems, parseMenu, parseStore } from './importAnalysis'

const photo = {photo:'data:image/jpeg;base64,/9j/2Q=='}
const entry = {nameZh:'小笼包', nameEn:'Soup Dumplings',price:'￥ １５.５０ 元',category:'dimSum'}
const ask = {field:'phone',questionZh:'如何联系这家店？',questionEn:'How can we reach you?'}

describe('AI menu review',()=>{
  it('keeps decimals and printed prices for review without assigning unknown amounts',()=>{
    const list = parseMenu({items:[
      entry,{nameZh:'凉茶',price:0},{nameZh:'蒸鱼',price:'时价'},{nameEn:'Coffee',price:'18 / 24'},
      {nameZh:'糕点',price:'10',uncertain:true},{nameZh:'牛河',price:null},{nameZh:'水',price:-5},
    ]})!
    const batch = addMenuAnalysis({rows:[],input:photo},list,[])
    expect(batch.rows.map(r=>r.dish.price)).toEqual(['15.50','0','','','','',''])
    expect(batch.rows.map(r=>r.selected)).toEqual([true,true,false,false,false,false,false])
    expect(batch.rows[2].priceNote).toBe('时价')
    expect(batch.rows[3].priceNote).toBe('18 / 24')
    expect(batch.rows[3].dish.nameZh).toBe('')
    expect(parseMenu({items:[{...entry,uncertain:'true'}]})?.items[0].price).toBe('')
    expect(parseMenu(list)).toEqual(list)
    expect(addMenuAnalysis(batch,list,[])).toBe(batch)
    const {remaining,saved} = reviewBatch(batch,[])
    expect(remaining.parsed).toBe(true)
    expect(remaining.input).toBe(photo)
    expect(saved).toHaveLength(2)
    expect(saved.every(d=>!d.input.photo && !d.demo && !Object.keys(d.details).length)).toBe(true)
  })
  it('prevents model data from approving entries, overriding IDs, or replacing known dishes',()=>{
    const list = parseMenu({items:[{...entry,id:'override',status:'saved',selected:true,details:{},demo:true},
      {nameZh:'鸡汤',price:22},{nameZh:'鸡 汤',price:23}]})!
    const existing = typedDishes('小笼包 18')
    const batch = addMenuAnalysis({rows:[],input:photo},list,existing)
    expect(batch.rows[0].dish.id).not.toBe('override')
    expect(batch.rows[0].dish.status).toBe('draft')
    expect(batch.rows[0].dish.demo).toBeUndefined()
    expect(batch.rows.map(r=>r.selected)).toEqual([false,true,false])
    expect(reviewBatch(batch,existing).issues).toEqual(['existing',undefined,'repeated'])
    batch.rows[2].selected=true
    expect(reviewBatch(batch,existing).saved).toEqual([])
  })
  it('rejects invalid lists and never attaches AI to sample material',()=>{
    for (const raw of [null,{}, {items:[]},{items:[{price:10}]},{items:Array(maxMenuItems+1).fill(entry)}])
      expect(parseMenu(raw)).toBeNull()
    const batch = {rows:[],input:{demo:true,photo:'/images/menu.svg'}}
    expect(addMenuAnalysis(batch,parseMenu({items:[entry]})!,[])).toBe(batch)
  })
})

describe('AI store guide',()=>{
  it('separates initial seed fields and demo suggestions from real store material',()=>{
    const start = seed().store
    const legacy = {...start,initialExample:undefined}
    const sample = sampleStore({},zh=>zh)
    for (const store of [start,legacy,sample]) {
      const draft = captureStore(store,photo)
      expect([draft.nameZh,draft.nameEn,draft.spend,draft.hours,draft.cuisine]).toEqual(['','','','',''])
    }
    expect(captureStore({...sample,phone:'020'},photo).phone).toBe('020')
    expect(captureStore(confirmStore(start),photo).nameZh).toBe('榕记点心')
  })
  it('only accepts legitimate fields, does not invent credentials, and skips complete steps',()=>{
    const data = parseStore({fields:{nameEn:'Only English',hours:'9–5',address:'Example Street',phone:'未知',
      spend:'-1',confirmed:true,step:99,verified:true},questions:[ask,ask,{...ask,field:'step'},{...ask,field:'hours'}]})!
    expect(data.fields).toEqual({nameEn:'Only English',hours:'9–5',address:'Example Street'})
    expect(data.questions).toEqual([ask])
    const draft = mergeStore(captureStore(seed().store,photo),data)
    expect(draft.step).toBe(1)
    expect(missingFields(draft,1)).toEqual(['phone'])
    expect(nextGuideStep(draft,3)).toBe(4)
    expect(draft.confirmed).toBe(false)
    expect(draft.certification).toBe('')
    expect(parseStore({fields:{nameZh:null,phone:false}})).toBeNull()
  })
  it('handles a conflicting spend and allows explicit correction without overwriting other edits',()=>{
    const draft = captureStore(seed().store,photo)
    draft.spend='80'
    draft.phone='020-0000'
    const extracted = parseStore({fields:{nameZh:'小馆',spend:'￥66',certification:'商家自述'}})!
    const result = mergeStore(draft,extracted)
    expect(result.guide?.conflicts).toEqual({spend:'66'})
    expect(result.spend).toBe('80')
    expect(result.phone).toBe(draft.phone)
    expect(missingFields(result,4)).toContain('evidence')
    const changed = setStoreField(result,'spend','70')
    expect(changed.guide?.conflicts).toEqual({})
    const confirmed = confirmStore(changed)
    expect(confirmed.spend).toBe('70')
    expect(confirmed.guide).toBeUndefined()
    expect(confirmed.evidence).toBe('')
  })
})
