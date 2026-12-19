import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowUp, Camera, Check, LoaderCircle, Mic, Sparkles, Square, X } from 'lucide-react'
import { Dropdown } from './WorkspaceHeader'
import { analysisMessage } from './ai/Analysis'
import type { AssistantReply } from './ai/assistant'
import { useComposerAnalysis, type Task } from './ai/composerAnalysis'
import { aiEnabled } from './ai/enabled'
import type { Kind, Mode, T } from './model'
import { useDictation } from './useDictation'
import './composer.css'

type Props = {
  t:T
  raw:string
  setRaw:Dispatch<SetStateAction<string>>
  reply:(result:AssistantReply,text:string)=>void
  manual:(mode:Mode,kind?:Kind)=>void
}

export function Composer({t,raw,setRaw,reply,manual}:Props) {
  const [task,setTask]=useState<Task>('auto')
  const [photo,setPhoto]=useState('')
  const [reading,setReading]=useState(false)
  const [invalid,setInvalid]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const names={
    auto:t('自动识别任务','Auto-detect task'),
    dish:t('添加菜品','Add dish'),
    menu:t('导入菜单','Import menu'),
    store:t('完善门店','Set up store'),
  }
  const example=t('加一道虾饺，28元一份','Add shrimp dumplings for ¥28 per serving')
  const placeholder={
    auto:t(`试试说“${example}”`,`Try “${example}”`),
    dish:t('例如「新增一份鲜虾肠粉，18 元，配料有鲜虾和米浆」','Try “Add shrimp rice rolls for ¥18 with fresh shrimp and rice batter”'),
    menu:t('上传菜单照片，或直接粘贴菜单内容','Upload a menu photo or paste your menu here'),
    store:t('例如「营业时间改为每天上午 8 点到晚上 9 点」','Try “Change opening hours to 8 am–9 pm every day”'),
  }[task]
  const kind=task==='auto'?undefined:task
  const ai=useComposerAnalysis(t,task,raw,reply)
  const voice=useDictation(t,text=>setRaw(before=>[before,text].filter(Boolean).join(' ')))
  const {loading,error}=ai
  const recording=voice.state!=='idle'
  const canComplete=task==='auto'&&!raw&&!photo&&!reading&&!recording&&!loading
  const action=loading?t('正在整理…','Drafting…'):error?t('重试','Retry'):t('生成草稿','Generate draft')
  const disabled=loading||reading||recording||(!raw.trim()&&!photo)

  useLayoutEffect(()=>{
    const el=input.current!
    function resize() {
      el.style.height='auto'
      el.style.height=el.scrollHeight+'px'
    }
    resize()
    let width=el.clientWidth
    const observer=new ResizeObserver(()=>{
      if (width===el.clientWidth) return
      width=el.clientWidth
      resize()
    })
    observer.observe(el.parentElement!)
    return ()=>observer.disconnect()
  },[raw,placeholder])

  function clear() {
    ai.cancel()
    voice.clear()
    setInvalid(false)
  }
  function readImage(image:File) {
    clear()
    if (!image.size||image.size>12*1024*1024||!image.type.startsWith('image/')) return setInvalid(true)
    setReading(true)
    const reader=new FileReader()
    reader.onerror=()=>{setInvalid(true);setReading(false)}
    reader.onload=async()=>{
      const img=new Image()
      img.src=String(reader.result)
      try {
        await img.decode()
        setPhoto(img.src)
      } catch {setInvalid(true)}
      finally {setReading(false)}
    }
    reader.readAsDataURL(image)
  }
  function submit() {
    if (disabled) return
    if (!aiEnabled) return manual('text',kind)
    clear()
    ai.run(photo)
  }

  return (
    <form className="composer" onSubmit={event=>{event.preventDefault();submit()}}>
      <label className="composer-heading" htmlFor="merchant-task">
        <Sparkles size={22}/>{t('AI 商家助手','AI merchant assistant')}
      </label>
      <textarea ref={input} id="merchant-task" rows={1} value={raw} readOnly={loading}
        aria-label={t('输入商家任务','Enter a task')} placeholder={placeholder}
        aria-keyshortcuts={canComplete?'Tab':undefined}
        onChange={event=>{clear();setRaw(event.target.value)}}
        onKeyDown={event=>{
          if (event.nativeEvent.isComposing||event.keyCode===229||event.shiftKey) return
          if (event.key==='Tab'&&canComplete&&!event.ctrlKey&&!event.altKey&&!event.metaKey) {
            event.preventDefault()
            clear()
            setRaw(example)
          } else if (event.key==='Enter') {
            event.preventDefault()
            if (!event.repeat) submit()
          }
        }}/>
      {photo&&<div className="composer-preview">
        <img src={photo} alt={t('图片预览','Image preview')}/>
        <button type="button" disabled={loading||reading} aria-label={t('移除图片','Remove image')}
          onClick={()=>{clear();setPhoto('')}}><X size={14}/></button>
      </div>}
      <div className="composer-toolbar">
        <input hidden type="file" accept="image/*" ref={file} onChange={event=>{
          const image=event.target.files?.[0]
          event.target.value=''
          if (image) readImage(image)
        }}/>
        <div className="composer-media">
          <button type="button" aria-haspopup="dialog" disabled={loading||reading||recording}
            title={aiEnabled?t('按住 Shift 点击，直接从本地选图','Shift-click to choose an image directly'):undefined}
            onClick={event=>{
              if (aiEnabled&&event.shiftKey) file.current?.click()
              else manual('photo')
            }}>
            <Camera size={19}/>{t('上传图片','Upload image')}
          </button>
          <button type="button" disabled={loading||reading||voice.state==='stopping'} aria-pressed={recording}
            title={!recording&&aiEnabled&&voice.supported?t('按住 Shift 点击，直接语音转文字','Shift-click to dictate directly'):undefined}
            aria-haspopup={recording?undefined:'dialog'} onClick={event=>{
              if (recording) return voice.toggle()
              if (aiEnabled&&voice.supported&&event.shiftKey) {
                clear()
                voice.toggle()
              } else manual('audio')
            }}>
            {recording?<Square size={16} fill="currentColor"/>:<Mic size={19}/>}
            {voice.state==='stopping'?t('识别中…','Transcribing…'):recording?t('录音中 · 停止','Stop recording'):t('语音输入','Voice input')}
          </button>
        </div>
        <div className="composer-actions">
          <Dropdown label={names[task]} trigger={names[task]}>
            {(Object.keys(names) as Task[]).map(key=><button key={key} type="button" aria-pressed={task===key}
              disabled={loading} onClick={()=>{clear();setTask(key);input.current?.focus()}}>
              {names[key]}{task===key&&<Check size={16}/>}
            </button>)}
          </Dropdown>
          {loading&&<button type="button" className="composer-cancel" aria-label={t('取消请求','Cancel request')} onClick={clear}><X size={18}/></button>}
          <button type="submit" disabled={disabled} aria-busy={loading} aria-label={action} title={action}>
            {loading?<LoaderCircle className="ai-spin" size={22}/>:<ArrowUp size={24}/>}
          </button>
        </div>
      </div>
      {(invalid||voice.message||error)&&<p role="alert">
        {invalid?t('请选择不超过 12 MB 的有效图片。','Choose a valid image up to 12 MB.'):voice.message||analysisMessage(error,t)}
        {error&&!photo&&<button type="button" onClick={()=>manual('text',kind)}>{t('手动填写','Enter manually')}</button>}
      </p>}
    </form>
  )
}
