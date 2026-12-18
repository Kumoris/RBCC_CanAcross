import { aiEnabled } from './ai/enabled'
import {media} from './media'
import {useEffect,useRef,useState} from 'react'
import { Camera, Mic, Type, ImagePlus, Square, X, AudioLines, Sparkles, ScanLine, CircleAlert, ZoomIn } from 'lucide-react'
import type {CaptureProps,Input,Kind,Mode,T} from './model'
import { storefrontPhoto } from './storeFlow'
import './capture.css'

function example(kind: Kind, mode:Mode, t:T):Input {
  const photo = {dish:'/images/rolls.webp',menu:'/images/menu.svg',store:storefrontPhoto}[kind]
  const text = {
    dish:t('鲜虾肠粉，每份十五元，主要用鲜虾和米浆，淋上酱油。','Shrimp rice rolls, ¥15 per serving. Fresh shrimp, rice batter and soy sauce.'),
    menu:t('鲜虾肠粉 15\n叉烧包 12\n姜汁豆花 10\n虾饺皇','Shrimp Rice Rolls 15\nBBQ Pork Buns 12\nGinger Tofu Pudding 10\nShrimp Dumplings'),
    store:t('我们是榕记点心，在广州荔湾区，卖早茶、点心和肠粉。早上七点开门，晚上九点关门，人均四十元。','Rong Ji Dim Sum in Liwan, Guangzhou. Morning tea, dim sum and rice rolls, 7 am to 9 pm. ¥40 per person.'),
  }[kind]
  return {demo:true,photo, text:mode==='photo'?undefined:text,
    audio:mode==='audio'?'/audio/'+kind+'-'+t('zh','en')+'.wav':undefined}
}

export function Capture({t,kind,value,onChange,onDemo,initialMode,photoAction,textAction,onModeChange,hideSample}:CaptureProps) {
  const storeIntro = kind==='store' && value.demo && (value.audio||value.text)
  const [mode,setMode]=useState<Mode>(initialMode || (value.photo&&!storeIntro?'photo':value.audio?'audio':value.text?'text':'photo'))
  const [state,setState]=useState<'idle'|'asking'|'recording'|'camera'|'loading'>('idle')
  const [seconds,setSeconds]=useState(0)
  const [failure,setFailure]=useState<'photo'|'audio'|'file'|''>('')
  const file=useRef<HTMLInputElement>(null),video=useRef<HTMLVideoElement>(null)
  const autoMenu = kind==='menu' && aiEnabled
  const analyzeSelection = useRef(autoMenu)
  const viewer = useRef<HTMLDialogElement>(null)
  const [zoomed,setZoomed] = useState(false)
  function choosePhoto(analyze:boolean) {
    analyzeSelection.current = analyze
    file.current?.click()
  }
  const stream=useRef<MediaStream|null>(null), recorder=useRef<MediaRecorder|null>(null)
  const stamp=useRef(0)
  const refs=useRef({onChange,value})
  refs.current={onChange,value}
  function update(patch:Input, analyze = false) {
    const current=refs.current.value
    const previous=current.demo ? {} : current
    refs.current.onChange({...previous,...patch,demo:false},analyze)
  }
  function release() {
    stream.current?.getTracks().forEach(track=>track.stop())
    stream.current=null
    recorder.current=null
  }
  function cancel() {stamp.current++; release();setState('idle');setFailure('')}
  useEffect(()=>()=>{stamp.current++;release()},[])
  useEffect(()=>{
    if(state==='camera'&&video.current) video.current.srcObject=stream.current
    if(state!=='recording') return
    const timer=setInterval(()=>setSeconds(s=>s+1),1000)
    return ()=>clearInterval(timer)
  },[state])
  useEffect(()=>{ if(seconds>=90 && state==='recording') endRecording() },[seconds,state])

  function read(blob:Blob,type:'photo'|'audio',analyze=false) {
    const ticket=++stamp.current
    setFailure('')
    if (!blob.size || blob.size>12*1024*1024 || !blob.type.startsWith(type==='photo'?'image/':'audio/')) {
      setState('idle');setFailure('file');return
    }
    setState('loading')
    const reader=new FileReader()
    const fail=()=>{if(ticket===stamp.current){setState('idle');setFailure('file')}}
    reader.onerror=fail
    reader.onload=()=>{
      if(ticket!==stamp.current) return
      const url=String(reader.result)
      const save=()=>{if(ticket===stamp.current){update({[type]:url},analyze);setState('idle')}}
      if(type==='photo'){
        const image=new Image()
        image.onload=save;image.onerror=fail;image.src=url
      }else save()
    }
    reader.readAsDataURL(blob)
  }
  async function start(type:'photo'|'audio'){
    cancel()
    const ticket=stamp.current
    setState('asking')
    try{
      const source=await navigator.mediaDevices.getUserMedia(type==='photo'?{video:{facingMode:{ideal:'environment'}}}:{audio:true})
      if(ticket!==stamp.current){source.getTracks().forEach(track=>track.stop());return}
      stream.current=source
      if(type==='photo'){setState('camera');return}
      const rec=new MediaRecorder(source)
      const chunks:Blob[]=[]
      recorder.current=rec
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      rec.onstop=()=>{
        if(stamp.current!==ticket)return
        release()
        read(new Blob(chunks,{type:rec.mimeType||chunks[0]?.type||'audio/webm'}),'audio')
      }
      rec.onerror=()=>{if(stamp.current===ticket){cancel();setFailure(type)}}
      rec.start()
      setSeconds(0);setState('recording')
    }catch{if(ticket===stamp.current){cancel();setFailure(type)}}
  }
  function endRecording() {
    if(recorder.current?.state==='recording'){setState('loading'); recorder.current.stop()}
  }
  function snap(){
    const el=video.current
    if(!el?.videoWidth)return
    const canvas=document.createElement('canvas')
    canvas.width=el.videoWidth;canvas.height=el.videoHeight
    canvas.getContext('2d')!.drawImage(el,0,0)
    const photo=canvas.toDataURL('image/jpeg',.9)
    cancel();update({photo},autoMenu)
  }
  const photoButton=t('拍照','Camera'),audioButton=t('语音','Voice'),textButton=t('文字','Text')
  const tabs=[[Camera,'photo',photoButton],[Mic,'audio',audioButton],[Type,'text',textButton]] as const
  const name={dish:t('鲜虾肠粉','Shrimp rolls'),menu:t('早茶菜单','Dim sum menu'),store:t('榕记点心','Rong Ji')}[kind]
  const demo=example(kind,mode,t)
  const canZoom=kind==='menu'||kind==='store'
  const previewLabel=kind==='menu'?t('菜单原图','Original menu'):t('门店原图','Store photo')
  const own=!value.demo&&Boolean(value.photo||value.text?.trim()||value.audio)
  const placeholder={dish:t('介绍菜名、价格和配料…','Enter the dish name, price and ingredients…'),menu:t('每行一道菜，例如：虾饺 18','One dish per line, e.g. Shrimp dumplings 18'),store:t('介绍店名、地址、菜系和营业时间…','Describe the store, address, cuisine and hours…')}[kind]
  return <div className="capture">
    <div className="cap-tabs">{tabs.map(([Icon,m,label])=><button type="button" key={m} aria-pressed={mode===m}
      onClick={()=>{if(mode!==m){cancel();onModeChange?.();setMode(m)}}}><Icon size={17}/>{label}</button>)}</div>
    {mode==='photo'&&<>
      <input hidden ref={file} aria-label={t('上传图片','Upload image')} type="file" accept="image/*" onChange={e=>{
        const blob=e.target.files?.[0]; if(blob)read(blob,'photo',analyzeSelection.current)
        analyzeSelection.current=autoMenu
        e.target.value=''
      }}/>
      {state==='camera'?<div className="cap-preview"><video muted autoPlay playsInline ref={video}/></div>:
        value.photo?<div className="cap-preview"><img src={media(value.photo)} alt={value.photo===storefrontPhoto?t('榕记点心门头与营业时间牌','Rong Ji Dim Sum storefront and hours sign'):t('原始图片','Source photo')}/>
          {canZoom && <button type="button" className="cap-zoom" onClick={()=>{setZoomed(false);viewer.current?.showModal()}}>
            <ZoomIn size={16}/>{t('查看原图',kind==='store'?'View photo':'View menu')}</button>}
          <button className="cap-clear" aria-label={t('移除图片','Remove image')} onClick={()=>update({photo:undefined})}><X size={16}/></button></div>
        :<button type="button" className="cap-empty" onClick={()=>choosePhoto(autoMenu)} disabled={state!=='idle'}>
          <ImagePlus size={32} strokeWidth={1.6}/><strong>{autoMenu ? t('上传菜单并识别','Upload & read menu') : t('点击选择图片','Choose an image')}</strong>
          <small>{autoMenu ? t('自动发送至云端 AI · 最大 12 MB','Sent to cloud AI · Up to 12 MB') : t('本机图片，最大 12 MB','Local image, up to 12 MB')}</small>
        </button>}
      {canZoom && value.photo && <dialog className="cap-viewer" ref={viewer} aria-label={previewLabel}>
        <div><button type="button" onClick={()=>setZoomed(!zoomed)}><ZoomIn size={17}/>{zoomed?t('适应窗口','Fit to screen'):t('放大','Zoom in')}</button>
          <button type="button" onClick={()=>viewer.current?.close()}><X size={18}/>{t('关闭','Close')}</button></div>
        <section><img className={zoomed?'large':''} src={media(value.photo)} alt={previewLabel}/></section>
      </dialog>}
      <div className="cap-commands">
        {state==='camera'?<><button className="primary" onClick={snap}><ScanLine size={17}/>{autoMenu ? t('拍摄并识别','Capture & read') : t('拍摄','Take photo')}</button>
        <button className="secondary" onClick={cancel}>{t('取消','Cancel')}</button></>:
        state==='idle'&&<><button className="secondary" onClick={()=>start('photo')}><Camera size={17}/>{t('打开相机','Open camera')}</button>
        <button className="secondary" onClick={()=>choosePhoto(false)}><ImagePlus size={17}/>{autoMenu ? t('仅本机选图','Local photo only') : t('本地图片','Upload')}</button></>}
      </div>
    </>}
    {mode==='audio'&&<div className="cap-audio">
      <AudioLines size={36} strokeWidth={1.4}/>
      {state==='recording'?<button className="primary" onClick={endRecording}><Square fill="currentColor" size={14}/>{t('停止录音','Stop')} {seconds}s / 90s</button>:
        state==='idle'&&<button className="secondary" onClick={()=>start('audio')}><Mic size={17}/>{value.audio?t('重新录音','Record again'):t('开始录音','Start recording')}</button>}
      {value.audio&&<><audio src={media(value.audio)} controls/><button className="ghost" onClick={()=>update({audio:undefined})}>{t('移除录音','Remove audio')}</button></>}
      {value.audio&&value.text&&<p>{value.text}</p>}
    </div>}
    {mode==='text'&&<textarea rows={5} aria-label={textButton} value={value.text||''} placeholder={placeholder} onChange={e=>update({text:e.target.value})}/>}
    {state==='asking'&&<button className="ghost" onClick={cancel}>{t('等待设备权限 · 点击取消','Waiting for permission · Cancel')}</button>}
    {state==='loading'&&<p>{t('正在读取…','Loading…')}</p>}
    {failure&&<p className="cap-error" role="alert"><CircleAlert size={17}/>{failure==='file'?t('请使用可读的图片或录音，大小不超过 12 MB。','Use a valid image or audio recording up to 12 MB.'):
    failure==='photo'?t('无法打开相机，请检查权限或从本地选择图片。','Camera unavailable. Check permissions or choose an image.'):
    t('无法录音，请检查麦克风权限或切换至文字输入。','Microphone unavailable. Check permissions or switch to text.')}</p>}
    {autoMenu && state==='camera' && <p className="cap-help">{t('拍摄后照片将发送至云端 AI 识别菜名和价格。','The captured menu will be sent to cloud AI to read names and prices.')}</p>}
    {textAction && mode==='text' && !value.demo ? textAction :
      photoAction && mode==='photo' && state==='idle' && !value.demo ? photoAction :
      <p className="cap-help">{value.demo?t('AI 模拟演示 · 仅使用预置样例','Simulated AI · Preset example only'):t('素材保存在本机，实际内容请手动填写。','Saved on this device. Enter the details manually.')}</p>}
    {!hideSample && <div className="cap-example">
      <img src={media(demo.photo)} alt=""/><div><b><Sparkles size={14}/>{t('AI 模拟演示','Simulated AI')}</b><span>{name} · {tabs.find(tab=>tab[1]===mode)?.[2]}</span></div>
      <button type="button" className="secondary" disabled={state!=='idle'} onClick={()=>{
        if(own && kind==='dish' && !window.confirm(t('切换至预置演示将替换当前录入的素材，继续吗？','Replace the current source with a preset example?')))return
        setFailure('');onDemo(demo)
      }}>{t('试用样例','Try sample')}</button>
    </div>}
  </div>
}
