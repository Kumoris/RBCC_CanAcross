import { SaveButton } from '../saved/useSavedDishes'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, CircleAlert, Globe2, SlidersHorizontal, Store, X } from 'lucide-react'
import { fetchPublishedVenue, type DishDetailRecord, type PublishedVenueResponse } from '../api/catalogApi'
import { ContextCard } from '../dietary-card/DietaryCardPage'
import { label } from '../profile/options'
import { statusIcon, statusName } from '../restaurant/presentation'
import { buildCommunicationContext, type CatalogVenueProps } from './CatalogVenuePage'
import { CatalogVenueMenu } from './CatalogVenueMenu'
import './published-venue.css'

type Props = CatalogVenueProps & { saveScope?: (avoid: boolean, details: string[]) => void }
type Entry = NonNullable<DishDetailRecord['merchantFacts']>
const fields: [keyof Entry,string,string][] = [
  ['ingredients','食材','Ingredients'], ['cookingOil','烹调用油','Cooking oil'],
  ['broth','汤底','Stock'], ['sauces','酱料','Sauces'], ['allergens','过敏原','Allergens'],
  ['method','做法','Preparation'], ['crossContact','交叉接触','Cross-contact'],
]

// A profile change always requests a fresh decision, even when the public menu is unchanged.
function usePublishedDetail({ profile, filters, searchNeeds }: Props) {
  const [detail,setDetail] = useState<PublishedVenueResponse>()
  const [stale,setStale] = useState(false)
  const [attempt,retry] = useState(0)
  useEffect(()=>{
    let revision:number|undefined
    let busy=false
    const lifetime = new AbortController()
    async function refresh() {
      if (busy || document.hidden) return
      busy=true
      const signal=AbortSignal.any([lifetime.signal,AbortSignal.timeout(5000)])
      try {
        if(revision!==undefined) {
          const response=await fetch('/api/v1/local-menu/version',{signal,cache:'no-store'})
          if (!response.ok) throw Error()
          const remote=await response.json()
          if(remote.revision===revision) {
            if(!signal.aborted) setStale(false)
            return
          }
        }
        const result=await fetchPublishedVenue({profile,...(filters ? {
          pausedNeeds:filters.pausedNeeds, extras:filters.extras, religionTabooIds:filters.religionTabooIds,
          overrideVeg:filters.veg, overrideVegExtra:filters.vegExtra, overrideAllergens:filters.allergens,
        }:searchNeeds)},signal)
        if(result.source!=='merchant' || result.revision===undefined) throw Error()
        if(signal.aborted) return
        revision=result.revision
        setDetail(result)
        setStale(false)
      } catch {
        if (!lifetime.signal.aborted) setStale(true)
      } finally { busy=false }
    }
    void refresh()
    const interval=window.setInterval(refresh,2000)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('online',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{
      lifetime.abort()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('online',refresh)
      window.removeEventListener('focus',refresh)
    }
  },[profile,filters,searchNeeds,attempt])
  return {detail, stale, retry:()=>retry(i=>i+1)}
}

const derivatives=['猪油','猪骨汤','猪源明胶']
const meatOnly='只避开猪肉本身'
const allPork='全部猪来源成分'
function ScopeEditor({profile,saveScope,zh,close}:{close:()=>void} & Pick<Props,'profile'|'saveScope'|'zh'>) {
  const original=profile.answers
  const [avoid,setAvoid]=useState(original.avoid.includes('不吃猪肉'))
  const [scope,setScope]=useState(original.porkDetails)
  const choose=(value:string)=>{
    setAvoid(true)
    if(!derivatives.includes(value)) return setScope(value?[value]:[])
    const active=scope.filter(v=>derivatives.includes(v))
    setScope(active.includes(value)?active.filter(v=>v!==value):[...active,value])
  }
  return <section className="live-editor" aria-label={zh?'补充偏好':'Clarify preferences'}>
    <h3>{zh?'不吃猪肉，还需要避开哪些成分？':'Which pork ingredients do you avoid?'}</h3>
    <div className="live-options">
      <button type="button" aria-pressed={!avoid} onClick={()=>{setAvoid(false);setScope([])}}>
        {zh?'不设此项忌口':'No personal pork restriction'}</button>
      {[ '',meatOnly,...derivatives,allPork ].map(value=>{
        const selected=avoid && (value?scope.includes(value):(!scope.length||scope.includes('范围不确定，需再确认')))
        return <button type="button" key={value} aria-pressed={selected} onClick={()=>choose(value)}>
          {selected && <Check size={15}/>}{value?label(value,zh):zh?'不吃猪肉 · 范围待定':'No pork · scope undecided'}</button>
      })}
    </div>
    <p>{zh?'仅更改“我的画像”中的猪来源偏好。其他饮食限制继续生效。':'Only your personal pork preference changes. Other restrictions still apply.'}</p>
    <div className="live-buttons">
      <button type="button" onClick={close}>{zh?'暂时跳过':'Skip for now'}</button>
      <button type="button" className="live-primary" onClick={()=>{saveScope?.(avoid,scope);close()}}>{zh?'保存偏好':'Save preference'}</button>
    </div>
  </section>
}

function preferenceText(props:Pick<Props,'zh'|'profile'>) {
  const {zh,profile:{answers}}=props
  if(!answers.avoid.includes('不吃猪肉')) return zh?'设置猪来源偏好':'Set pork preference'
  return answers.porkDetails.length ? answers.porkDetails.map(v=>label(v,zh)).join(zh?'、':', ')
    : zh?'不吃猪肉 · 范围待定':'No pork · scope undecided'
}

export function MenuDialog({page,detail,dish,close,stale}:{
  page:Pick<Props,'zh'|'userId'|'profile'|'saveScope'>;detail:PublishedVenueResponse;dish:DishDetailRecord;close:()=>void;stale:boolean
}) {
  const {zh,userId,profile,saveScope}=page
  const ref=useRef<HTMLDialogElement>(null)
  const [editing,setEditing]=useState(false)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const browse=detail.criteria.mode==='browse'
  const status=browse?'BROWSE':dish.status
  const Icon=statusIcon[status]
  const ask=dish.pendingChecks.some(check=>check.ruleId==='PORK_SCOPE')
  const reasons=browse?[]:[...dish.conflicts,...dish.pendingChecks,...dish.matchedRules]
  return <dialog ref={ref} className="live-dialog" aria-labelledby="local-dish" onCancel={close}
      onClick={e=>{if(e.target===ref.current)close()}}>
    <div>
      <header>
        <div><p>{zh?'榕记点心 · 菜品详情':'Rong Ji Dim Sum · Dish details'}</p>
          <h2 id="local-dish">{zh?dish.nameZh:dish.nameEn} <span>¥{dish.dishPriceRmb?.toFixed(2)}</span></h2></div>
        <button type="button" aria-label={zh?'关闭':'Close'} onClick={close}><X size={22}/></button>
      </header>
      <div className="published-photo">
        {dish.dishImage && <img className="live-dish-photo" src={dish.dishImage} alt=""/>}
        <SaveButton dishId={dish.dishId} venueId={detail.venue.venueId} name={dish.nameEn || dish.nameZh} />
      </div>
      <section className="live-decision" data-result={status} aria-live="polite">
        {stale?<p role="alert">{zh?'连接已中断，以下信息可能已过期。':'Connection lost. Information may be outdated.'}</p>:null}
        <strong><Icon size={18}/>{ask && status==='NEEDS_CONFIRMATION'?(zh?'待确认个人偏好':'Confirm your preference'):statusName(status,zh)}</strong>
        {reasons.map((reason,index)=><p key={reason.ruleId+index}>{zh?reason.messageZh:reason.messageEn}</p>)}
        {saveScope && !editing && <button className="live-choice" onClick={()=>setEditing(true)}>
          <SlidersHorizontal size={15}/>{ask?(zh?'补充偏好':'Clarify preference'):preferenceText(page)}</button>}
      </section>
      {editing && <ScopeEditor {...page} close={()=>setEditing(false)}/>}
      <h3>{zh?'门店提供的配料信息':'Kitchen information'}</h3>
      <dl>{fields.map(([field,cn,en])=>{
        const value=dish.merchantFacts?.[field]
        const state=value?.status || 'unknown'
        return <div key={field}><dt>{zh?cn:en}</dt><dd>{value?.value || '—'}</dd>
          <small data-fact={state}>{state==='confirmed'?(zh?'商家确认':'Confirmed'):state==='suggested'?(zh?'AI 建议':'AI suggestion'):(zh?'待核实':'Unverified')}</small>
        </div>
      })}</dl>
      <ContextCard profile={profile} userId={userId} zh={zh} context={buildCommunicationContext(detail,dish)}/>
    </div>
  </dialog>
}

export default function PublishedVenue(props:Props) {
  const {profile,zh,userId,back,switchLanguage,saveScope}=props
  const {detail,stale,retry}=usePublishedDetail(props)
  const [editor,toggle]=useState(false)
  const [selected,select]=useState('')
  const [removed,setRemoved]=useState(false)
  const dish=detail?.dishes.find(d=>d.dishId===selected)
  useEffect(()=>{
    if (selected && detail && !dish) {
      select('')
      setRemoved(true)
    }
  },[detail,selected,dish])
  const venue=detail?.venue
  const title=zh?'榕记点心':'Rong Ji Dim Sum'
  useEffect(()=>{document.title=title+' · CanAcross'},[title])
  const browse=detail?.criteria.mode==='browse'
  const pending=detail?.dishes.some(item=>item.pendingChecks.some(c=>c.ruleId==='PORK_SCOPE'))
  return <article className="venue-desktop live-venue" data-revision={detail?.revision}>
    <div className="live-tools">
      <button onClick={back}><ArrowLeft size={18}/>{zh?'返回':'Back'}</button>
      <button onClick={switchLanguage}><Globe2 size={17}/>{zh?'EN':'中文'}</button>
    </div>
    <div className="live-banner">
      <div><span className="live-kicker"><Store size={16}/>{zh?'门店菜单':'Restaurant menu'}</span>
        <h1>{title}</h1>
        <p>{zh?'Rong Ji Dim Sum · 广式点心':'榕记点心 · Cantonese dim sum'}</p>
      </div>
      {venue && <span className="live-indicator" data-stale={stale}>{stale?(zh?'连接中断':'Offline'):(zh?'同步中':'Live')}</span>}
    </div>
    {stale && <p className="live-error" role="alert"><CircleAlert size={17}/>{detail?
      (zh?'菜单可能已过期，请稍后重试。':'Menu may be outdated. Try again.'):
      (zh?'无法连接门店，请检查网络或菜单服务。':'Cannot connect. Check your network or the menu service.')}
      <button onClick={retry}>{zh?'重试':'Retry'}</button></p>}
    {!detail && !stale && <p role="status">{zh?'正在加载菜单…':'Loading menu…'}</p>}
    {detail && venue && <>
      <div className="live-prefs">
        <div><strong>{browse?(zh?'仅供浏览':'Browsing only'):pending?(zh?'待确认个人偏好':'Preference to confirm'):
          zh?'我的饮食偏好':'My dietary preferences'}</strong>
          <p>{browse?(zh?'设置偏好后，菜单会标注每道菜的匹配结果。':'Set a preference to see checks for each dish.'):
            pending ? (zh?'门店已确认含猪油，请选择您的忌口范围。':'The kitchen uses lard. Select the scope of your preference.'):
            zh?'配料信息由门店提供，未核实项请向店员确认。':'The restaurant supplies these details. Ask staff about unverified items.'}</p></div>
        {saveScope && <button className="live-choice" aria-expanded={editor} onClick={()=>toggle(!editor)}>
          <SlidersHorizontal size={16}/>{pending?(zh?'补充偏好':'Clarify preference'):preferenceText(props)}<ChevronDown size={15}/></button>}
      </div>
      {editor && <ScopeEditor {...props} close={()=>toggle(false)}/>}
      {removed && <p className="live-error" role="status">{zh?'刚才查看的菜品已下架。':'This dish has been unpublished.'}
        <button onClick={()=>setRemoved(false)}>{zh?'知道了':'Dismiss'}</button></p>}
      <CatalogVenueMenu detail={detail} zh={zh} onSelect={item=>{toggle(false);select(item.dishId);setRemoved(false)}}/>
      {venue.totalDishCount>0 && <ContextCard context={buildCommunicationContext(detail)} profile={profile} zh={zh} userId={userId}/>}
      {dish && <MenuDialog page={props} stale={stale} detail={detail} dish={dish} close={()=>select('')}/>}
    </>}
  </article>
}
