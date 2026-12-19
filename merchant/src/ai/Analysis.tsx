import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import type { T } from '../model'
import { imageLimit } from './dishAnalysis'
import { maxStoreText, menuPath, storePath } from './importAnalysis'
import { assistantPath, type Turn } from './assistant'
import { agentPath, type AgentContext } from './storeAgent'

const messages:Record<string, [string,string]> = {
  signIn:['请先在「菜单」页登录商家，再使用 AI。','Sign in on the Menu page to use AI.'],
  noKey:['AI 服务尚未配置，请先手动填写。','AI analysis is not set up yet. Enter the details manually.'],
  auth:['AI 服务验证失败，请检查密钥配置。','AI authentication failed. Check the API key settings.'],
  balance:['AI 服务余额不足，请充值或手动填写。','Insufficient AI credits. Top up or enter details manually.'],
  busy:['服务繁忙，请稍后重试。','Service busy. Try again shortly.'],
  timeout:['分析超时，请重试或手动填写。','Analysis timed out. Retry or enter details manually.'],
  invalid:['AI 返回的内容不完整，请重试或手动填写。','Incomplete results. Retry or enter details manually.'],
  text:['请输入不超过 4000 字的门店介绍。','Enter a store description of up to 4,000 characters.'],
  message:['请将消息控制在 4000 字以内。','Use up to 4,000 characters per message.'],
  history:['对话已达长度上限，请先核对当前草稿，或从首页开始新任务。','This conversation is full. Review the draft or start a new task from Home.'],
  notMenu:['未读到菜名，请换一张清晰、正对餐牌的照片。','No dishes found. Try a sharper, straight-on menu photo.'],
  longMenu:['菜单内容过多，请分区拍摄，每次核对一张。','Too many items. Photograph and review one section at a time.'],
  notStore:['未读到门店信息，请补充店名、地址或营业时间。','No store details found. Include a name, address or opening hours.'],
  photo:['图片无法处理，请换一张清晰的照片。','Could not read this image. Choose a clear photo.'],
  notDish:['未识别出菜品，请拍摄一道清晰的菜。','No clear dish found. Try a close-up of a single dish.'],
  dishText:['请描述一道菜的名称、价格或配料。多道菜请使用「导入菜单」。','Describe one dish, its price or ingredients. Use Import menu for multiple dishes.'],
  upstream:['暂时无法连接 AI 服务，请检查网络后重试。','Cannot reach the AI service. Check your connection and retry.'],
}

// Re-encode only the visible pixels. Keep the merchant's original local image.
async function compress(source:string, maxSide:number) {
  const img = new Image()
  img.src = source
  await img.decode()
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const photo = canvas.toDataURL('image/jpeg',0.9)
  return photo.length > imageLimit ? canvas.toDataURL('image/jpeg',0.74) : photo
}

export const analysisMessage = (key:string,t:T)=>t(...(messages[key] ?? messages.upstream))

type Source = {photo?:string; text?:string; history?:Turn[]; context?:AgentContext}

export function useAnalysis<Result>(
  t:T, path:string, parse:(data:unknown)=>Result|null,
  apply:(result:Result,source:Source)=>void,
  invalidResult='invalid',
) {
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const current = useRef<AbortController | null>(null)
  // A reply should merge into the latest draft, including edits made while waiting.
  const latest = useRef(apply)
  latest.current = apply
  const cancel = useCallback(()=>{
    current.current?.abort()
    current.current = null
    setError('')
    setLoading(false)
  },[])
  useEffect(()=>()=>{ current.current?.abort(); current.current = null },[])

  async function run(source:Source) {
    const text = source.text?.trim()
    if (current.current || (!source.photo && !text)) return
    if (text && text.length > maxStoreText) return setError(path===assistantPath||path===agentPath?'message':'text')
    const controller = new AbortController()
    current.current = controller
    setLoading(true)
    setError('')
    const timeout = path===menuPath ? 90_000 : path===assistantPath ? 60_000 : path===storePath||path===agentPath ? 45_000 : 30_000
    const timer = setTimeout(()=>controller.abort(),timeout)
    let failure = 'photo'
    try {
      const image = source.photo ? await compress(source.photo, path===menuPath ? 2400 : 1600) : undefined
      if (image && image.length > imageLimit) throw new Error()
      controller.signal.throwIfAborted()
      failure = 'upstream'
      const response = await fetch(path,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({image,text,history:source.history,context:source.context,lang:t('zh','en')}), signal:controller.signal,
      })
      const data = await response.json()
      if (!response.ok) {
        if (Object.hasOwn(messages,data?.error)) failure = data.error
        throw new Error()
      }
      const result = parse(data)
      if (!result) { failure = invalidResult; throw new Error() }
      controller.signal.throwIfAborted()
      if (current.current === controller) latest.current(result,source)
    } catch {
      if (current.current === controller) {
        const reason = controller.signal.aborted ? 'timeout' : failure
        setError(reason)
        return reason
      }
    } finally {
      clearTimeout(timer)
      if (current.current === controller) {
        current.current = null
        setLoading(false)
      }
    }
  }
  return {run,loading,error,cancel}
}

export function AnalysisButton({t,ai,source,label,working,help}:{
  t:T; ai:ReturnType<typeof useAnalysis>; source:Source; label:string; working?:string; help?:string
}) {
  return <div className="ai-input">
    <button type="button" onClick={()=>ai.run(source)} disabled={(!source.photo && !source.text?.trim()) || ai.loading}
      className="primary ai-analyze" aria-busy={ai.loading}>
      {ai.loading ? <LoaderCircle size={18} className="ai-spin"/> : <Sparkles size={18}/>}
      {ai.loading ? working ?? t('AI 正在识别…','Analyzing with AI…') : ai.error ? t('重新分析','Retry analysis') : label}
    </button>
    <p className="cap-help">{help ?? t('点击分析后，这张照片才会上传至云端 AI 服务。','This photo is sent to the cloud AI service only when you click Analyze.')}</p>
    {ai.error && <p role="alert" className="de-error">{t(...messages[ai.error])}</p>}
  </div>
}
