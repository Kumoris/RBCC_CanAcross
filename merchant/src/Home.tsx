import {media} from './media'
import { useRef, useState } from 'react'
import {Link} from 'react-router-dom'
import {ArrowUp, ArrowUpRight, ArrowRight, Camera, Mic, Sparkles, Store as StoreIcon, ChevronRight, ChevronLeft, Image, ClipboardCheck, Clock3, Utensils, Scan, BookOpenText, X, CheckCheck, FilePenLine} from 'lucide-react'
import {chooseTask, hasBatch, nameOf, pendingInfo,type Data} from './data'
import type {Dish, Kind, Mode,T} from './model'

export type View={data:Data;t:T;start:(kind:Kind,mode?:Mode,text?:string)=>void}
export function Thumb({dish}:{dish:Dish}) {
  const src=dish.input.photo||dish.image
  return src?<img src={media(src)} alt=""/>:<div className="no-image"><Image size={26}/></div>
}
export function Quick({t,open}:{t:T;open:(kind:Kind)=>void}){
  const items=[
    [Scan,'dish',t('添加菜品','Add dish'),t('拍照分析食材与配料','Review ingredients')],
    [BookOpenText,'menu',t('导入菜单','Import menu'),t('批量整理菜名与价格','Check names and prices')],
    [StoreIcon,'store',t('完善门店','Set up store'),t('逐步补充门店信息','Guided store details')]
  ] as const
  return <div className="quick">{items.map(([Icon,key,name,hint])=><button key={key} data-task={key} className={'qcard panel q-'+key} onClick={()=>open(key)}>
    <span className="q-icon"><Icon size={29} strokeWidth={1.8}/>{key==='dish'&&<Utensils size={15} strokeWidth={2.3}/>}</span>
    <span><strong>{name}</strong><small>{hint}</small></span><ArrowUpRight size={20} className="quick-arrow"/>
  </button>)}</div>
}

export function Dashboard({data,t,start}:View){
  const [raw,setRaw]=useState('')
  const [request,setRequest]=useState<Mode>('text')
  const dialog=useRef<HTMLDialogElement>(null)
  const [slide,setSlide]=useState(0)
  const count=data.dishes.length
  const tasks=data.drafts.length+Number(hasBatch(data.batch))+Number(!!data.storeDraft)
  const hour=new Date().getHours()
  const greeting=hour<6||hour>=18?t('晚上好','Good evening'):hour<12?t('早上好','Good morning'):t('下午好','Good afternoon')
  function ask(mode:Mode){
    setRequest(mode)
    dialog.current?.showModal()
  }
  const cards=count>1?[slide%count,(slide+1)%count]:count?[0]:[]
  return <>
    <section className="hero">
      <div className="hero-photo"></div>
      <div className="hero-in">
        <div className="helper-kicker"><Sparkles size={18} fill="currentColor"/>{t('AI 商家助手','AI merchant assistant')}<i/>{t('模拟演示','Demo')}</div>
        <h1>{greeting}{t('，',', ')}<em>{nameOf(data.store,t)}</em></h1>
        <p>{t('今天想更新什么？拍一张照片，或直接告诉我。','What’s new today? Take a photo or tell me below.')}</p>
        <form className="assist-bar" onSubmit={e=>{e.preventDefault();ask('text')}}>
          <input aria-label={t('输入商家任务','Enter a task')} value={raw} onChange={e=>setRaw(e.target.value)} placeholder={t('例如：我想添加一道新菜…','e.g. Add a new dish…')}/>
          <button type="button" aria-label={t('语音录入','Voice input')} onClick={()=>ask('audio')}><Mic/></button>
          <button type="button" aria-label={t('拍照录入','Photo input')} onClick={()=>ask('photo')}><Camera/></button>
          <button type="submit" aria-label={t('选择任务','Select task')} className="send"><ArrowUp/></button>
        </form>
      </div>
    </section>
    <Quick t={t} open={kind=>start(kind)}/>
    <div className="home-grid">
      <section className="panel dashcard">
        <div className="section-head"><h2><ClipboardCheck/>{t('待你确认','Needs review')}<span className="count">{tasks}</span></h2>
          <Link to="/review">{t('查看全部','View all')}<ChevronRight size={16}/></Link></div>
        <Queue {...{data,t}} limit={3}/>
      </section>
      <section className="panel dashcard">
        <div className="section-head"><h2><Clock3/>{t('最近编辑','Recently edited')}</h2>
          <div className="controls">{count>2&&<>
            <button onClick={()=>setSlide(s=>(s-1+count)%count)} aria-label={t('上一道','Previous dish')}><ChevronLeft/></button>
            <button onClick={()=>setSlide(s=>(s+1)%count)} aria-label={t('下一道','Next dish')}><ChevronRight/></button>
          </>}</div>
        </div>
        <div className="recents">{cards.map(i=>{
          const dish=data.dishes[i]
          return <Link to={'/dish/'+dish.id} key={dish.id}>
            <Thumb dish={dish}/><div><strong>{nameOf(dish,t)}</strong><span>¥{dish.price}</span></div>
          </Link>
        })}</div>
        {count===0?<button className="secondary" onClick={()=>start('dish')}>{t('添加菜品','Add dish')}</button>:
        <Link className="all-dishes" to="/menu">{t('管理菜单','Manage menu')}<ArrowRight size={16}/></Link>}
      </section>
    </div>
    <dialog ref={dialog} className="chooser" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div><button className="x-btn" aria-label={t('关闭','Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>
        <h2>{request==='audio'?t('语音录入','Voice input'):request==='photo'?t('拍照录入','Photo input'):t('选择录入任务','Choose a task')}</h2>
        <p className="muted">{raw.trim()?t('文字会带入选中的任务，实际资料请手动补录。','Your note will be added to this task. Fill in the details manually.'):t('选好任务后，可以使用自己的素材或试用模拟样例。','Choose a task, then use your own materials or try a preset demo.')}</p>
        <div className={raw.trim()?'recommend-'+chooseTask(raw):''}><Quick t={t} open={kind=>{dialog.current?.close();start(kind,request,raw.trim())}}/></div>
      </div>
    </dialog>
  </>
}
export function Queue({data,t,limit}:{data:Data;t:T;limit?:number}){
  const special=[]
  if(hasBatch(data.batch))special.push(<Link className="queue-row" key="batch" to="/import">
    <span className="q-icon"><BookOpenText/></span><div><strong>{t('菜单导入草稿','Menu import draft')}</strong><small>{t('继续核对菜品与价格','Review dishes and prices')}</small></div>
    <span className="badge unknown">{t('待核实','To verify')}</span><ChevronRight size={18}/></Link>)
  if(data.storeDraft)special.push(<Link className="queue-row" key="store" to="/setup">
    <span className="q-icon"><StoreIcon/></span><div><strong>{t('门店资料','Store details')}</strong><small>{t('继续上次的填写','Resume setup')}</small></div>
    <span className="badge unknown">{t('待核实','To verify')}</span><ChevronRight size={18}/></Link>)
  if(!data.drafts.length&&!special.length)return <div className="empty"><CheckCheck/>{t('所有草稿都已处理','All drafts reviewed')}</div>
  return <div className="queue">{special}
    {data.drafts.slice(0,limit?limit-special.length:undefined).map(dish=>{
      const [state,badge,title]=pendingInfo(dish,t)
      return <Link key={dish.id} to={'/dish/'+dish.id} className="queue-row">
        <Thumb dish={dish}/><div><strong>{nameOf(dish,t)}</strong><small>{title}</small></div>
        <span className={'badge '+state}>{state==='suggested'&&<Sparkles size={12}/>}{badge}</span><ChevronRight size={18}/>
      </Link>
    })}
    </div>
}
export function Review({t,data}:{t:T;data:Data}){
  return <section className="panel review-list"><div className="section-head"><h2><ClipboardCheck/>{t('待你确认','Needs review')}</h2><Link to="/menu?filter=draft"><FilePenLine size={16}/>{t('管理草稿','Manage drafts')}</Link></div><Queue t={t} data={data}/></section>
}
