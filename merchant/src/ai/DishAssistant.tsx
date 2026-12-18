import { useEffect } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import type { Dish, T } from '../model'
import { analysisPath, applyAnalysis, applyReply, parseAnalysis } from './dishAnalysis'
import { assistantPath } from './assistant'
import { applyDishText, parseDishText } from './dishText'
import { AnalysisButton, useAnalysis } from './Analysis'

type Props = { dish:Dish; t:T; onChange:(next:Dish)=>void }

export function AnalyzeDishText({dish,t,onChange}:Props) {
  const text=dish.input.text
  const ai=useAnalysis(t,assistantPath,parseDishText,(result,source)=>{
    if (source.text!==dish.input.text) return
    onChange(applyDishText(dish,result))
    requestAnimationFrame(()=>{
      document.querySelector('.de-basic')?.scrollIntoView({behavior:'smooth',block:'nearest'})
    })
  },'dishText')
  useEffect(ai.cancel,[text,ai.cancel])
  if (dish.textReview) {
    const count=Object.keys(dish.textReview.filled).length
    return <p className="ai-done" role="status"><CheckCircle2 size={16}/>
      {count ? t('已填入 '+count+' 项，修改描述后可重新分析。','Filled in '+count+' fields. Edit the description to analyze again.')
        : t('已保留原有内容，没有新的空项可填。','Kept your existing entries. No new fields to fill.')}</p>
  }
  return <AnalysisButton t={t} ai={ai} source={{text}} label={t('AI 智能分析','Analyze with AI')}
    working={t('正在分析菜品描述…','Analyzing dish description…')}
    help={t('从文字中提取菜名、价格和配料，填入草稿供您核对。','Extract the dish name, price and ingredients into a draft for review.')}/>
}

export function AnalyzePhoto({dish,t,onChange}:Props) {
  const photo = dish.input.photo
  const ai = useAnalysis(t,analysisPath,parseAnalysis,(result,source)=>{
    if (source.photo !== dish.input.photo) return
    onChange(applyAnalysis(dish,result,t))
    requestAnimationFrame(()=>{
      document.querySelector('.de-guide')?.scrollIntoView({behavior:'smooth',block:'center'})
    })
  })
  useEffect(ai.cancel,[photo,ai.cancel])
  if (dish.photoReview) return <p className="ai-done"><CheckCircle2 size={16}/>
    {t('AI 分析完成，请核对建议并填写价格。','AI analysis complete. Review the suggestions and enter the price.')}</p>
  return <AnalysisButton t={t} ai={ai} source={{photo}} label={t('AI 智能分析','Analyze with AI')}/>
}

export function PhotoQuestion({dish,t,onChange,label,focus}:Props & {label:string;focus:()=>void}) {
  const review = dish.photoReview!
  const {question, state, reply} = review
  const target = dish.details[question.field]
  const filled = target?.value.trim() || target?.status === 'conflict' || target?.status === 'confirmed'
  const change = (patch:Partial<typeof review>)=>onChange({...dish, status:'draft', photoReview:{...review,...patch}})
  return <div className="ai-question" aria-live="polite">
    <div className="ai-kicker">{t('AI 追问','AI follow-up')} · {label}</div>
    {filled ? <>
      <p className="de-question">{target?.status === 'confirmed' ? t('商家已确认','Confirmed by merchant')
        : state === 'applied' ? t('已填入回答，请核对。','Reply added. Please review.')
        : t('已保留原有记录。','Your existing entry has been kept.')}</p>
      <p className="ai-answer">{target?.value}</p>
      <button type="button" className="de-link" onClick={focus}>{t('查看', 'Review ')}{label} →</button>
    </> : state === 'skipped' ? <>
      <p>{t('已保留为待核实。','Left for review.')}</p>
      <button type="button" className="de-link" onClick={()=>change({state:'asking'})}>{t('继续回答','Resume question')}</button>
    </> : <>
      <label className="de-question" htmlFor="ai-reply">{t(question.questionZh,question.questionEn)}</label>
      <textarea id="ai-reply" value={reply} maxLength={300} rows={2}
        placeholder={t('填写后厨实际使用的材料或做法…','Enter what your kitchen uses or does…')}
        onChange={e=>change({reply:e.target.value,state:'asking'})}/>
      <div className="ai-actions">
        <button type="button" className="primary" disabled={!reply.trim()} onClick={()=>{
          onChange(applyReply(dish))
          requestAnimationFrame(focus)
        }}>{t('应用回答','Apply reply')}<ArrowRight size={16}/></button>
        <button type="button" className="de-link" onClick={()=>change({state:'skipped'})}>{t('稍后核实','Skip for now')}</button>
      </div>
      <p className="cap-help">{t('回答原文只填入本地草稿，确认前可修改。','Your exact words go into this local draft. Edit before confirming.')}</p>
    </>}
  </div>
}
