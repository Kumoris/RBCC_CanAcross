import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUp, BadgeCheck, Check, CircleAlert, ClipboardList, LoaderCircle,
  Pencil, Sparkles, Store as StoreIcon, Trash2, Utensils, X } from 'lucide-react'
import { hasBatch, nameOf, updateDish, type Data } from '../data'
import { category, facts, type Fact, type StoreDetails, type T } from '../model'
import { reviewDish } from '../dishReview'
import { sections } from '../storeFlow'
import { analysisMessage, type useAnalysis } from './Analysis'
import type { Conversation, Proposal } from './assistant'
import { chatBatch, chatDish, chatStore, chatTitle, demoBatch, withoutChat } from './chatDraft'
import './homeChat.css'

type ChatProps = {
  data:Data; t:T; chat?:Conversation; raw:string; ai:ReturnType<typeof useAnalysis>
  setData:(next:Data)=>void; setRaw:(input:string)=>void; notice:(text:string)=>void
  send:()=>void; closeChat:()=>void; choose:()=>void
}

const dishLabels:Record<Fact,[string,string]>={
  ingredients:['主要食材','Ingredients'],method:['烹饪方式','Preparation'],broth:['汤底','Broth'],
  sauces:['酱料','Sauces'],allergens:['过敏原','Allergens'],cookingOil:['烹调用油','Cooking oil'],
  crossContact:['厨房交叉接触','Kitchen cross-contact'],
}
const storeLabels:Record<keyof StoreDetails,[string,string]>={
  nameZh:['中文店名','Chinese name'],nameEn:['英文店名','English name'],address:['地址','Address'],
  phone:['联系电话','Phone'],hours:['营业时间','Hours'],cuisine:['菜系与招牌菜','Cuisine'],
  spend:['人均消费','Per guest'],kitchen:['后厨操作','Kitchen practices'],certification:['饮食认证','Certification'],
  evidence:['认证凭据','Evidence'],
}

function summary(draft:Proposal,t:T) {
  if (draft.kind==='dish' && (draft.fields.nameZh||draft.fields.nameEn)) {
    const name = nameOf(draft.fields,t)
    const price = draft.fields.price
    return t('「'+name+'」已填入草稿'+(price?'，每份 ¥'+price:'')+'。',
      'I’ve drafted '+name+(price?' at ¥'+price+' per serving':'')+'.')
  }
  if (draft.kind==='menu' && draft.items.length)
    return t('菜单草稿里有 '+draft.items.length+' 道菜。','I’ve drafted '+draft.items.length+' menu items.')
  if (draft.kind==='store' && Object.keys(draft.fields).length)
    return t('已整理 '+Object.keys(draft.fields).length+' 项门店资料。','I’ve drafted '+Object.keys(draft.fields).length+' store details.')
  return ''
}

function DraftCard({chat,data,t,setData,notice,disabled}:Pick<ChatProps,'data'|'setData'|'notice'|'t'> & {chat:Conversation; disabled:boolean}) {
  const navigate = useNavigate()
  const {draft,id} = chat
  const base = withoutChat(data,id)
  const edited = {replace:true,state:{from:'/'}}
  const missing = t('待补充','Missing')
  const existing = [...data.dishes,...data.drafts]
  const dish = draft.kind==='dish' ? chatDish(chat,draft.fields) : undefined
  const check = dish ? reviewDish(dish,existing) : undefined
  const blocked = check && (check.duplicate || check.invalidName || check.invalidPrice || check.conflicts.length>0)
  const warning = check?.duplicate ? t('已有同名菜品。请修改菜名或打开原菜品核对。','This name is already in use. Rename the dish or review the original.') :
    check?.invalidName ? t('请先补充菜名。','Add a dish name to continue.') :
    check?.invalidPrice ? t('请先补充每份售价。','Add the price per serving to continue.') : ''
  function saveDish() {
    if (!dish || blocked || disabled) return
    setData(updateDish(base,dish,true))
    navigate('/menu?filter=saved',{replace:true})
    notice(t('菜品已入库','Dish saved'))
  }
  function review() {
    if (disabled) return
    if (dish) {
      setData(updateDish(base,dish))
      navigate('/dish/'+id,{replace:true,state:{from:'/',mode:'text'}})
    } else if (draft.kind==='menu') {
      if (hasBatch(data.batch) && !window.confirm(demoBatch(data.batch)
        ? t('本次核对会替换待导入的样例。已入库的菜品会保留，继续吗？','Replace the pending sample? Saved dishes will be kept.')
        : t('新菜将放在待导入列表前面，原有行会保留并取消勾选。继续吗？','Add these rows first and keep existing rows unchecked?'))) return
      setData({...base,batch:chatBatch(data,draft.items)})
      navigate('/import',edited)
    } else if (draft.kind==='store') {
      if (data.storeDraft?.input.demo && !window.confirm(t('继续会清除未确认的示例建议，保留手动修改。继续吗？',
        'Clear unconfirmed sample suggestions and keep manual edits?'))) return
      setData({...base,storeDraft:chatStore(data,draft.fields)})
      navigate('/setup',edited)
    }
  }
  const title = draft.kind==='menu' ? t('菜单草稿','Menu draft') : draft.kind==='store' ? t('门店草稿','Store draft') :
    draft.kind==='dish' ? t('菜品草稿','Dish draft') : t('待明确任务','Task needed')
  const Icon = dish ? Utensils : draft.kind==='store' ? StoreIcon : ClipboardList
  const ready = dish || (draft.kind==='store' && !!Object.keys(draft.fields).length) ||
    (draft.kind==='menu' && draft.items.length>0)
  return <section className="panel hc-draft" aria-label={title}>
    <div className="hc-heading"><h2><Icon size={21}/>{title}</h2>
      {ready&&<span className="badge suggested">{t('待核对','To review')}</span>}
    </div>
    {!ready && <div className="hc-empty"><ClipboardList size={36}/>
      <p>{t('说说你要添加的内容，草稿会显示在这里。','Describe what you’d like to add to see a draft here.')}</p>
    </div>}
    {dish && <>
      <div className="hc-dish">
        <div><span>{category(dish.category,t)}</span><h3>{dish.nameZh||dish.nameEn ? nameOf(dish,t):t('待补充菜名','Name needed')}</h3>
          {dish.nameZh&&dish.nameEn&&<p>{t(dish.nameEn,dish.nameZh)}</p>}</div>
        <b>{dish.price?'¥'+dish.price:'¥ —'}</b>
      </div>
      <dl className="hc-details">{facts.filter(k=>k==='ingredients'||dish.details[k]).map(k=><div key={k}>
        <dt>{t(...dishLabels[k])}</dt><dd>{dish.details[k]?.value || <span className="muted">{missing}</span>}</dd>
      </div>)}</dl>
      {warning&&<p className="hc-warning"><CircleAlert size={16}/>{warning}</p>}
      <p className="hc-hint">{t('入库后，食材与后厨信息仍需逐项核实。','Ingredients and kitchen details stay unverified after saving.')}</p>
    </>}
    {draft.kind==='menu' && ready && <>
      <ol className="hc-list">{draft.items.map((item,i)=><li key={i}>
        <span>{nameOf(item,t)}<small>{category(item.category,t)}</small></span>
        <b>{item.price?'¥'+item.price:<span className="hc-warning">{t('待补价','Price needed')}</span>}</b>
      </li>)}</ol>
      <p className="hc-hint">{t('下一步可以改价、检查重名，勾选后再确认导入。','Edit prices, check duplicates and select items before confirming import.')}</p>
    </>}
    {draft.kind==='store' && ready && <>
      <dl className="hc-details">{sections.flat().filter(k=>draft.fields[k]).map(k=><div key={k}>
        <dt>{t(...storeLabels[k])}</dt><dd>{k==='spend'?'¥':''}{draft.fields[k]}</dd>
      </div>)}</dl>
      <p className="hc-hint">{t('核对时将与已有资料对照。冲突由你决定，认证需另行核实。','Review against your existing details and choose how to resolve conflicts. Certifications remain unverified.')}</p>
    </>}
    {!!ready && <div className="hc-actions">
      {dish ? <>
        <button className="secondary" disabled={disabled} onClick={review}><Pencil size={16}/>{t('编辑详情','Edit details')}</button>
        <button className="primary" disabled={disabled||!!blocked} onClick={saveDish}><Check size={18}/>{t('确认入库','Save to menu')}</button>
      </>:<button className="primary" onClick={review} disabled={disabled}>
        {draft.kind==='menu'?t('核对菜单','Review menu'):t('核对门店资料','Review store details')}<ArrowRight size={17}/>
      </button>}
    </div>}
  </section>
}

export function HomeChat(props:ChatProps) {
  const {chat,t,data,setData,raw,setRaw,ai,send,closeChat,choose}=props
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{
    const node = feed.current
    if (!node) return
    const observer = new ResizeObserver(()=>{node.scrollTop=node.scrollHeight})
    observer.observe(node)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if (feed.current) feed.current.scrollTop=feed.current.scrollHeight
    if (!ai.loading && chat && !ai.error) input.current?.focus({preventScroll:true})
  },[chat,ai.loading,ai.error])
  function discard() {
    if (!chat || !confirm(t('删除本次对话和草稿？已入库的内容会保留。','Delete this conversation and draft? Saved items will be kept.'))) return
    setData(withoutChat(data,chat.id))
    closeChat()
  }
  const complete=t('请核对草稿，也可以继续告诉我哪里需要修改。','Review the draft or tell me what to change.')
  return <div className="hc">
    <div className="hc-nav">
      <button className="back" onClick={closeChat}><ArrowLeft size={16}/>{t('返回首页','Back to home')}</button>
      {chat&&<button className="back" onClick={discard}><Trash2 size={15}/>{t('删除对话','Delete chat')}</button>}
    </div>
    <div className="hc-grid">
      <section className="hc-thread panel">
        <div className="hc-header">
          <div className="hc-icon"><Sparkles size={23}/></div>
          <div><h1>{t('AI 商家助手','AI merchant assistant')}</h1>
            <p>{chat?chatTitle(chat.draft,t):t('智能录入','Smart entry')}</p></div>
        </div>
        <div ref={feed} role="log" aria-live="polite" className="hc-log">
          {chat?.turns.map(({text,question},i)=>{
            const latest=i===chat.turns.length-1
            const line=latest ? summary(chat.draft,t) : ''
            return <div className="hc-turn" key={i}>
              <p className="hc-merchant">{text}</p>
              <div className="hc-response"><Sparkles size={18}/><div>
                {line && <p>{line}</p>}
                <p className="hc-question">{question?t(question.zh,question.en):complete}</p>
              </div></div>
            </div>
          })}
          {ai.loading && <div className="hc-turn">
            <p className="hc-merchant">{raw.trim()}</p>
            <p className="hc-response" role="status"><LoaderCircle className="ai-spin" size={18}/>
              {chat?t('正在更新草稿…','Updating draft…'):t('正在识别任务、整理草稿…','Identifying the task and drafting…')}</p>
          </div>}
          {ai.error&&<p className="hc-warning" role="alert"><CircleAlert size={17}/>{analysisMessage(ai.error,t)}</p>}
        </div>
        <form className="hc-compose" onSubmit={e=>{e.preventDefault();if(raw.trim())send()}}>
          <div className="hc-entry">
            <textarea ref={input} rows={2} aria-label={t('回复 AI 商家助手','Reply to AI assistant')} readOnly={ai.loading}
              value={ai.loading?'':raw} onChange={e=>{if(ai.error)ai.cancel();setRaw(e.target.value)}}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){
                e.preventDefault()
                if(raw.trim())send()
              }}}
              placeholder={ai.loading?t('正在处理…','Working…'):t('回答问题或直接说想改的内容…','Answer or describe a correction…')}/>
            {ai.loading ? <button key="cancel" type="button" className="hc-stop" aria-label={t('取消请求','Cancel request')} onClick={ai.cancel}><X size={20}/></button> :
              <button className="hc-send" type="submit" disabled={!raw.trim()} aria-label={ai.error?t('重试','Retry'):t('发送回复','Send reply')}><ArrowUp size={23}/></button>}
          </div>
          <div className="hc-status"><span>{t('仅发送本次对话至云端 AI','Only this chat is sent to cloud AI')}</span>
            {(!chat||chat.draft.kind==='clarify') ? <button type="button" disabled={ai.loading} onClick={choose}>{t('手动选择任务','Choose manually')}</button> :
            raw.trim()&&!ai.loading ? <button type="button" onClick={()=>{setRaw('');ai.cancel()}}>{t('清空未发送内容','Clear unsent text')}</button> :
            <span><BadgeCheck size={14}/>{t('本机草稿','Local draft')}</span>}
          </div>
        </form>
      </section>
      {chat ? <DraftCard {...props} chat={chat} disabled={ai.loading||!!raw.trim()}/> :
        <section className="hc-draft panel hc-empty"><ClipboardList size={38}/>
          <h2>{t('录入草稿','Entry draft')}</h2><p>{t('先对话，再核对。只有你确认后才会入库。','Review your draft here. Only you can save it to your menu.')}</p>
        </section>}
    </div>
  </div>
}
