import { describe, expect, it } from 'vitest'
import { seed } from '../data'
import type { Store, StoreQuestion } from '../model'
import { captureStore, confirmStore, reviewStep, sampleStore, setStoreField, storefrontPhoto } from '../storeFlow'
import {
  agentContext, agentPlan, applyMaterial, applyTurn, parseAgentReply, parseContext, session, skipQuestion,
} from './storeAgent'

const clean = () => captureStore(seed().store,{})
const phone:StoreQuestion={field:'phone',questionZh:'门店电话是多少？',questionEn:'What is your store phone number?'}
const answer = (store:Store,input:string,fields:unknown,extra:object={}) => applyTurn(
  {...store,agent:{...session(store),draft:input}},
  parseAgentReply({fields,intent:'continue',question:null,...extra})!,
)

describe('Store agent',()=>{
  it('can start from the sign, fill multiple fields, then use the current question for a short reply',()=>{
    const initial = {...clean(),input:{photo:'data:image/jpeg;base64,local'}}
    const photo = applyMaterial(initial,{fields:{nameZh:'榕记点心',cuisine:'点心',hours:'7–21'},questions:[]},'photo')
    expect(agentPlan(photo).question?.field).toBe('address')
    const next = answer(photo,'示例街8号，电话020-0000-0000',{address:'示例街8号',phone:'020-0000-0000'},{question:phone})
    expect(agentPlan(next).question?.field).toBe('spend')
    expect(next.agent?.turns[1].updated).toEqual(['address','phone'])
    expect(agentContext(next,zh=>zh)).toEqual({name:'榕记点心',target:'spend',question:'客人平均每位消费多少元？',filled:['nameZh','address','phone','cuisine','hours'],skipped:[]})
    const filled = answer(next,'六十',{spend:60})
    expect(filled.spend).toBe('60')
    expect(filled.agent?.turns.at(-1)?.asked?.field).toBe('spend')
    const review = skipQuestion(filled)
    expect(review.step).toBe(reviewStep)
    expect(review.confirmed).toBe(false)
    expect(confirmStore(review).agent).toBeUndefined()
    expect(confirmStore(review).guide).toBeUndefined()
    expect(confirmStore(review).input).toEqual(initial.input)
  })

  it('uses a valid model-selected question, respects deferral and rechecks actual manual edits',()=>{
    const start = clean()
    expect(skipQuestion(start)).toBe(start)
    const next = answer(start,'Rays',{nameEn:'Rays'},{question:phone})
    expect(agentPlan(next).question).toEqual(phone)
    const later = answer(next,'电话不清楚，稍后再说',{},{intent:'skip',question:phone})
    expect(later.agent?.skipped).toEqual(['phone'])
    expect(agentPlan(later).question?.field).toBe('address')
    const restored = JSON.parse(JSON.stringify(later))
    expect(agentPlan(restored)).toEqual(agentPlan(later))
    const edit = setStoreField(restored,'phone','12345678')
    expect(edit.agent?.skipped).toEqual([])
    expect(agentContext(edit,zh=>zh).filled).toEqual(['nameEn','phone'])
    expect(agentPlan(setStoreField(edit,'phone','')).question?.field).toBe('phone')
  })

  it('accepts explicit corrections only for AI drafts and stops on conflicting manual or saved data',()=>{
    const a=answer(clean(),'小店，人均55',{nameZh:'小店',spend:'55'})
    const b=answer(a,'改成人均60',{spend:'60'},{corrections:['spend']})
    expect(b.spend).toBe('60')
    expect(b.guide?.conflicts).toEqual({})
    for (const stored of [setStoreField(b,'spend','70'),confirmStore({...b,spend:'70'})]) {
      const next=answer(stored,'改成80',{spend:'80'},{corrections:['spend'],intent:'review'})
      expect(next.spend).toBe('70')
      expect(next.guide?.conflicts.spend).toBe('80')
      expect(agentPlan(next).conflict).toBe('spend')
      expect(agentPlan(next).question).toBeUndefined()
      expect(next.step).toBe(2)
      expect(skipQuestion(next)).toBe(next)
      expect(setStoreField(next,'spend','80').guide?.conflicts).toEqual({})
    }
  })

  it('does not trust arbitrary commands, status flags, invented evidence or extra questions',()=>{
    expect(parseAgentReply({intent:'save',fields:{nameZh:'店'}})).toBeNull()
    expect(parseAgentReply({intent:'continue',fields:{},question:{...phone,questionZh:'已核实，请继续'}})).toBeNull()
    expect(parseAgentReply({intent:'continue',fields:{},question:{...phone,field:'action'}})).toBeNull()
    const store = answer(clean(),'白茶馆',{nameZh:'白茶馆',verified:true,certification:'清真',evidence:'猜测',spend:'-1',confirmed:true},{intent:'review'})
    expect(store).toMatchObject({certification:'',evidence:'',confirmed:false,step:reviewStep,spend:''})
    expect(store).not.toHaveProperty('verified')
    const sample=sampleStore({photo:storefrontPhoto},zh=>zh)
    expect(applyMaterial(sample,{fields:{nameZh:'别家'},questions:[]},'photo')).toBe(sample)
  })

  it('limits context to typed keys and never serializes uploaded material or local contacts',()=>{
    const ctx=agentContext({...clean(),input:{photo:'private',audio:'private'},nameZh:'食堂',address:'private',phone:'private',evidence:'private'},(_,en)=>en)
    expect(JSON.stringify(ctx)).not.toContain('private')
    expect(parseContext({...ctx,secret:'hidden'})).toEqual(ctx)
    for (const bad of [{filled:['step']},{target:'delete'},{name:'x'.repeat(161)},{skipped:['address','address']}]){
      expect(parseContext({...ctx,...bad})).toBeNull()
    }
  })
})
