import { categories, facts, type Category, type Dish, type Fact, type StoreDetails } from '../model'
import { sections } from '../storeFlow'
import { money, parseMenu, parseStore, record, text, type MenuAnalysis } from './importAnalysis'

export const assistantPath = '/api/assistant'
export const maxHistory = 16
export const maxConversation = 12000
export type DishFields = Pick<Dish,'nameZh'|'nameEn'|'price'|'category'> & Partial<Record<Fact,string>>
export type Proposal =
  | {kind:'dish'; fields:DishFields}
  | {kind:'menu'; items:MenuAnalysis['items']}
  | {kind:'store'; fields:Partial<StoreDetails>}
  | {kind:'clarify'}
export type Question = {field:string; zh:string; en:string}
export type AssistantReply = {draft:Proposal; question?:Question}
export type Turn = {text:string; question?:Question}
export type Conversation = {id:string; draft:Proposal; turns:Turn[]}

// The only context the model sees is text from this conversation. Never pass
// the database, existing store, source files or previously saved dishes.
function readQuestion(value:unknown):Question | undefined {
  if (!record(value)) return
  const field = text(value.field,32)
  const zh = text(value.zh,150)
  const en = text(value.en,250)
  if (field && zh && en && ![zh,en].some(q=>
    /[?？].*[?？]|deep\s*seek|https?:\/\/|已入库|已保存|已认证|已核实|已删除|已发布|\b(?:saved|verified|published|deleted)\b/i.test(q)
  )) return {field,zh,en}
}

export function parseHistory(raw:unknown, incoming:string):Turn[] | null {
  if (!Array.isArray(raw) || raw.length > maxHistory) return null
  const history:Turn[] = []
  let length = incoming.length
  for (const turn of raw) {
    if (!record(turn) || typeof turn.text !== 'string' || !turn.text.trim() || turn.text.length > 4000) return null
    length += turn.text.length
    if (length > maxConversation) return null
    const question = readQuestion(turn.question)
    if (turn.question !== undefined && !question) return null
    history.push({text:turn.text.trim(),question})
  }
  return history
}

function parseDraft(d:unknown):Proposal | null {
  if (!record(d)) return null
  const {kind,fields} = d
  if (kind==='clarify') return {kind}
  if (kind==='menu') {
    if (Array.isArray(d.items) && !d.items.length) return {kind,items:[]}
    const list = parseMenu(d)
    return list ? {kind,items:list.items} : null
  }
  if (!record(fields)) return null
  if (kind==='store') return {kind,fields:parseStore({fields})?.fields ?? {}}
  if (kind!=='dish') return null
  const dish:DishFields = {
    nameZh:text(fields.nameZh),nameEn:text(fields.nameEn),
    price:fields.uncertain !== undefined && fields.uncertain !== false ? '' : money(fields.price),
    category:categories.includes(fields.category as Category) ? fields.category as Category : 'other',
  }
  for (const key of facts) {
    const detail = text(fields[key],400)
    if (detail) dish[key] = detail
  }
  return {kind, fields:dish}
}

// Use model phrasing only for an actual gap. If a question is missing or
// unusable, the UI still needs to ask for required inputs before committing.
function nextQuestion(d:Proposal,q?:Question):Question | undefined {
  const ask = (field:string,zh:string,en:string) => q?.field === field ? q : {field,zh,en}
  if (d.kind==='clarify') return ask('task','您想添加一道菜、导入多道菜，还是补充门店信息？','Would you like to add a dish, import a menu or update your store?')
  if (d.kind==='menu') {
    if (!d.items.length) return ask('items','要导入哪些菜品？','Which dishes would you like to import?')
    const missing = d.items.find(item=>!item.price)
    if (missing) return ask('price',(missing.nameZh||missing.nameEn)+'每份卖多少元？','How much is '+(missing.nameEn||missing.nameZh)+' per serving?')
    return
  }
  const f = d.fields
  if (!f.nameZh && !f.nameEn) {
    if (d.kind==='dish') return ask('name','这道菜叫什么名字？','What is the dish called?')
    if (q && ['name','nameZh','nameEn'].includes(q.field)) return q
    return ask('nameZh','您的门店叫什么名字？','What is your store called?')
  }
  if (d.kind==='store') {
    if (q && sections.flat().some(k=>k===q.field && !d.fields[k] && k!=='certification' &&
      k!=='nameZh' && k!=='nameEn' && (k!=='evidence' || d.fields.certification))) return q
    return
  }
  const dish = d.fields
  const zh = dish.nameZh || dish.nameEn
  const en = dish.nameEn || dish.nameZh
  if (!dish.price) return ask('price',zh+'每份卖多少元？','What is the price per serving of '+en+'?')
  if (q && facts.some(k=>k===q.field && !dish[k])) return q
  if (!dish.ingredients) return ask('ingredients',zh+'用了哪些主要食材？','What are the main ingredients in '+en+'?')
}

// There is intentionally no "save", identifier, verification or command field.
export function parseAssistant(raw:unknown):AssistantReply | null {
  if (!record(raw)) return null
  const draft = parseDraft(raw.draft)
  if (!draft) return null
  return {draft,question:nextQuestion(draft,readQuestion(raw.question))}
}
