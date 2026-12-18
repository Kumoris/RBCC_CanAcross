import { useLayoutEffect, useRef, useState } from 'react'

export function useVoiceInput(zh: boolean, submit: (text: string) => void, preview: (text: string) => void) {
  const active = useRef<{ stop(): void; cancel(): void } | null>(null)
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState('')
  useLayoutEffect(() => () => active.current?.cancel(), [])

  function cancel() {
    active.current?.cancel()
    setListening(false)
    setMessage('')
  }

  function toggle() {
    if (active.current) return active.current.stop()
    const t = (en: string, cn: string) => zh ? cn : en
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessage(t('Open this page in a browser with microphone support over HTTPS or localhost.', '请用支持麦克风的浏览器通过 HTTPS 或 localhost 打开。'))
      return
    }

    let socket: WebSocket | undefined
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let finalText = ''
    let stopping = false
    const recording = {
      cancel() {
        active.current = null
        clearTimeout(timer)
        if (recorder?.state === 'recording') recorder.stop()
        stream?.getTracks().forEach(track => track.stop())
        socket?.close()
      },
      stop() {
        if (stopping) return
        stopping = true
        if (recorder?.state !== 'recording') return cancel()
        setMessage(t('Finishing transcription…', '正在完成转写…'))
        recorder.stop()
        timer = setTimeout(() => fail(t('Transcription timed out.', '等待最终转写超时。')), 12000)
      },
    }
    function live() { return active.current === recording }
    function fail(reason: string) {
      if (!live()) return
      cancel()
      setMessage(reason)
    }
    function join(a: string, b: string) {
      return [a, b.trim()].filter(Boolean).join(zh ? '' : ' ')
    }
    async function start() {
      try {
        const audio = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (!live()) { audio.getTracks().forEach(track => track.stop()); return }
        stream = audio
        const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
        recorder = new MediaRecorder(audio, mimeType ? { mimeType } : undefined)
        const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host + '/api/v1/search/voice?lang=' + (zh ? 'zh' : 'en'))
        socket = ws
        timer = setTimeout(() => fail(t('Could not connect to transcription.', '无法连接转写服务。')), 15000)
        recorder.ondataavailable = ({ data }) => {
          if (live() && data.size && ws.readyState === WebSocket.OPEN) ws.send(data)
        }
        recorder.onerror = () => fail(t('Microphone capture failed.', '麦克风采集失败。'))
        recorder.onstop = () => {
          audio.getTracks().forEach(track => track.stop())
          if (!live()) return
          if (stopping && ws.readyState === WebSocket.OPEN) ws.send('finish')
          else fail(t('Microphone disconnected.', '麦克风连接已断开。'))
        }
        ws.onmessage = ({ data }) => {
          if (!live()) return
          const event = JSON.parse(data)
          if (event.type === 'ready') {
            clearTimeout(timer)
            recorder!.start(200)
            setMessage(t('Listening… Tap again to finish and search.', '正在聆听，再点麦克风完成并搜索。'))
          } else if (event.type === 'text') {
            const text = join(finalText, event.text)
            if (event.final) finalText = text
            preview(text)
          } else if (event.type === 'done' && stopping) {
            cancel()
            if (finalText) submit(finalText)
          }
        }
        ws.onclose = event => fail(event.reason === 'asr_not_configured'
          ? t('Live transcription needs a server-side Deepgram API key.', '实时转写需要在后端配置 Deepgram API Key。')
          : t('Transcription service disconnected.', '转写服务连接已断开。'))
        ws.onerror = () => fail(t('Cannot reach transcription service.', '无法连接转写服务。'))
      } catch {
        fail(t('Cannot start microphone capture. Check browser permissions.', '无法开始收音，请检查麦克风权限。'))
      }
    }
    active.current = recording
    setListening(true)
    setMessage(t('Connecting microphone and transcription…', '正在连接麦克风和转写服务…'))
    void start()
  }
  return { listening, message, toggle, cancel }
}
