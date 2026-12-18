import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, ImageUp, ScanLine, ScrollText, CookingPot } from 'lucide-react'
import { samples } from './samples'
import { localized } from './scanTypes'

export function Frame({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return <div className="lens-frame">
    {children}
    <div className="lens-corners" aria-hidden="true"><i /><i /><i /><i /></div>
    {busy && <div className="lens-line" />}
  </div>
}

export function ScanUpload({ zh, pick, sample, error }: {
  zh: boolean; pick: (file: Blob) => void; sample: (s: typeof samples[number]) => void; error?: string
}) {
  const upload = useRef<HTMLInputElement>(null)
  const capture = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [drag, setDrag] = useState(false)
  const [camera, setCamera] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!camera) return
    let stream: MediaStream | undefined
    let active = true
    function stop() { stream?.getTracks().forEach(track => track.stop()) }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 } } })
      .then(value => {
        stream = value
        if (!active) return stop()
        video.current!.srcObject = stream
      }).catch(() => {
        if (active) { setCamera(false); setUnavailable(true) }
      })
    return () => { active = false; stop() }
  }, [camera])

  function take() {
    setUnavailable(false)
    if (!navigator.mediaDevices?.getUserMedia) {
      if (matchMedia('(pointer: coarse)').matches) capture.current?.click()
      else setUnavailable(true)
      return
    }
    setReady(false)
    setCamera(true)
  }
  function snap() {
    const el = video.current!
    const canvas = document.createElement('canvas')
    canvas.width = el.videoWidth
    canvas.height = el.videoHeight
    canvas.getContext('2d')!.drawImage(el, 0, 0)
    setCamera(false)
    canvas.toBlob(blob => blob ? pick(blob) : setUnavailable(true), 'image/jpeg', .95)
  }
  function select(input: HTMLInputElement) {
    if (input.files?.[0]) pick(input.files[0])
    input.value = ''
  }

  return <>
    <input hidden ref={upload} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => select(e.target)} />
    <input hidden ref={capture} type="file" accept="image/*" capture="environment" onChange={e => select(e.target)} />
    <div className={'lens-drop' + (drag ? ' dragging' : '')}
      onDragOver={e => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => {
        e.preventDefault()
        setDrag(false)
        if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0])
      }}>
      <Frame>
        {camera ? <video ref={video} muted autoPlay playsInline onLoadedData={() => setReady(true)} /> :
          <button className="lens-target" onClick={() => upload.current?.click()}>
            <span><ScanLine size={42} strokeWidth={1.75} /></span>
            <strong>{zh ? '点击或拖入菜单、美食照片' : 'Drop a photo here or tap to upload'}</strong>
            <small>JPEG, PNG, WebP · {zh ? '最大 20 MB' : 'Up to 20 MB'}</small>
          </button>}
        <div className="lens-actions">
          {camera ? <>
            <button className="lens-primary" disabled={!ready} onClick={snap}><Camera />{zh ? '拍摄' : 'Capture'}</button>
            <button onClick={() => setCamera(false)}>{zh ? '取消' : 'Cancel'}</button>
          </> : <>
            <button className="lens-primary" onClick={take}><Camera />{zh ? '拍照' : 'Take a Photo'}</button>
            <button onClick={() => upload.current?.click()}><ImageUp />{zh ? '上传图片' : 'Upload Image'}</button>
          </>}
        </div>
      </Frame>
    </div>
    {(error || unavailable) && <p role="alert">{error || (zh ? '相机不可用，请上传图片。' : 'Camera unavailable. Upload an image instead.')}</p>}
    <div className="lens-guide">
      <div><ScrollText /><div><h3>{zh ? '扫描菜单' : 'Scan a Menu'}</h3>
        <p>{zh ? '翻译菜名，了解潜在饮食冲突。' : 'Translate dishes and discover potential dietary conflicts.'}</p></div></div>
      <div><CookingPot /><div><h3>{zh ? '扫描菜品' : 'Scan a Dish'}</h3>
        <p>{zh ? '识别食物，了解可能的配料。' : 'Identify food and explore possible ingredients.'}</p></div></div>
    </div>
    <div className="lens-sample-title"><h2>{zh ? '试试示例' : 'Try a Sample'}</h2>
      <small>{zh ? '预设识别结果' : 'Preloaded results'}</small></div>
    <div className="lens-samples">{samples.map(s => <button key={s.image} onClick={() => sample(s)}>
      <img alt="" src={s.image} />{localized(s.title, zh)}
    </button>)}</div>
  </>
}
