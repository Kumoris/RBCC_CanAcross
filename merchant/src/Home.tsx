import { aiEnabled } from './ai/enabled'
import {media} from './media'
import { useEffect, useRef, useState } from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {ArrowUpRight, ArrowRight, Sparkles, Store as StoreIcon, ChevronRight, ChevronLeft, Image, ClipboardCheck, Clock3, Utensils, Scan, BookOpen, X, CheckCheck, FilePenLine} from 'lucide-react'
import {chooseTask, hasBatch, nameOf, pendingCount, pendingInfo,type Data} from './data'
import {uid,type Dish,type Kind,type Mode,type T} from './model'
import {useAnalysis} from './ai/Analysis'
import {assistantPath,parseAssistant,type AssistantReply} from './ai/assistant'
import {chatTitle,withReply,withoutChat} from './ai/chatDraft'
import {Composer} from './Composer'
import {HomeChat} from './ai/HomeChat'

export type View={data:Data;t:T;start:(kind:Kind,mode?:Mode,text?:string)=>void}
export function Thumb({dish}:{dish:Dish}) {
  const src=dish.input.photo||dish.image
  return src?<img src={media(src)} alt=""/>:<div className="no-image"><Image size={26}/></div>
}
function Greeting({data,t}:{data:Data;t:T}) {
  const [hour,setHour]=useState(()=>new Date().getHours())
  useEffect(()=>{
    const timer=window.setInterval(()=>setHour(new Date().getHours()),60_000)
    return ()=>window.clearInterval(timer)
  },[])
  const greeting=hour<5||hour>=18?t('晚上好，','Good evening, '):
    hour<12?t('早上好，','Good morning, '):t('下午好，','Good afternoon, ')
  return <h1>{greeting}{nameOf(data.store,t)}</h1>
}

function Quick({t,open,chooser=false}:{t:T;chooser?:boolean;open:(kind:Kind)=>void}){
  const items=[
    [Scan,'dish',t('添加菜品','Add dish'),t('拍照分析食材与配料','Review ingredients')],
    [BookOpen,'menu',t('导入菜单','Import menu'),t('批量整理菜名与价格','Check names and prices')],
    [StoreIcon,'store',t('完善门店','Set up store'),aiEnabled ? t('与 AI 对话，边聊边填','Fill in details with AI') : t('逐步补充门店信息','Guided store details')]
  ] as const
  return <div className="quick">{items.map(([Icon,key,name,hint])=><button key={key} data-task={key} className={'qcard panel q-'+key} onClick={()=>open(key)}>
    <span className="q-icon"><Icon size={24} strokeWidth={1.8}/>{key==='dish'&&<Utensils size={12} strokeWidth={2.3}/>}</span>
    <span><strong>{name}</strong>{chooser&&<small>{hint}</small>}</span><ArrowUpRight size={18} className="quick-arrow"/>
  </button>)}</div>
}

export function Dashboard({data,t,start,setData,notice,chatId}:View & {
  setData:(next:Data)=>void; notice:(message:string)=>void; chatId:string|null
}){
  const navigate=useNavigate()
  const chat=aiEnabled ? data.conversations?.find(c=>c.id===chatId) : undefined
  const [raw,setRaw]=useState('')
  const [request,setRequest]=useState<Mode>('text')
  const dialog=useRef<HTMLDialogElement>(null)
  const [slide,setSlide]=useState(0)
  const count=data.dishes.length
  const tasks=pendingCount(data)
  function reply(result:AssistantReply,text:string){
    const id=chat?.id??uid()
    const session=withReply(id,chat,text,result)
    const rest=withoutChat(data,id)
    setData({...rest,conversations:[session,...(rest.conversations??[])]})
    setRaw('')
    if(!chat)navigate('/?chat='+id)
  }
  const ai=useAnalysis(t,assistantPath,parseAssistant,(result,source)=>reply(result,source.text!))
  function ask(mode:Mode){
    setRequest(mode)
    dialog.current?.showModal()
  }
  function closeChat(){
    ai.cancel()
    if(chatId)navigate('/',{replace:true})
  }
  const manualText=raw.trim()||(chat?.draft.kind==='clarify'?chat.turns.at(-1)?.text:'')||''
  const cards=Array.from({length:Math.min(count,2)}, (_,i)=>data.dishes[(slide+i)%count])
  return <>
    {chat ? <HomeChat {...{data,t,setData,notice,chat,raw,setRaw,ai,closeChat}}
      send={()=>ai.run({text:raw,history:chat.turns})}
      choose={()=>{ai.cancel();ask('text')}}/> : <>
    <section className="hero">
      <div className="hero-photo"></div>
      <div className="hero-in">
        <Greeting data={data} t={t}/>
        <Composer {...{t,raw,setRaw,reply}} manual={(mode,kind)=>kind?start(kind,mode,raw.trim()):ask(mode)}/>
      </div>
    </section>
    <Quick t={t} open={kind=>start(kind)}/>
    <div className="home-grid">
      <section className="panel dashcard">
        <div className="section-head"><h2><ClipboardCheck/>{t('待确认','Needs review')}<span className="count">{tasks}</span></h2>
          <Link to="/review">{t('查看全部','View all')}<ChevronRight size={16}/></Link></div>
        <Queue data={data} t={t} preview/>
      </section>
      <section className="panel dashcard">
        <div className="section-head"><h2><Clock3/>{t('最近编辑','Recently edited')}</h2>
          {count>2&&<div className="controls">
            <button onClick={()=>setSlide(s=>(s-1+count)%count)} aria-label={t('上一道','Previous dish')}><ChevronLeft/></button>
            <button onClick={()=>setSlide(s=>(s+1)%count)} aria-label={t('下一道','Next dish')}><ChevronRight/></button>
          </div>}
        </div>
        <div className="recents">{cards.map(dish=><Link to={'/dish/'+dish.id} key={dish.id}>
            <Thumb dish={dish}/><div><strong>{nameOf(dish,t)}</strong><span>{dish.price?'¥'+dish.price:'—'}</span></div>
          </Link>)}</div>
        {count===0&&<button className="secondary" onClick={()=>start('dish')}>{t('添加菜品','Add dish')}</button>}
        <Link className="all-dishes" to="/menu">{t('管理菜单','Manage menu')}<ArrowRight size={16}/></Link>
      </section>
    </div>
    </>}
    <dialog ref={dialog} className="chooser" aria-labelledby="task-title" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div><button className="x-btn" aria-label={t('关闭','Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <h2 id="task-title">{request==='audio'?t('语音录入','Voice input'):request==='photo'?t('拍照录入','Photo input'):t('选择录入任务','Choose a task')}</h2>
        <p className="muted">{manualText?t('文字会带入选中的任务，您可以继续补充和核对。','Your note will be added to the task for you to review.'):t('选好任务后，可以使用自己的素材或试用模拟样例。','Choose a task, then use your own materials or try a preset demo.')}</p>
        <div className={manualText?'recommend-'+chooseTask(manualText):''}><Quick chooser t={t} open={kind=>{dialog.current?.close();start(kind,request,manualText)}}/></div>
      </div>
    </dialog>
  </>
}
function Queue({data,t,preview=false}:{data:Data;t:T;preview?:boolean}){
  const limit=preview?3:undefined
  const special=[]
  for(const chat of data.conversations??[])special.push(<Link className="queue-row" key={chat.id} to={'/?chat='+chat.id}>
    <span className="q-icon"><Sparkles/></span><div><strong>{chatTitle(chat.draft,t)}</strong>{!preview&&<small>{t('继续核对对话草稿','Review chat draft')}</small>}</div>
    <span className="badge suggested">{t('对话草稿','Chat draft')}</span><ChevronRight size={18}/></Link>)
  if(hasBatch(data.batch))special.push(<Link className="queue-row" key="batch" to="/import">
    <span className="q-icon"><BookOpen/></span><div><strong>{t('菜单导入草稿','Menu import draft')}</strong>{!preview&&<small>{t('继续核对菜品与价格','Review dishes and prices')}</small>}</div>
    <span className="badge unknown">{t('待核实','To verify')}</span><ChevronRight size={18}/></Link>)
  if(data.storeDraft)special.push(<Link className="queue-row" key="store" to="/setup">
    <span className="q-icon"><StoreIcon/></span><div><strong>{t('门店资料','Store details')}</strong>{!preview&&<small>{t('继续上次的填写','Resume setup')}</small>}</div>
    <span className="badge unknown">{t('待核实','To verify')}</span><ChevronRight size={18}/></Link>)
  if(!data.drafts.length&&!special.length)return <div className="empty"><CheckCheck/>{t('所有草稿都已处理','All drafts reviewed')}</div>
  return <div className="queue">{special.slice(0,limit)}
    {data.drafts.slice(0,limit?Math.max(0,limit-special.length):undefined).map(dish=>{
      const [state,badge,title]=pendingInfo(dish,t)
      return <Link key={dish.id} to={'/dish/'+dish.id} className="queue-row">
        {preview?<span className="q-icon"><Utensils/></span>:<Thumb dish={dish}/>}
        <div><strong>{nameOf(dish,t)}</strong>
          {(!preview||state==='conflict'||dish.details.allergens||dish.details.crossContact)&&<small>{title}</small>}
        </div>
        <span className={'badge '+state}>{state==='suggested'&&<Sparkles size={12}/>}{badge}</span><ChevronRight size={18}/>
      </Link>
    })}
    </div>
}
export function Review({t,data}:{t:T;data:Data}){
  return <section className="panel review-list"><div className="section-head"><h2><ClipboardCheck/>{t('待确认','Needs review')}</h2><Link to="/menu?filter=draft"><FilePenLine size={16}/>{t('管理草稿','Manage drafts')}</Link></div><Queue t={t} data={data}/></section>
}
