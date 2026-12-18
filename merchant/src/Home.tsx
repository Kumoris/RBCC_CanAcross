import { aiEnabled } from './ai/enabled'
import {media} from './media'
import { useRef, useState } from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {SquarePlus, Upload, Mic, MessageSquareText, ArrowUpRight, ArrowRight, Sparkles, Store as StoreIcon, ChevronRight, ChevronLeft, Image, ClipboardCheck, Clock3, Utensils, Scan, BookOpenText, X, CheckCheck, FilePenLine} from 'lucide-react'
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
export function Quick({t,open,compact=false,mode}:{t:T;compact?:boolean;mode?:Mode;open:(kind:Kind)=>void}){
  if(compact) return <div className="quick">
    <button className="q-dish" data-task="dish" onClick={()=>open('dish')}><SquarePlus/>{t('添加菜品','Add dish')}</button>
    <button className="q-menu" data-task="menu" onClick={()=>open('menu')}><Upload/>{t('批量导入','Bulk import')}</button>
    <button className="q-store" data-task="store" onClick={()=>open('store')}><StoreIcon/>{t('编辑门店资料','Edit store details')}</button>
  </div>
  const hints=mode==='audio' ? {
    dish:t('录下菜名、价格和配料','Record the name, price and ingredients'),
    menu:t('录下多道菜的名称和价格','Record dish names and prices'),
    store:t('录下门店介绍和营业时间','Record store details and hours'),
  } : mode==='photo' ? {
    dish:t('拍摄菜品，核对食材与配料','Photograph a dish to review ingredients'),
    menu:t('拍摄菜单，核对菜名和价格','Photograph a menu to check names and prices'),
    store:t('拍摄门头或营业时间告示','Photograph a storefront or hours sign'),
  } : {
    dish:t('拍照分析食材与配料','Review ingredients'),
    menu:t('批量整理菜名与价格','Check names and prices'),
    store:aiEnabled ? t('与 AI 对话，边聊边填','Fill in details with AI') : t('逐步补充门店信息','Guided store details'),
  }
  const items=[
    [Scan,'dish',t('添加菜品','Add dish'),hints.dish],
    [BookOpenText,'menu',t('导入菜单','Import menu'),hints.menu],
    [StoreIcon,'store',t('完善门店','Set up store'),hints.store]
  ] as const
  return <div className="quick">{items.map(([Icon,key,name,hint])=><button key={key} data-task={key} className={'qcard panel q-'+key} onClick={()=>open(key)}>
    <span className="q-icon"><Icon size={29} strokeWidth={1.8}/>{key==='dish'&&<Utensils size={15} strokeWidth={2.3}/>}</span>
    <span><strong>{name}</strong><small>{hint}</small></span><ArrowUpRight size={20} className="quick-arrow"/>
  </button>)}</div>
}

export function Dashboard({data,t,start,setData,notice,chatId,desktop}:View & {
  desktop:boolean;
  setData:(next:Data)=>void; notice:(message:string)=>void; chatId:string|null
}){
  const navigate=useNavigate()
  const chat=aiEnabled ? data.conversations?.find(c=>c.id===chatId) : undefined
  const [raw,setRaw]=useState('')
  const [{mode,kind,shortcut},setRequest]=useState<{mode:Mode;kind?:Kind;shortcut?:()=>void}>({mode:'text'})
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
  function ask(mode:Mode,kind?:Kind,shortcut?:()=>void){
    if(mode==='text'&&kind) return start(kind,mode,raw.trim())
    setRequest({mode,kind,shortcut})
    dialog.current?.showModal()
  }
  function closeChat(){
    ai.cancel()
    if(chatId)navigate('/',{replace:true})
  }
  const manualText=raw.trim()||(chat?.draft.kind==='clarify'?chat.turns.at(-1)?.text:'')||''
  const recommended=kind||(manualText&&chooseTask(manualText))
  // Saved dishes are already ordered newest first. Only the small-screen carousel rotates.
  const cards = desktop ? data.dishes.slice(0,4)
    : Array.from({length:Math.min(count,2)}, (_,i)=>data.dishes[(slide+i)%count])
  const sectionClass = desktop ? 'dashcard' : 'panel dashcard'
  return <>
    {chat ? <HomeChat {...{data,t,setData,notice,chat,raw,setRaw,ai,closeChat}}
      send={()=>ai.run({text:raw,history:chat.turns})}
      choose={()=>{ai.cancel();ask('text')}}/> : <>
    <section className="hero">
      <div className="hero-photo"></div>
      <div className="hero-in">
        <div className="pending-summary">
          <h1>{nameOf(data.store,t)}</h1>
          <Link to="/review">{t(`${tasks} 项待确认`,`${tasks} to review`)}<ChevronRight size={16}/></Link>
        </div>
        <Composer {...{t,raw,setRaw,reply}} manual={ask}/>
      </div>
    </section>
    <Quick compact={desktop} t={t} open={kind=>start(kind)}/>
    <div className="home-grid">
      <section className={sectionClass}>
        <div className="section-head"><h2>{!desktop&&<ClipboardCheck/>}{t('待确认','Needs review')}<span className="count">{tasks}</span></h2>
          <Link to="/review">{t('查看全部','View all')}<ChevronRight size={16}/></Link></div>
        <Queue {...{data,t}} limit={desktop?4:3} compact={desktop}/>
      </section>
      <section className={sectionClass}>
        <div className="section-head"><h2>{!desktop&&<Clock3/>}{t('最近编辑','Recently edited')}</h2>
          {desktop ? <Link to="/menu">{t('管理菜单','Manage menu')}<ChevronRight size={16}/></Link> :
          <div className="controls">{count>2&&<>
            <button onClick={()=>setSlide(s=>(s-1+count)%count)} aria-label={t('上一道','Previous dish')}><ChevronLeft/></button>
            <button onClick={()=>setSlide(s=>(s+1)%count)} aria-label={t('下一道','Next dish')}><ChevronRight/></button>
          </>}</div>}
        </div>
        <div className="recents">{cards.map(dish=><Link to={'/dish/'+dish.id} key={dish.id}>
            <Thumb dish={dish}/><div><strong>{nameOf(dish,t)}</strong><span>{dish.price?'¥'+dish.price:'—'}</span></div>
          </Link>)}</div>
        {count===0?<button className="secondary" onClick={()=>start('dish')}>{t('添加菜品','Add dish')}</button>:
        !desktop&&<Link className="all-dishes" to="/menu">{t('管理菜单','Manage menu')}<ArrowRight size={16}/></Link>}
      </section>
    </div>
    </>}
    <dialog ref={dialog} className="chooser" aria-labelledby="task-title" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div><button className="x-btn" aria-label={t('关闭','Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <h2 id="task-title">{mode==='audio'?t('语音录入','Voice input'):mode==='photo'?t('拍照录入','Photo input'):t('选择录入任务','Choose a task')}</h2>
        {shortcut&&<button className="chooser-shortcut" onClick={()=>{dialog.current?.close();shortcut()}}>
          {mode==='audio'?<><Mic size={18}/>{t('语音转文字','Dictate text')}</>:<><Upload size={18}/>{t('从本地选图','Choose an image')}</>}
        </button>}
        <p className="muted">
          {mode==='audio'?t('选择任务后，可以录音、回放或试用样例。','Choose a task to record, play back audio or try a sample.'):
           mode==='photo'?t('选择任务后，可以打开相机拍照或试用样例。','Choose a task to open the camera or try a sample.'):
           !manualText&&t('选好任务后，可以使用自己的素材或试用模拟样例。','Choose a task, then use your own materials or try a preset demo.')}
          {manualText&&t('已输入的文字会带入选中的任务。',' Your note will carry over to the selected task.')}
        </p>
        <div className={recommended?'recommend-'+recommended:''}><Quick t={t} mode={mode} open={selected=>{dialog.current?.close();start(selected,mode,manualText)}}/></div>
      </div>
    </dialog>
  </>
}
export function Queue({data,t,limit,compact=false}:{data:Data;t:T;limit?:number;compact?:boolean}){
  const special=[]
  for(const chat of data.conversations??[])special.push(<Link className="queue-row" key={chat.id} to={'/?chat='+chat.id}>
    <span className="q-icon"><MessageSquareText/></span><div><strong>{chatTitle(chat.draft,t)}</strong><small>{t('继续核对对话草稿','Review chat draft')}</small></div>
    {!compact&&<span className="badge suggested">{t('对话草稿','Chat draft')}</span>}<ChevronRight size={18}/></Link>)
  if(hasBatch(data.batch))special.push(<Link className="queue-row" key="batch" to="/import">
    <span className="q-icon"><BookOpenText/></span><div><strong>{t('菜单导入草稿','Menu import draft')}</strong><small>{t('继续核对菜品与价格','Review dishes and prices')}</small></div>
    {!compact&&<span className="badge unknown">{t('待核实','To verify')}</span>}<ChevronRight size={18}/></Link>)
  if(data.storeDraft)special.push(<Link className="queue-row" key="store" to="/setup">
    <span className="q-icon"><StoreIcon/></span><div><strong>{t('门店资料','Store details')}</strong><small>{t('继续上次的填写','Resume setup')}</small></div>
    {!compact&&<span className="badge unknown">{t('待核实','To verify')}</span>}<ChevronRight size={18}/></Link>)
  if(!data.drafts.length&&!special.length)return <div className="empty"><CheckCheck/>{t('所有草稿都已处理','All drafts reviewed')}</div>
  return <div className="queue">{special.slice(0,limit)}
    {data.drafts.slice(0,limit?Math.max(0,limit-special.length):undefined).map(dish=>{
      const [state,badge,title]=pendingInfo(dish,t)
      return <Link key={dish.id} to={'/dish/'+dish.id} className="queue-row">
        <Thumb dish={dish}/><div><strong>{nameOf(dish,t)}</strong><small>{title}</small></div>
        {!compact&&<span className={'badge '+state}>{state==='suggested'&&<Sparkles size={12}/>}{badge}</span>}<ChevronRight size={18}/>
      </Link>
    })}
    </div>
}
export function Review({t,data}:{t:T;data:Data}){
  return <section className="panel review-list"><div className="section-head"><h2><ClipboardCheck/>{t('待确认','Needs review')}</h2><Link to="/menu?filter=draft"><FilePenLine size={16}/>{t('管理草稿','Manage drafts')}</Link></div><Queue t={t} data={data}/></section>
}
