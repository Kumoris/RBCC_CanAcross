import { useLayoutEffect, useRef, useState } from 'react'

// TypeScript's DOM library includes the results, but not the recognition controller.
type Recognition = {
  lang: string
  start(): void
  abort(): void
  onresult: (event: { results: SpeechRecognitionResultList }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

export function useVoiceInput(zh: boolean, onTranscript: (text: string) => void) {
  const active = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState('')

  function abort() {
    const session = active.current
    active.current = null
    session?.abort()
  }
  useLayoutEffect(() => abort, [])

  function cancel() {
    abort()
    setListening(false)
    setMessage('')
  }

  function toggle() {
    if (active.current) return cancel()
    const browser = window as SpeechWindow
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Speech) {
      setMessage(zh ? '当前浏览器不支持语音输入，请打字搜索。' : 'Voice input is unavailable in this browser. Type your search instead.')
      return
    }

    const retry = zh ? '未能识别语音，请重试或打字搜索。' : 'Couldn’t recognize speech. Try again or type your search.'
    try {
      const session = new Speech()
      session.lang = zh ? 'zh-CN' : 'en-US'
      active.current = session
      setListening(true)
      setMessage(zh ? '正在聆听，轻点麦克风取消。' : 'Listening… Tap the microphone to cancel.')
      // Ignore late callbacks after typing, navigation or another recording.
      function finish(message: string) {
        if (active.current !== session) return false
        active.current = null
        setListening(false)
        setMessage(message)
        return true
      }
      session.onresult = event => {
        const text = event.results[0]?.[0]?.transcript.trim()
        if (finish(text ? '' : retry) && text) onTranscript(text)
      }
      session.onerror = ({ error }) => {
        const denied = error === 'not-allowed' || error === 'service-not-allowed'
        finish(denied ? zh ? '请允许使用麦克风，或打字搜索。' : 'Allow microphone access or type your search.' : retry)
      }
      session.onend = () => finish(retry)
      session.start()
    } catch {
      active.current = null
      setListening(false)
      setMessage(retry)
    }
  }

  return { listening, message, toggle, cancel }
}
