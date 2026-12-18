import {useCallback, useEffect, useRef, useState} from 'react'
import {Check, CloudUpload, ExternalLink, Eye, Store, X} from 'lucide-react'
import {nameOf} from '../data'
import {media} from '../media'
import {facts,type Dish,type T} from '../model'
import {publish, readMenu,type MenuState,type Published} from './client'
import {displayPhoto,toPublicDish} from './toPublicDish'
import './publish.css'

type Selection = {action:'publish';dish:Dish} | {action:'archive';dish:Published}
const fields = {
  ingredients:['食材','Ingredients'],cookingOil:['烹调用油','Cooking oil'],broth:['汤底','Stock'],
  sauces:['酱料','Sauces'], allergens:['过敏原','Allergens'],method:['做法','Method'],crossContact:['交叉接触','Cross-contact'],
} as const

export function usePublishedMenu() {
  const [menu,setMenu] = useState<MenuState>()
  const [offline,setOffline] = useState(false)
  const [selection,select] = useState<Selection>()
  const request=useRef(0)
  const refresh=useCallback(async()=>{
    const id=++request.current
    try {
      const data=await readMenu()
      if(id!==request.current) return
      setMenu(data)
      setOffline(false)
    } catch(e) {
      if(id!==request.current) return
      if(e instanceof Error && e.message==='404') setMenu(undefined)
      setOffline(!(e instanceof Error && e.message==='404'))
    }
  },[])
  useEffect(()=>{
    if (selection || location.pathname !== '/landing/merchant.html' || !['127.0.0.1','localhost','[::1]'].includes(location.hostname)) return
    void refresh()
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    return ()=>{
      request.current++
      window.removeEventListener('focus',refresh)
      window.removeEventListener('online',refresh)
    }
  },[refresh,selection])
  return {menu,offline,refresh,selection,select}
}
type Controller=ReturnType<typeof usePublishedMenu>

export function Publication({control,t,notice}:{control:Controller;t:T;notice:(msg:string)=>void}) {
  const {menu,offline,refresh,selection,select}=control
  const [show,setShow]=useState(false)
  if (!menu && !offline) return null
  return <section className="pub-bar">
    <div className="pub-head">
      <span className="pub-icon"><Store size={21}/></span>
      <div><strong>{t('榕记点心 · 本机发布','Rong Ji Dim Sum · Local publishing')}</strong>
        <p>{t('仅发布已核对的菜品，本地编辑不会改动游客菜单。','Review each dish before publishing. Edits stay local.')}</p></div>
      {menu && <a target="_blank" rel="noopener" href={'/restaurants/'+menu.venueId}>
        <ExternalLink size={15}/>{t('打开游客窗口','Open guest view')}</a>}
    </div>
    {offline && <p role="alert">{t('本机服务未连接，发布状态可能已过期。','Local service unavailable. Status may be out of date.')}
      <button onClick={refresh}>{t('重试','Retry')}</button></p>}
    {menu && <div className="pub-live">
      <button aria-expanded={show} onClick={()=>setShow(!show)}><Eye size={15}/>{t('游客可见','Public menu')} · {menu.items.length}
      <span>{show?t('收起','Hide'):t('查看与下架','Manage')}</span></button>
      {show && !menu.items.length && <p>{t('先在已入库菜品上点击“预览并发布”。','Select Preview & publish on a saved dish.')}</p>}
      {show && menu.items.map(item=><div key={item.dishId}>
        <span>{nameOf(item,t)}</span><b>¥{item.priceFen/100}</b>
        <button disabled={offline} onClick={()=>select({action:'archive',dish:item})}>{t('下架','Unpublish')}</button></div>)}
    </div>}
    {selection && menu && <PublishDialog selection={selection} close={()=>select(undefined)} refresh={refresh}
      notice={notice} menu={menu} t={t}/>}
  </section>
}

export function PublishAction({control,dish,t}:{control:Controller;dish:Dish;t:T}) {
  if (!control.menu || dish.status!=='saved') return null
  const current=control.menu.items.find(i=>i.localDishId===dish.id)
  let changed=false
  if(current) {
    try {
      const projected=toPublicDish(dish,current.imageRef)
      changed=Object.entries(projected).some(([k,v])=>JSON.stringify(current[k as keyof Published])!==JSON.stringify(v))
    } catch { changed=true }
  }
  return <div className="pub-actions">
    <button onClick={()=>control.select({action:'publish',dish})} disabled={control.offline}>
      {current && !changed?<Check size={16}/>:<CloudUpload size={16}/>}
      {!current?t('预览并发布','Preview & publish'):changed?t('修改待发布','Publish changes'):t('已发布 · 更新','Published · Update')}
    </button>
    {current && <button className="pub-drop" disabled={control.offline} onClick={()=>control.select({action:'archive',dish:current})}>{t('下架','Unpublish')}</button>}
  </div>
}

function PublishDialog({menu,selection,t,close,refresh,notice}:{
  menu:MenuState;selection:Selection;t:T;close:()=>void;refresh:()=>Promise<void>;notice:(msg:string)=>void
}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [version]=useState(menu.revision)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const saved=selection.action==='publish'?selection.dish:null
  const src=saved?.image || saved?.input.photo || ''
  const previous=saved && menu.items.find(item=>item.localDishId===saved.id)
  const previousPhoto=previous?.imageRef || ''
  // A price-only update keeps the authorized picture. Never opt in a new upload.
  const [photo,setPhoto]=useState(previousPhoto || (!previous && src.startsWith('/images/') ? src : ''))
  const conflict=saved && facts.some(k=>saved.details[k]?.status==='conflict')
  const stale=version!==menu.revision
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  async function submit(){
    if (busy || stale || conflict) return
    setBusy(true)
    setError('')
    try {
      if(selection.action==='archive') await publish(selection.dish.localDishId,version,null)
      else {
        const image=!photo ? null : photo===previousPhoto ? previousPhoto :
          await displayPhoto(photo).catch(()=>{throw Error('photo')})
        await publish(selection.dish.id,version,toPublicDish(selection.dish,image))
      }
      notice(saved?t('已发布到游客菜单','Published to guest menu'):t('已下架，保留本地记录','Unpublished. Local copy kept.'))
      close()
    } catch(e) {
      const message=e instanceof Error?e.message:''
      if (message==='409') await refresh()
      setError(message==='409'?t('菜单已有更新，请关闭后重新核对。','The menu changed. Close and review again.'):
        ['photo','415','413'].includes(message)?t('展示图不可用，请取消勾选或换一张较小的图片。','Remove the photo or choose a smaller image.'):
        ['422','invalid','conflict'].includes(message)?t('请先核对菜名、价格和配料。','Review the name, price and facts first.'):
        t('操作未确认。请检查本机服务后重试。','Could not confirm. Check the local service and retry.'))
      setBusy(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="pub-title" className="pub-modal" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header><h2 id="pub-title">{saved?t('核对游客可见内容','Review guest preview'):t('确认下架','Unpublish dish')}</h2>
      <button aria-label={t('关闭','Close')} disabled={busy} onClick={close}><X size={21}/></button></header>
    <div className="pub-body">
      <div className="pub-preview">
        {(photo || src) && <img src={media(photo || src)} alt=""/>}
        <strong>{nameOf(selection.dish,t)}</strong><b>¥{saved?saved.price:(selection.dish as Published).priceFen/100}</b>
      </div>
      {saved ? <>
        {previousPhoto && previousPhoto!==src &&
          <label><input type="checkbox" checked={photo===previousPhoto} onChange={e=>setPhoto(e.target.checked?previousPhoto:'')}/>
            {t('保留游客当前看到的图片','Keep the currently published photo')}</label>}
        {src && <label><input type="checkbox" checked={photo===src} onChange={e=>setPhoto(e.target.checked?src:'')}/>
          {previousPhoto && previousPhoto!==src ? t('改用本地照片并允许游客查看','Replace with this local photo') :
            t('允许游客查看这张展示图','Include this photo in the guest menu')}</label>}
        <dl>{facts.map(k=>{
          const entry=saved.details[k]
          const state=entry?.status || 'unknown'
          return <div key={k}><dt>{t(fields[k][0],fields[k][1])}</dt><dd>{entry?.value || '—'}</dd>
            <small data-flag={state}>{state==='confirmed'?t('已确认','Verified'):state==='suggested'?t('AI 建议','AI suggestion'):
              state==='conflict'?t('有冲突','Conflict'):t('待核实','To check')}</small></div>
        })}</dl>
        <p>{t('未确认的信息将保留待核实标识。录音和对话仅留在商家端。','Unverified facts stay flagged. Audio and chat stay on the merchant side.')}</p>
      </> : <p>{t('下架后，游客将看不到这道菜。本店记录不受影响。','Guests will no longer see this dish. Your local records stay intact.')}</p>}
      {(conflict||error||stale) && <p role="alert">{conflict?t('存在冲突，请返回编辑页核实后再发布。','Resolve conflicting facts before publishing.'):
        error || t('菜单有变化，请关闭后重新核对。','Menu changed. Close and review again.')}</p>}
    </div>
    <footer><button className="secondary" disabled={busy} onClick={close}>{t('取消','Cancel')}</button>
      <button className="primary" disabled={busy||!!conflict||stale} onClick={submit}>{busy?t('处理中…','Working…'):
        saved?t('确认发布','Publish now'):t('确认下架','Unpublish')}</button></footer>
  </dialog>
}
