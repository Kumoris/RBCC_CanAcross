import { blankDish, facts, type Batch, type Dish, type T } from '../model'
import { nameOf, type Data } from '../data'
import { appendDishes } from '../menuRows'
import { captureStore, mergeStore, reviewStep } from '../storeFlow'
import type { AssistantReply, Conversation, DishFields, Proposal } from './assistant'

export function chatTitle(draft:Proposal,t:T) {
  if (draft.kind==='dish') return (draft.fields.nameZh||draft.fields.nameEn) ? nameOf(draft.fields,t) : t('添加菜品','Add a dish')
  if (draft.kind==='menu') return t('导入菜单','Import menu')+' · '+draft.items.length
  if (draft.kind==='store') return t('完善门店','Update store')
  return t('继续对话','Continue chat')
}

export function withReply(id:string, chat:Conversation|undefined, input:string, reply:AssistantReply):Conversation {
  let {question} = reply
  // A request for clarification should never erase an existing proposal.
  const draft = reply.draft.kind==='clarify' && chat ? chat.draft : reply.draft
  // Never loop over a nonessential detail the merchant couldn't supply.
  if (question && draft.kind==='dish' && chat?.draft.kind==='dish' &&
      chat.turns.at(-1)?.question?.field===question.field && facts.some(key=>key===question?.field)) {
    question=undefined
  }
  return {id,draft,turns:[...(chat?.turns??[]),{text:input,question}]}
}

export function withoutChat(data:Data,id:string):Data {
  return {...data,conversations:data.conversations?.filter(c=>c.id!==id)}
}

export function chatDish(chat:Conversation,fields:DishFields):Dish {
  const {nameZh,nameEn,category,price} = fields
  const dish = {...blankDish(),id:chat.id,nameZh,nameEn,category,price,input:{text:chat.turns.map(turn=>turn.text).join('\n')}}
  for (const key of facts) {
    const value = fields[key]
    if (value) dish.details[key] = {value,status:'suggested'}
  }
  return dish
}

export function demoBatch(batch:Batch) {
  return batch.input.demo || batch.rows.some(row=>row.dish.demo)
}

// Existing real rows stay in the import queue, unchecked. An explicit sample
// replacement is confirmed in the UI before this conversion is used.
export function chatBatch(data:Data, items:Extract<Proposal,{kind:'menu'}>['items']):Batch {
  const previous = demoBatch(data.batch) ? {input:{},rows:[]} : data.batch
  const dishes = items.map(({nameZh,nameEn,price,category})=>({...blankDish(),nameZh,nameEn,price,category}))
  const rows = appendDishes([],dishes,[...data.dishes,...data.drafts,...previous.rows.map(row=>row.dish)])
    .map((row,i)=>({...row,priceNote:items[i].priceNote,fromAssistant:true}))
  return {...previous, rows:[...rows,...previous.rows.map(row=>({...row,selected:false}))]}
}

export function chatStore(data:Data,fields:Extract<Proposal,{kind:'store'}>['fields']) {
  const store = data.storeDraft || data.store
  const base = captureStore(store,store.input.demo ? {} : store.input)
  const merged = mergeStore(base,{fields,questions:[]})
  return {...merged,step:reviewStep}
}
