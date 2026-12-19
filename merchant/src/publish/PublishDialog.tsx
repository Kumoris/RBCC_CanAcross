import {useCallback, useEffect, useRef, useState} from 'react'
import {Check, CloudUpload, ExternalLink, Eye, EyeOff, Mail, Store, X, QrCode, LockKeyhole} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'
import {nameOf} from '../data'
import {media} from '../media'
import {dishPhoto,facts,type Dish,type T} from '../model'
import {merchantSession, publish, readMenu,type MenuState,type Published} from './client'
import {photoMatches,publicationPhoto,toPublicDish} from './toPublicDish'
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
    if (selection || location.pathname !== '/landing/merchant.html' || !/^https?:$/.test(location.protocol)) return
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

function MerchantSession({control,t}:{control:Controller;t:T}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [visible,setVisible]=useState(false)
  const signedIn=control.menu?.access==='merchant'
  useEffect(()=>{setVisible(false);setError('')},[signedIn])
  return <>
    <form className="pub-auth" aria-label={t('商家登录','Merchant sign-in')} onSubmit={async event=>{
      event.preventDefault()
      if (busy) return
      const form=event.currentTarget
      const data=new FormData(form)
      setBusy(true)
      setVisible(false)
      setError('')
      try {
        await merchantSession(signedIn ? undefined : {
          email:String(data.get('email')).trim(),password:String(data.get('password')),
        })
        form.reset()
        await control.refresh()
      } catch(e) {
        const status=e instanceof Error?e.message:''
        setError(status==='401'?t('邮箱或密码有误，请使用本店的商家账号登录。','Check your email and password and use this store’s account.'):
          status==='429'?t('尝试次数过多，请稍后再试。','Too many attempts. Try again shortly.'):
          status==='503'?t('登录服务暂时不可用，请稍后再试。','Sign-in is temporarily unavailable. Try again later.'):
          t('连接失败，请重试。','Connection failed. Try again.'))
      } finally { setBusy(false) }
    }}>
      {signedIn ? <span><Check size={16}/>{t('商家已登录','Signed in as merchant')}</span> : <>
        <div className="pub-field">
          <Mail size={18} aria-hidden/>
          <input id="pub-email" name="email" type="email" required autoComplete="username" autoCapitalize="none"
            spellCheck={false} readOnly={busy} placeholder={t('商家邮箱','Merchant email')} aria-label={t('商家邮箱','Merchant email')}/>
        </div>
        <div className="pub-field">
          <LockKeyhole size={18} aria-hidden/>
          <input id="pub-password" name="password" type={visible?'text':'password'} required autoComplete="current-password"
            readOnly={busy} placeholder={t('密码','Password')} aria-label={t('密码','Password')}/>
          <button type="button" disabled={busy} className="pub-reveal" aria-controls="pub-password"
            aria-label={visible?t('隐藏密码','Hide password'):t('显示密码','Show password')} onClick={()=>setVisible(!visible)}>
            {visible?<EyeOff size={18}/>:<Eye size={18}/>}
          </button>
        </div>
      </>}
      <button type="submit" disabled={busy} className={signedIn?'':'primary'}>{busy?t('处理中…','Please wait…'):
        signedIn?t('退出登录','Sign out'):t('商家登录','Sign in')}</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </>
}

export function Publication({control,t,notice}:{control:Controller;t:T;notice:(msg:string)=>void}) {
  const {menu,offline,refresh,selection,select}=control
  const [show,setShow]=useState(false)
  const [scan,setScan]=useState(false)
  if (!menu && !offline) return null
  const guestUrl=location.origin+'/restaurants/'+menu?.venueId
  return <section className="pub-bar">
    <div className="pub-head">
      <span className="pub-icon"><Store size={21}/></span>
      <div><strong>{menu?.storage==='postgres'||menu?.access
        ? t('榕记点心 · 云端同步','Rong Ji Dim Sum · Cloud sync')
        : t('榕记点心 · 本机发布','Rong Ji Dim Sum · Local publishing')}</strong>
        <p>{menu?.access==='guest'?t('登录后可使用 AI 和发布菜品。未登录时仍可编辑本地草稿。','Sign in to use AI and publish. You can still edit local drafts.'):
          t('仅发布已核对的菜品，本地编辑不会改动游客菜单。','Review each dish before publishing. Edits stay local.')}</p></div>
      {menu?.access && <button className="pub-scan" aria-expanded={scan} onClick={()=>setScan(!scan)}>
        <QrCode size={17}/>{t('手机扫码','Scan to view')}</button>}
      {menu && <a target="_blank" rel="noopener" href={guestUrl}>
        <ExternalLink size={15}/>{t('打开游客窗口','Open guest view')}</a>}
    </div>
    {menu?.access && scan && <div className="pub-qr">
      <QRCodeSVG value={guestUrl} size={200} marginSize={4} title={t('游客菜单二维码','Guest menu QR code')}/>
      <p>{t('用手机扫码查看榕记点心菜单，发布后自动更新。','Scan for the live Rong Ji Dim Sum menu.')}</p>
    </div>}
    {menu?.access && <MerchantSession control={control} t={t}/>}
    {offline && <p role="alert">{t('菜单服务未连接，发布状态可能已过期。','Menu service unavailable. Status may be out of date.')}
      <button onClick={refresh}>{t('重试','Retry')}</button></p>}
    {menu && menu.access!=='guest' && <div className="pub-live">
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
  const current=control.menu?.items.find(i=>i.localDishId===dish.id)
  const [photoChanged,setPhotoChanged]=useState(false)
  const publishedPhoto=current?.imageRef
  useEffect(()=>{
    if (publishedPhoto===undefined || dish.status!=='saved') return
    let active=true
    photoMatches(dish,publishedPhoto).catch(()=>false).then(matches=>{
      if(active) setPhotoChanged(!matches)
    })
    return ()=>{active=false}
  },[dish,publishedPhoto])
  if (!control.menu || dish.status!=='saved') return null
  if (control.menu.access==='guest') return <div className="pub-actions">
    <button onClick={()=>document.getElementById('pub-email')?.focus()}><LockKeyhole size={15}/>{t('登录后发布','Sign in to publish')}</button>
  </div>
  let changed=false
  if(current) {
    try {
      const projected=toPublicDish(dish,current.imageRef)
      // PostgreSQL jsonb can reorder keys without changing the facts.
      changed=photoChanged || Object.entries(projected).some(([k,v])=>k!=='facts' && current[k as keyof Published]!==v)
        || facts.some(k=>projected.facts[k]?.value!==current.facts[k]?.value || projected.facts[k]?.status!==current.facts[k]?.status)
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
  const photo=saved ? dishPhoto(saved) : null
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
        const image=await publicationPhoto(selection.dish)
        await publish(selection.dish.id,version,toPublicDish(selection.dish,image))
      }
      notice(saved?t('已发布到游客菜单','Published to guest menu'):t('已下架，保留本地记录','Unpublished. Local copy kept.'))
      close()
    } catch(e) {
      const message=e instanceof Error?e.message:''
      if (message==='401') {
        close()
        notice(t('登录已过期，请重新登录后发布。','Session expired. Sign in to publish again.'))
        return
      }
      if (message==='409') await refresh()
      setError(message==='409'?t('菜单已有更新，请关闭后重新核对。','The menu changed. Close and review again.'):
        ['photo','415','413'].includes(message)?t('图片处理失败，请返回编辑页更换或移除菜品照片后重试。','Could not process the photo. Replace or remove it in the editor and try again.'):
        ['422','invalid','conflict'].includes(message)?t('请先核对菜名、价格和配料。','Review the name, price and facts first.'):
        t('操作未确认。请检查连接后重试。','Could not confirm. Check your connection and retry.'))
      setBusy(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="pub-title" className="pub-modal" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header><h2 id="pub-title">{saved?t('核对游客可见内容','Review guest preview'):t('确认下架','Unpublish dish')}</h2>
      <button aria-label={t('关闭','Close')} disabled={busy} onClick={close}><X size={21}/></button></header>
    <div className="pub-body">
      <div className="pub-preview">
        {photo && <img src={media(photo)} alt=""/>}
        <strong>{nameOf(selection.dish,t)}</strong><b>¥{saved?saved.price:(selection.dish as Published).priceFen/100}</b>
      </div>
      {saved ? <>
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
