import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Languages, ScanLine, X } from 'lucide-react'
import { analyze, matchDishes, prepareImage } from '../api/scanApi'
import { Frame, ScanUpload } from './ScanUpload'
import { ScanResults } from './ScanResults'
import { samples } from './samples'
import { localized, type Match, type ScanData, type ScanProps } from './scanTypes'
import './scan.css'
import './dishResult.css'

const errors: Record<string, string> = {
  invalid_image: 'Choose a valid JPEG, PNG or WebP image. | 请使用有效的 JPEG、PNG 或 WebP 图片。',
  too_large: 'Choose a smaller image (up to 20 MB). | 请使用不超过 20 MB 的较小图片。',
  unavailable: 'Live scanning is not configured. Cancel to try a sample. | 尚未配置实时识别，请取消后试用示例。',
  timeout: 'Scanning timed out. Try a closer crop. | 识别超时，请裁剪图片后重试。',
  unsupported: 'We couldn’t find a menu or dish. Try a clear, well-lit photo. | 未找到菜单或菜品，请换一张光线充足的清晰照片。',
  invalid_response: 'Couldn’t read this image clearly. Retry or crop to a smaller section. | 无法清晰识别，请重试或裁剪局部。',
  rate_limited: 'Too many scans. Please wait a minute and retry. | 识别过于频繁，请稍等一分钟后重试。',
  network: 'Connection failed. Check your network and retry. | 连接失败，请检查网络后重试。',
}

type Photo = { url: string; blob?: Blob }
type Props = ScanProps & { switchLanguage: () => void }

type Sample = typeof samples[number]

export default function ScanPage(props: Props) {
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  const sample = samples.find(s => s.image === state?.scanSample)
  const listScroll = useRef(0)

  useLayoutEffect(() => {
    if (sample) return
    // Apply the requested position after the browser restores the previous entry.
    const timer = window.setTimeout(() => window.scrollTo(0, listScroll.current), 0)
    return () => window.clearTimeout(timer)
  }, [sample])

  // Keep uploads and edited results out of history. Each sample starts a fresh scan.
  return <ScanFlow key={sample?.image ?? 'upload'} {...props} sample={sample}
    openSample={s => {
      listScroll.current = window.scrollY
      navigate(pathname, { state: { ...state, scanSample: s.image } })
    }}
    leaveSample={(startOver = false) => {
      if (startOver) listScroll.current = 0
      navigate(-1)
    }} />
}

function ScanFlow({ switchLanguage, sample, openSample, leaveSample, ...props }: Props & {
  sample?: Sample; openSample: (s: Sample) => void; leaveSample: (startOver?: boolean) => void
}) {
  const { zh, userId } = props
  const [photo, setPhoto] = useState<Photo | undefined>(sample && { url: sample.image })
  const [data, setData] = useState<ScanData | undefined>(sample?.data)
  const [phase, setPhase] = useState<'reading' | 'identifying'>()
  const [error, setError] = useState('')
  const task = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [data])
  useEffect(() => () => { task.current?.abort() }, [])
  useEffect(() => () => { if (photo?.blob) URL.revokeObjectURL(photo.url) }, [photo])

  function reset() {
    if (sample) return leaveSample(true)
    task.current?.abort()
    task.current = null
    setPhase(undefined)
    setPhoto(undefined)
    setData(undefined)
    setError('')
  }

  async function perform(file: Blob, identify = false) {
    if (task.current) return
    const controller = new AbortController()
    task.current = controller
    setError('')
    setPhase(identify ? 'identifying' : 'reading')
    try {
      if (identify) {
        const result = await analyze(file, controller.signal)
        if (!controller.signal.aborted) setData(result)
      } else {
        const blob = await prepareImage(file)
        if (!controller.signal.aborted) setPhoto({ blob, url: URL.createObjectURL(blob) })
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error && err.name === 'TimeoutError' ? 'timeout'
        : err instanceof Error && Object.hasOwn(errors, err.message) ? err.message : 'network')
    } finally {
      if (task.current === controller) { task.current = null; setPhase(undefined) }
    }
  }

  function correct(name: string) {
    const chinese = /\p{Script=Han}/u.test(name)
    setData({ ...data!, dishes: [{
      nameZh: chinese ? name : null, nameEn: chinese ? null : name,
      needsReview: false, corrected: true,
    }] })
  }

  const message = localized(errors[error], zh)
  const food = data?.imageType === 'food'
  const language = <button className="lens-lang" onClick={switchLanguage}><Languages size={17} />{zh ? 'EN' : '中文'}</button>
  const newScan = <button onClick={reset}><ScanLine size={18} />{zh ? '重新扫描' : food ? 'New scan' : 'New Scan'}</button>
  return <div className={'lens' + (food ? ' lens-dish' : data ? ' lens-wide' : '')}>
    {!food && <div className="lens-heading">
      <h1>CanAcross <span>Lens</span></h1>
      {language}
      {!data && <p>{zh ? '扫描菜单或菜品，了解配料、译名和饮食建议。'
        : 'Scan a menu or dish to explore ingredients, translations and dietary insights.'}</p>}
    </div>}
    {photo && data ? <>
      <div className={sample ? 'lens-bar lens-sample-bar' : 'lens-bar'}>
        {sample && <button onClick={() => leaveSample()}><ArrowLeft size={18} />{zh ? '返回示例列表' : 'Back to samples'}</button>}
        <span>{photo.blob ? 'DeepSeek Vision' : zh ? '示例模式 · 预设识别结果' : food ? 'Sample mode · Preloaded results' : 'Sample Mode · Preloaded results'}</span>
        {food ? <div className="lens-tools">{language}{newScan}</div> : newScan}
      </div>
      <MatchedResults key={userId} {...props} url={photo.url} sample={!photo.blob} data={data} correct={correct} reset={reset} />
    </> : photo || phase ? <div className="lens-preview">
      {photo && <Frame busy={!!phase}><img src={photo.url} alt={zh ? '图片预览' : 'Image preview'} /></Frame>}
      {phase ? <p role="status">{phase === 'reading' ? zh ? '正在读取图片…' : 'Reading your image…'
        : zh ? '正在识别菜品…' : 'Identifying dishes…'}</p> :
        <p>{zh ? '开始识别后，压缩图片会发送至 DeepSeek，饮食画像不会随图发送。'
          : 'Starting a scan sends the compressed image to DeepSeek. Your profile stays in CanAcross.'}</p>}
      {message && <p role="alert">{message}</p>}
      <div className="lens-actions">
        {!phase && photo?.blob && <>
          <button className="lens-primary" onClick={() => perform(photo.blob!, true)}><ScanLine />
            {error ? zh ? '重试' : 'Retry' : zh ? '开始识别' : 'Start Scan'}</button>
          <input hidden type="file" ref={input} accept="image/jpeg,image/png,image/webp" onChange={e => {
            if (e.target.files?.[0]) void perform(e.target.files[0])
            e.target.value = ''
          }} />
          <button onClick={() => input.current?.click()}>{zh ? '重新选择' : 'Reselect'}</button>
        </>}
        <button onClick={reset}><X />{zh ? '取消' : 'Cancel'}</button>
      </div>
    </div> : <ScanUpload zh={zh} pick={perform} error={message} sample={openSample} />}
  </div>
}

function MatchedResults({ data, reset, ...props }: ScanProps & {
  data: ScanData; sample: boolean; reset: () => void; url: string; correct: (name: string) => void
}) {
  const { profile, zh } = props
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{ profile: typeof profile; data: ScanData; matches?: Match[] }>()
  useEffect(() => {
    const request = new AbortController()
    matchDishes(data, profile, request.signal).then(matches => {
      if (!request.signal.aborted) setResult({ data, profile, matches })
    }).catch(() => {
      if (!request.signal.aborted) setResult({ data, profile })
    })
    return () => request.abort()
  }, [data, profile, attempt])

  const current = result?.data === data && result.profile === profile ? result : undefined
  if (current?.matches) return <ScanResults {...props} data={data} matches={current.matches} />
  return <div className="lens-preview">
    <Frame busy={!current}><img src={props.url} alt="" /></Frame>
    {current ? <p role="alert">{zh ? '无法连接菜谱库。重试不会重新识别图片。' : 'Catalog unavailable. Retry without rescanning.'}</p> :
      <p role="status">{zh ? '正在核对配料并应用你的饮食偏好…' : 'Checking ingredients and applying your dietary preferences…'}</p>}
    <div className="lens-actions">
      {current && <button onClick={() => { setResult(undefined); retry(attempt + 1) }}>{zh ? '重试' : 'Retry'}</button>}
      <button onClick={reset}>{zh ? '取消' : 'Cancel'}</button>
    </div>
  </div>
}
