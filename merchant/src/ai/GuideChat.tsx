import { useEffect, useRef } from 'react'
import { ArrowUp, Check, ChevronRight, CircleAlert, Image, LoaderCircle, Sparkles, Square } from 'lucide-react'
import type { Store, StoreQuestion, StoreTurn, T } from '../model'
import { type StoreField, reviewStep } from '../storeFlow'
import { agentPlan, session } from './storeAgent'
import { analysisMessage } from './Analysis'
import { maxStoreText } from './importAnalysis'
import './guideChat.css'

type Props = {
  store:Store
  t:T
  labels:Record<StoreField,string>
  loading:boolean
  reading:boolean
  error:string
  onDraft:(text:string)=>void
  onSend:()=>void
  onSkip:()=>void
  onStop:()=>void
  onResume:()=>void
  onLocate:(key:StoreField)=>void
}

export function GuideChat({store,t,labels,loading,reading,error,onDraft,onSend,onSkip,onStop,onResume,onLocate}:Props) {
  const {turns,draft,skipped} = session(store)
  const {question,conflict,canSkip} = agentPlan(store)
  const review = store.step===reviewStep
  const log = useRef<HTMLDivElement>(null)
  const busy = loading || reading
  const blocked = !!conflict || review
  const ready = draft.trim().length>0 && !busy && !blocked
  const say = (q:StoreQuestion)=>t(q.questionZh,q.questionEn)
  const last = turns.at(-1)
  useEffect(()=>{
    const el=log.current
    if (el) el.scrollTop=el.scrollHeight
  },[last,busy,question?.field,conflict,review,error,t('zh','en')])

  function action(turn:StoreTurn) {
    if (turn.source==='skip') return t('稍后再填','Fill in later')
    if (turn.source==='photo') return <><Image size={16}/>{t('识别门店照片','Read store photo')}</>
    return turn.text
  }
  const heading = conflict ? t('请核对「'+labels[conflict]+'」的两种说法。','Please check the two values for '+labels[conflict].toLowerCase()+'.')
    : review ? t('请核对门店资料，确认后再保存。','Review the draft before confirming and saving.')
    : question ? say(question) : t('资料已整理好，还有哪里需要改？','Your draft is ready. Would you like to change anything?')
  return <section className="panel sa-chat" aria-label={t('AI 对话引导','Guided AI chat')}>
    <header>
      <span className="sa-mark"><Sparkles size={22}/></span>
      <div><h2>{t('AI 门店助手','AI store assistant')}</h2>
        <p>{t('边聊边填，最后由您确认','I’ll fill in your draft as we chat. You approve it.')}</p></div>
    </header>
    <div className="sa-log" ref={log} role="log" aria-label={t('引导记录','Setup conversation')}>
      {turns.map((turn,i)=><div className="sa-turn" key={i}>
        {turn.asked && <p className="sa-asked">{say(turn.asked)}</p>}
        <p className="sa-user">{action(turn)}</p>
        {turn.updated.length>0 && <div className="sa-updates">
          <Check size={15}/>{t('已填入','Filled in')}
          {turn.updated.map(k=><button type="button" key={k} onClick={()=>onLocate(k)}>{labels[k]}</button>)}
        </div>}
        {!!turn.conflicts.length && <p className="sa-record">{t('发现不同的内容，已保留原值供核对。','Different details found. I kept your original for review.')}</p>}
        {turn.source==='message' && !turn.updated.length && !turn.conflicts.length &&
          <p className="sa-record">{t('本轮没有改动草稿。','No changes to the draft this time.')}</p>}
      </div>)}
      {loading && <p className="sa-user">{draft}</p>}
      {busy ? <div className="sa-working" role="status"><LoaderCircle className="ai-spin" size={18}/>
        {reading?t('正在读取门店素材…','Reading your material…'):t('正在整理回答，核对草稿…','Checking your answer against the draft…')}</div> :
        <div className="sg-question sa-question">
          <Sparkles size={18}/>
          <div>
            <h2>{heading}</h2>
            {conflict && <button className="sa-link" onClick={()=>onLocate(conflict)}>
              {t('查看不同内容','Compare values')}<ChevronRight size={15}/></button>}
            {!conflict && !review && canSkip &&
              <button type="button" disabled={!!draft.trim()} onClick={onSkip} className="sa-skip">
                {t('稍后补充','Skip for now')}<ChevronRight size={15}/></button>}
            {review && !!skipped.length && <p>{t('暂缓填写','Deferred')} · {skipped.map(k=>labels[k]).join(t('、',', '))}</p>}
          </div>
        </div>}
    </div>
    <div className="sa-compose">
      {error && <p role="alert" className="sa-error"><CircleAlert size={16}/>{analysisMessage(error,t)}</p>}
      {review ? <button className="secondary sa-resume" onClick={onResume}>{t('继续对话修改','Continue editing in chat')}</button> :
      <form className="sa-entry" onSubmit={e=>{e.preventDefault();if(ready)onSend()}}>
        <textarea aria-label={t('回复门店助手','Reply to store assistant')} rows={2}
          value={draft} maxLength={maxStoreText} readOnly={busy} disabled={blocked}
          placeholder={conflict?t('请先核对不同的内容','Resolve the difference first'):
            turns.length?t('可以一次补充多项，也可以纠正之前的回答…','Add more details or correct an earlier answer…'):
            t('例如，我们是南巷小馆，主打粤菜，人均 60 元。','Try “We’re South Lane Kitchen. We serve Cantonese food, ¥60 per guest.”')}
          onChange={e=>onDraft(e.target.value)}
          onKeyDown={e=>{
            if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if(ready)onSend()
            }
          }}/>
        {busy ? <button type="button" key="stop" className="sa-stop" onClick={onStop} aria-label={t('停止处理','Stop')}>
          <Square size={16} fill="currentColor"/></button> :
          <button type="submit" key="send" className="sa-send" disabled={!ready} aria-label={t('发送回答','Send reply')}><ArrowUp size={22}/></button>}
      </form>}
    </div>
  </section>
}
