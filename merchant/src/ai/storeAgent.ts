import { norm, type Store, type StoreQuestion, type StoreSession, type StoreTurn, type StoreAnalysis, type T } from '../model'
import { hasName, mergeStore, missingFields, reviewStep, sections, validSpend, type StoreField } from '../storeFlow'
import { parseStore, record, text } from './importAnalysis'

export const agentPath = '/api/store-agent'
export const storeKeys = sections.flat()
const isField = (v:unknown):v is StoreField => storeKeys.includes(v as StoreField)
const fieldList = (v:unknown):v is StoreField[] =>
  Array.isArray(v) && v.length <= storeKeys.length && v.every(isField) && new Set(v).size === v.length

// The last question and the shape of the draft disambiguate short answers.
// Keep contacts, photos, voice clips, certificates and old messages on the device.
export type AgentContext = {
  name:string
  filled:StoreField[]
  skipped:StoreField[]
  target:StoreField|null
  question?:string
}
export type AgentReply = {
  fields:StoreAnalysis['fields']
  corrections:StoreField[]
  intent:'continue'|'skip'|'review'
  question:StoreQuestion|null
}

export function parseContext(value:unknown):AgentContext|null {
  if (!record(value) || typeof value.name!=='string' || value.name.length>160 ||
      !fieldList(value.filled) || !fieldList(value.skipped) ||
      !(value.target===null || isField(value.target))) return null
  const question=text(value.question,240)
  if (value.question!==undefined && (!value.target || !question)) return null
  return {name:value.name.trim(),filled:value.filled,skipped:value.skipped,target:value.target,...(question && {question})}
}

function safeQuestion(q:StoreQuestion) {
  if (q.field==='kitchen' && !/共用|混用|分开|分区|接触|交叉|独立|共享|隔离/.test(q.questionZh)) return false
  return ![q.questionZh,q.questionEn].some(s=>
    /[?？].*[?？]|deep\s*seek|https?:\/\/|已入库|已保存|已认证|已核实|已发布|\b(?:saved|verified|published)\b/i.test(s))
}

export function parseAgentReply(raw:unknown):AgentReply|null {
  if (!record(raw)) return null
  const intent = raw.intent
  if (intent!=='continue' && intent!=='skip' && intent!=='review') return null
  const result = parseStore({fields:raw.fields,questions:[raw.question]},true)
  if (!result) return null
  const {fields,questions} = result
  const corrections = fieldList(raw.corrections) ? raw.corrections.filter(k=>!!fields[k]) : []
  const question = questions.find(safeQuestion) ?? null
  if (intent==='continue' && !question && !Object.keys(fields).length) return null
  return {fields,corrections,intent,question}
}

export function session(store:Store):StoreSession {
  return store.agent ?? {active:true,turns:[],skipped:[],draft:''}
}

const defaults:Record<StoreField,[string,string]> = {
  nameZh:['您的店叫什么名字？','What is your store called?'],
  nameEn:['英文店名是什么？','What is the English name of your store?'],
  address:['这家店的详细地址是什么？','What is the full street address of this branch?'],
  phone:['客人可以拨哪个电话联系门店？','Which number can guests call?'],
  cuisine:['店里主打哪些菜品？','What are your specialties?'],
  spend:['客人平均每位消费多少元？','How much does a guest usually spend in CNY?'],
  hours:['门店通常什么时间营业？','What are your usual opening hours?'],
  kitchen:['后厨有哪些共用的设备或备餐区？','Which equipment or preparation areas are shared in your kitchen?'],
  certification:['门店有哪些饮食认证？','What dietary certifications do you hold?'],
  evidence:['您能补充这项认证的凭据吗？','What supporting evidence is available for that certification?'],
}

export function agentPlan(store:Store) {
  const conflict = storeKeys.find(k=>store.guide?.conflicts[k])
  const skipped = session(store).skipped
  const remaining = sections.flatMap((_,i)=>missingFields(store,i)).filter(k=>!skipped.includes(k))
  const invalid = !validSpend(store.spend)
  // Proposed questions are advisory. Never ask twice about a filled or deferred field.
  const proposal = store.guide?.questions.find(q=>remaining.includes(q.field) && safeQuestion(q))
  const target = !hasName(store) ? 'nameZh' : invalid ? 'spend' : proposal?.field ?? remaining[0]
  const focus = conflict ?? target
  const step = focus ? sections.findIndex(keys=>keys.some(k=>k===focus)) : reviewStep
  let question:StoreQuestion|undefined
  if (!conflict && target) {
    const [questionZh,questionEn] = defaults[target]
    question = proposal?.field===target ? proposal : {field:target,questionZh,questionEn}
  }
  return {conflict,question,step,canSkip:!!question && hasName(store) && !invalid}
}

export function agentContext(store:Store,t:T):AgentContext {
  const {question}=agentPlan(store)
  return {
    name:text(store.nameZh || store.nameEn),
    filled:storeKeys.filter(key=>store[key].trim()),
    skipped:session(store).skipped,
    target:question?.field ?? null,
    question:question && t(question.questionZh,question.questionEn),
  }
}

const emptyReply:AgentReply = {fields:{},corrections:[],intent:'skip',question:null}
export function skipQuestion(store:Store) {
  return agentPlan(store).canSkip ? applyTurn(store,emptyReply,'skip') : store
}

export function applyMaterial(store:Store, result:StoreAnalysis, source:'photo'|'text') {
  return applyTurn(store,{fields:result.fields,question:null,corrections:[],intent:'continue'},source,result.questions)
}

// Each model turn executes one constrained patch, validates the result and
// chooses one next question. Only the merchant can leave the draft by saving.
export function applyTurn(store:Store, reply:AgentReply, source:StoreTurn['source']='message',
                          questions=reply.question ? [reply.question] : []):Store {
  const prev = session(store)
  const {question,canSkip,conflict} = agentPlan(store)
  if (store.input.demo || conflict) return store
  const fields = {...reply.fields}
  if (source==='message') {
    // Accept a credential or its evidence only if the merchant actually typed it.
    for (const k of ['certification','evidence'] as const) {
      if (fields[k] && !norm(prev.draft).includes(norm(fields[k]))) delete fields[k]
    }
  }
  const next = mergeStore(store,{fields,questions})
  const guide = next.guide!
  for (const key of reply.corrections) {
    const value = fields[key]
    if (source==='message' && value && !store.confirmed && store.guide?.fields[key]===store[key]) {
      next[key]=value
      guide.fields[key]=value
      delete guide.conflicts[key]
    }
  }
  const skipped = prev.skipped.filter(k=>!next[k].trim())
  if (reply.intent==='skip' && canSkip && question && !next[question.field].trim()) skipped.push(question.field)
  const turn:StoreTurn = {
    source, asked:source==='message'||source==='skip' ? question : undefined,
    text:source==='message' ? prev.draft.trim() : source==='text' ? store.input.text?.trim() : undefined,
    updated:storeKeys.filter(k=>next[k]!==store[k]),
    conflicts:storeKeys.filter(k=>guide.conflicts[k]),
  }
  next.agent = {active:true,turns:[...prev.turns,turn].slice(-24),skipped,draft:source==='message'?'':prev.draft}
  const plan = agentPlan(next)
  next.step = reply.intent==='review' && !plan.conflict ? reviewStep : plan.step
  return next
}
