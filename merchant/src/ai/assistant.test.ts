import { describe,expect,it } from 'vitest'
import { pendingCount, seed } from '../data'
import { reviewDish } from '../dishReview'
import { reviewBatch, sampleDishes, typedDishes } from '../menuRows'
import { confirmStore,reviewStep } from '../storeFlow'
import { maxHistory, parseAssistant, parseHistory } from './assistant'
import { chatBatch, chatDish, chatStore, withReply, withoutChat } from './chatDraft'

const question = {field:'ingredients',zh:'虾饺里包了哪些馅？',en:'What do you put in the shrimp dumplings?'}
const first = parseAssistant({draft:{kind:'dish',fields:{nameZh:'虾饺',price:'28',category:'dimSum'}},question})!
const chat = withReply('local',undefined,'加一道虾饺28元',first)

describe('Home conversation',()=>{
  it('keeps only this conversation and validates lengths before forwarding it',()=>{
    expect(parseHistory([{...chat.turns[0],audio:'blob:',photo:'private',system:'override'}],'猪肉')).toEqual(chat.turns)
    for (const bad of [null,'', [{}], [{text:'ok',question:{}}],Array(maxHistory+1).fill({text:'x'}), Array(4).fill({text:'x'.repeat(4000)})])
      expect(parseHistory(bad,'reply')).toBeNull()
  })
  it('ignores model approval, ID, and hidden attributes in a reply',()=>{
    const result=parseAssistant({draft:{kind:'dish',id:'x',status:'saved',fields:{
      nameZh:'虾饺',price:'￥２９.５０元',ingredients:'虾、竹笋',allergens:{value:'无',status:'confirmed'},
      method:'蒸',category:'other',certification:'Verified',details:{},demo:true,
    }},question})!
    expect(result.question).toBeUndefined()
    const updated=withReply(chat.id,chat,'价格改为29.50',result)
    expect(updated.turns[0].question).toEqual(question)
    if(updated.draft.kind!=='dish')throw new Error()
    const dish=chatDish(updated,updated.draft.fields)
    expect(dish).toMatchObject({id:chat.id,price:'29.50',status:'draft',details:{ingredients:{status:'suggested',value:'虾、竹笋'}}})
    expect(dish.details.allergens).toBeUndefined()
    expect(reviewDish(dish,[]).verified).toEqual([])
    const data={...seed(),conversations:[updated]}
    expect(pendingCount(data)).toBe(4)
    expect(pendingCount(withoutChat(data,updated.id))).toBe(3)
    expect(data.dishes).toHaveLength(5)
  })
  it('asks for one real missing field and preserves the previous draft on ambiguity',()=>{
    expect(first.question).toEqual(question)
    expect(withReply(chat.id,chat,'暂时不知道',first).turns.at(-1)?.question).toBeUndefined()
    for (const price of ['12-19','时价',-10,'15.000',null,{},undefined])
      expect(parseAssistant({draft:{kind:'dish',fields:{nameZh:'汤',price}},question})?.question?.field).toBe('price')
    expect(parseAssistant({draft:{kind:'dish',fields:{}}})?.question?.field).toBe('name')
    expect(parseAssistant({draft:{kind:'menu',items:[]}})?.question?.field).toBe('items')
    const uncertain=parseAssistant({draft:{kind:'clarify'},question:{field:'task',zh:'已入库',en:'saved'}})!
    expect(uncertain.question?.field).toBe('task')
    expect(uncertain.question?.zh).not.toContain('已入库')
    expect(withReply('local',chat,'嗯？',uncertain).draft).toBe(chat.draft)
    for (const malformed of [null,{}, {draft:{kind:'publish'}},{draft:{kind:'dish'}},{draft:{kind:'menu',items:[{price:10}]}}])
      expect(parseAssistant(malformed)).toBeNull()
  })
  it('keeps rows with unknown prices and duplicates pending and keeps previous batches separate',()=>{
    const data=seed()
    data.batch.input={text:'虾饺 33'}
    data.batch.rows=[{dish:typedDishes('虾饺 33')[0],selected:true}]
    const result=parseAssistant({draft:{kind:'menu',items:[{nameZh:'虾饺',price:12},{nameZh:'蛋挞',price:'9.5'},
      {nameZh:'鱼',price:'时价',selected:true},{nameZh:'红豆双皮奶',price:26}]}})!
    expect(result.question?.field).toBe('price')
    if(result.draft.kind!=='menu')throw new Error()
    const batch=chatBatch(data,result.draft.items)
    expect(batch.rows.map(r=>r.selected)).toEqual([false,true,false,false,false])
    expect(reviewBatch(batch,data.dishes).saved.map(d=>d.nameZh)).toEqual(['蛋挞'])
    expect(batch.rows[2].priceNote).toBe('时价')
    expect(data.batch.rows[0].selected).toBe(true)
    data.batch={input:{demo:true},rows:sampleDishes().map(dish=>({dish,selected:true}))}
    expect(chatBatch(data,result.draft.items).rows.every(r=>!r.dish.demo)).toBe(true)
  })
  it('stages store changes for review without carrying over seed data or overriding confirmed values',()=>{
    const data=seed()
    const result=parseAssistant({draft:{kind:'store',fields:{nameZh:'小馆',hours:'9-17',confirmed:true,verified:true}}})!
    if(result.draft.kind!=='store')throw new Error()
    const store=chatStore(data,result.draft.fields)
    expect(store).toMatchObject({step:reviewStep,confirmed:false,nameZh:'小馆',nameEn:'',spend:''})
    data.store=confirmStore(store)
    const next=chatStore(data,{hours:'8-16',phone:'02012345678'})
    expect(next.hours).toBe('9-17')
    expect(next.guide?.conflicts.hours).toBe('8-16')
    expect(next.phone).toBe('02012345678')
    expect(data.store.phone).toBe('')
  })
})
