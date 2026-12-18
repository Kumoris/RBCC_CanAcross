import { WorkspaceHeader } from './WorkspaceHeader'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useNavigate, useLocation, matchPath } from 'react-router-dom'
import { CheckCircle2, AlertTriangle } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import { uid, blankDish, type Kind, type Mode, type T, type Input } from './model'
import { seed, persist, loadData, updateDish, type Data } from './data'
import { Dashboard, Review } from './Home'
import { Menu, MyStore, StoreSettings } from './Management'
import { DishEditor } from './DishEditor'
import { MenuImport } from './MenuImport'
import { StoreGuide } from './StoreGuide'
import { canLoadExample, captureStore } from './storeFlow'
import './workspace.css'

const desktopLayout = window.matchMedia('(min-width: 1024px)')
function subscribeLayout(notify: () => void) {
  desktopLayout.addEventListener('change', notify)
  return () => desktopLayout.removeEventListener('change', notify)
}

function App({initial,failed}:{initial:Data;failed:boolean}) {
  const [data,showData]=useState(initial)
  const [saving,setSaving]=useState(false)
  const sequence=useRef(0)
  function setData(next:Data){
    showData(next)
    if(failed)return
    const version=++sequence.current
    setSaving(true)
    persist(next).then(()=>finish(false),()=>finish(true))
    function finish(failed:boolean){
      if(version!==sequence.current)return
      setError(failed)
      setSaving(false)
    }
  }
  const [error,setError]=useState(failed)
  const [message,setMessage]=useState('')
  const timer=useRef<number|undefined>(undefined)
  const navigate=useNavigate()
  const location=useLocation()
  const page=location.pathname
  const {lang,dishes,drafts,store,batch}=data
  const t:T=(zh,en)=>lang==='zh'?zh:en
  const initialMode:Mode|undefined=location.state?.mode
  const id=matchPath('/dish/:id',page)?.params.id??''
  const existing=drafts.find(item=>item.id===id)||dishes.find(item=>item.id===id)
  const dish=existing||{...blankDish(),id}
  const combined=[...drafts,...dishes]
  const desktop = useSyncExternalStore(subscribeLayout, () => desktopLayout.matches)
  const from=location.state?.from
  const close=(fallback:string)=>navigate(from||fallback,{replace:true})
  function notice(text:string){
    clearTimeout(timer.current);setMessage(text)
    timer.current=window.setTimeout(()=>setMessage(''),2100)
  }
  const chatId=page==='/'?new URLSearchParams(location.search).get('chat'):null
  useEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[page,chatId])
  useEffect(()=>{
    document.documentElement.lang=t('zh-CN','en')
    document.title='CanAcross Merchant · '+t('商家工作台','Merchant workspace')
  },[lang])
  function start(kind:Kind,mode?:Mode,text?:string){
    const key=uid()
    const next=kind==='dish'?'/dish/'+key:kind==='menu'?'/import':'/setup'
    if(text){
      const append=(input:Input)=>input.demo ? {text,demo:false} : {...input,text:[input.text,text].filter(Boolean).join('\n'),demo:false}
      if(kind==='dish')setData(updateDish(data,{...blankDish(),id:key,input:{text}}))
      if(kind==='menu'){
        const hasSample=batch.rows.some(row=>row.dish.demo)
        if(hasSample && !confirm(t('使用新文字会替换本批样例菜品，继续吗？','Replace the sample review list with your text?')))return
        setData({...data,batch:hasSample ? {input:{text},rows:[]} : {...batch,input:append(batch.input)}})
      }
      if(kind==='store'){
        const edit=data.storeDraft||store
        setData({...data,storeDraft:captureStore(edit,append(edit.input))})
      }
    }
    navigate(next,{state:{mode,from:page+location.search}})
  }
  function reset(){
    if(!confirm(t('重置后，所有本机录入与草稿都将被示例替换。确定重置吗？','This replaces all local entries and drafts with the examples. Reset now?')))return
    setData({...seed(),lang});navigate('/');notice(t('示例已恢复','Examples restored'))
  }
  const shared={data,t,start,setData,notice}
  return <div className={desktop ? 'desktop-workspace' : undefined}>
    <WorkspaceHeader data={data} t={t} desktop={desktop} switchLanguage={()=>setData({...data,lang:lang==='zh'?'en':'zh'})}/>
    <main className="shell" data-storage={error?"error":saving?"writing":"ready"}>
      {error&&<p role="alert" className="storage-alert"><AlertTriangle size={18}/>{t('浏览器无法保存，刷新前请检查存储空间及权限。','Local save failed. Check storage and permissions before refreshing.')}</p>}
      <Routes>
        <Route path="/" element={<Dashboard desktop={desktop} key={chatId} {...shared} chatId={chatId}/>}/>
        <Route path="/review" element={<Review {...shared}/>}/>
        <Route path="/menu" element={<Menu {...shared}/>}/>
        <Route path="/settings" element={<StoreSettings {...shared} reset={reset} standalone/>}/>
        <Route path="/store" element={<MyStore {...shared} reset={reset}/>}/>
        <Route path="/dish/:id" element={<DishEditor key={id} {...{dish,t,initialMode}} dishes={combined}
          onClose={()=>close('/menu')} onChange={d=>setData(updateDish(data,d))}
          onSave={d=>{setData(updateDish(data,d,true));navigate('/menu',{replace:true});notice(t('菜品已入库','Dish saved'))}}/>}/>
        <Route path="/import" element={<MenuImport {...{batch,t,initialMode}} dishes={combined}
          onClose={()=>close('/menu')} onChange={batch=>setData({...data,batch})}
          onImport={(items,batch)=>{setData({...data,dishes:[...items,...dishes],batch});navigate('/menu?filter=saved',{replace:true});notice(t('已导入 '+items.length+' 道菜','Imported '+items.length+' dishes'))}}/>}/>
        <Route path="/setup" element={<StoreGuide store={data.storeDraft ?? (canLoadExample(store) ? captureStore(store,store.input) : store)} {...{t,initialMode}}
          onClose={()=>close('/store')} onChange={storeDraft=>setData({...data,storeDraft})}
          onSave={store=>{setData({...data,store,storeDraft:undefined});navigate('/store',{replace:true});notice(t('门店资料已保存','Store saved'))}}/>}/>
        <Route path="*" element={<Navigate replace to="/"/>}/>
      </Routes>
      {(id||page==='/import'||page==='/setup')&&!error&&<p className="save-info" role="status">{saving?t('正在保存…','Saving…'):t('仅保存在当前浏览器 · 更改自动保存','Saved automatically in this browser only')}</p>}
    </main>
    {message&&!error&&!saving&&<div className="toast" role="status"><CheckCircle2 size={19}/>{message}</div>}
  </div>
}
const root=createRoot(document.getElementById('root')!)
loadData().then(initial=>root.render(<HashRouter><App initial={initial} failed={false}/></HashRouter>))
  .catch(()=>root.render(<HashRouter><App initial={seed()} failed={true}/></HashRouter>))
