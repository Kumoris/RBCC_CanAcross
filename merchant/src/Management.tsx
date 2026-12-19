import {media} from './media'
import {Link,useSearchParams} from 'react-router-dom'
import {Plus, Search, BookOpenText, Pencil, Trash2, Settings2, Globe2, RotateCcw, ChevronRight, Store, FilePenLine, ShieldQuestion, ArrowRight} from 'lucide-react'
import type {View} from './Home'
import {Thumb} from './Home'
import {nameOf,hasBatch,pendingInfo,type Data} from './data'
import {categories,category,norm,type Dish} from './model'
import {sections} from './storeFlow'
import {Publication, PublishAction, usePublishedMenu} from './publish/PublishDialog'

type Manage=View&{setData:(next:Data)=>void;notice:(message:string)=>void}
export function Menu({data,t,start,setData,notice}:Manage){
  const published=usePublishedMenu()
  const [params,setParams]=useSearchParams()
  const q=params.get('q')||'',cat=params.get('cat')||'',filter=params.get('filter')||'all'
  function change(key:string,value:string) {
    if(!value)params.delete(key);else params.set(key,value)
    setParams(params,{replace:true})
  }
  const draftIds=new Set(data.drafts.map(item=>item.id))
  const saved=data.dishes.filter(d=>!draftIds.has(d.id))
  const all=[...data.drafts,...saved]
  const items=all.filter(item=>(filter==='all'||item.status===filter)&&(!cat||cat===item.category)&&norm(item.nameZh+item.nameEn).includes(norm(q)))
  function remove(dish:Dish) {
    const draft=dish.status==='draft'
    const prior=draft&&data.dishes.some(d=>d.id===dish.id)
    const keep=!draft && published.menu?.items.some(i=>i.localDishId===dish.id)
      ? t(' 已发布版本仍然可见。如需下架，请在“游客可见”中操作。',' The published version stays visible. Unpublish it from Public menu.') : ''
    if(!confirm((prior?t('放弃本次修改并恢复已入库版本','Discard edits and restore saved version of'):t('删除','Delete'))+' “'+nameOf(dish,t)+'” ?'+keep))return
    setData(draft?{...data,drafts:data.drafts.filter(d=>d.id!==dish.id)}:{...data,dishes:data.dishes.filter(d=>d.id!==dish.id)})
    notice(prior?t('已恢复原版本','Saved version restored'):t('已删除','Deleted'))
  }
  return <>
    <div className="page-title"><div><h1>{t('本店菜单','My menu')}</h1>
      <p className="muted">{t('管理菜品、核对配料，继续未完成的草稿。','Manage dishes, check ingredients and resume drafts.')}</p></div>
      <div className="row-actions"><button className="secondary" onClick={()=>start('menu')}><BookOpenText size={18}/>{t('导入菜单','Import menu')}</button>
      <button className="primary" onClick={()=>start('dish')}><Plus size={19}/>{t('添加菜品','Add dish')}</button></div>
    </div>
    {filter!=='saved'&&hasBatch(data.batch)&&<div className="batch-link panel"><Link to="/import"><FilePenLine/>{t('继续导入菜单','Resume menu import')} ({data.batch.rows.length}) <ChevronRight/></Link>
      <button className="trash" aria-label={t('删除导入草稿','Discard import draft')} onClick={()=>{
        if(confirm(t('放弃尚未导入的行和素材？已入库的菜品会保留。','Discard unimported rows and source? Saved dishes will remain.')))setData({...data,batch:{input:{},rows:[]}})
      }}><Trash2 size={17}/></button></div>}
    <Publication control={published} t={t} notice={notice}/>
    <div className="menu-tools">
      <div className="segments">{[['all',t('全部','All'),all.length],['saved',t('已入库','Saved'),saved.length],['draft',t('草稿','Drafts'),data.drafts.length]].map(([key,label,n])=>
        <button key={key} aria-pressed={filter===key} onClick={()=>change('filter',String(key))}>{label} {n}</button>)}</div>
      <label className="search-box"><Search size={19}/><input type="search" placeholder={t('搜索菜品','Search dishes')} aria-label={t('搜索菜品','Search dishes')} value={q} onChange={e=>change('q',e.target.value)}/></label>
      <select aria-label={t('选择分类','Choose category')} value={cat} onChange={e=>change('cat',e.target.value)}>
        <option value="">{t('全部分类','All categories')}</option>
        {categories.map(c=><option key={c} value={c}>{category(c,t)}</option>)}
      </select>
    </div>
    <div className="dish-grid">{items.map(item=>{
      const [state,badge]=pendingInfo(item,t)
      return <article className="dish-card panel" key={item.id}>
        <Link to={'/dish/'+item.id}><Thumb dish={item}/>
          <div className="dish-name"><strong>{nameOf(item,t)}</strong><b>{item.price?'¥'+item.price:'—'}</b></div>
          <span className="dish-meta">{category(item.category,t)}{item.demo?' · '+t('示例','Demo'):''}</span></Link>
        <div className="dish-bottom">
          {item.status==='draft'?<span className={'badge '+state}>{t('草稿','Draft')} · {badge}</span>:<span className="badge saved">{t('已入库','Saved')}</span>}
          <Link aria-label={t('编辑','Edit ')+nameOf(item,t)} to={'/dish/'+item.id}><Pencil size={16}/></Link>
          <button aria-label={t('删除','Delete ')+nameOf(item,t)} className="trash" onClick={()=>remove(item)}><Trash2 size={17}/></button>
        </div>
        <PublishAction dish={item} t={t} control={published}/>
      </article>
    })}</div>
    {!items.length&&<div className="empty panel"><Search/>{t('当前没有符合条件的菜品','No dishes match these filters')}
      <button className="secondary" onClick={()=>setParams({})}>{t('查看全部菜品','Show all dishes')}</button></div>}
  </>
}

export function MyStore({data,t,start,setData,notice,reset}:Manage&{reset:()=>void}){
  const store=data.store
  const name=nameOf(store,t)
  const fields=sections.flat()
  const filled=fields.filter(k=>store[k].trim()).length
  const details=(rows:[string,string][])=> <dl>{rows.map(([label,value])=>
    <div key={label}><dt>{label}</dt><dd>{value||<span className="muted">{t('待补充','Not provided')}</span>}</dd></div>)}</dl>
  return <>
    <div className="page-title"><div><h1>{t('我的门店','My store')}</h1></div></div>
    <div className="store-grid">
      <div>
        <section className="panel store-identity">
          <img src={media(store.input.photo||'/images/jade.webp')} alt=""/>
          <div><h2>{name}</h2><p>{t(store.nameEn,store.nameZh)}</p>
          <small>{store.confirmed?t('商家已核对','Reviewed by merchant'):t('示例门店','Demo store')} · {t('已填','Filled')} {filled}/{fields.length}</small></div>
        </section>
        <section className="panel store-section">
          <div className="section-head"><h2><Store/>{t('基本资料','Store details')}</h2>
            <button onClick={()=>start('store')}><Pencil size={16}/>{t('编辑','Edit')}</button></div>
          {details([[t('地址','Address'),store.address],[t('联系电话','Phone'),store.phone],[t('菜系','Cuisine'),store.cuisine],[t('营业时间','Hours'),store.hours],[t('人均消费','Average spend'),store.spend?'¥'+store.spend:'']])}
          <button className="primary" onClick={()=>start('store')}>{data.storeDraft?t('继续填写门店草稿','Resume store draft'):t('引导式录入','Guided setup')}<ArrowRight size={17}/></button>
          {data.storeDraft&&<button className="ghost" onClick={()=>{
            if(confirm(t('确定放弃此次门店修改？','Discard your store edits?'))){setData({...data,storeDraft:undefined});notice(t('已放弃草稿','Draft discarded'))}
          }}>{t('放弃草稿','Discard draft')}</button>}
        </section>
      </div>
      <div>
        <section className="panel store-section">
          <div className="section-head"><h2><ShieldQuestion/>{t('饮食认证与厨房','Certification & kitchen')}</h2></div>
          {details([[t('饮食认证','Certification'),store.certification],[t('凭据','Evidence'),store.evidence],[t('后厨操作','Kitchen practices'),store.kitchen]])}
          <p className="note">{t('认证资料待核实。门店填报的信息仅供记录。','Certification pending verification. Store claims are recorded for reference only.')}</p>
        </section>
        <StoreSettings {...{data,t,setData,reset}}/>
      </div>
    </div>
  </>
}

export function StoreSettings({data,t,setData,reset,standalone}:Pick<Manage,'data'|'t'|'setData'> & {reset:()=>void; standalone?:boolean}){
  const Heading = standalone ? 'h1' : 'h2'
  return <section className="panel store-section settings">
    <div className="section-head"><Heading><Settings2/>{t('设置','Settings')}</Heading></div>
    <div><Globe2 size={18}/>{t('界面语言','Language')}
      <select aria-label={t('界面语言','Language')} value={data.lang} onChange={e=>setData({...data,lang:e.target.value==='en'?'en':'zh'})}>
        <option value="zh">简体中文</option><option value="en">English</option>
      </select>
    </div>
    <button onClick={reset}><RotateCcw size={18}/>{t('重置演示数据','Reset demo data')}<ChevronRight size={17}/></button>
    <p className="muted">{t('仅保存在此浏览器。重置会清除本机录入的菜品、素材和门店资料。','Stored in this browser only. Reset removes all your dishes, media and store details here.')}</p>
  </section>
}
