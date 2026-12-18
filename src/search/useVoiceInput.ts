import { useLayoutEffect, useRef, useState } from 'react'

// TypeScript's DOM library includes the results, but not the recognition controller.
type Recognition = {
  continuous: boolean
  interimResults: boolean
  stop(): void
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

export function useVoiceInput(zh: boolean, onTranscript: (text: string) => void, onPreview: (text: string) => void) {
  const active = useRef<{ stop(): void; abort(): void } | null>(null)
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
    if (active.current) {
      active.current.stop()
      return
    }
    const browser = window as SpeechWindow
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Speech) {
      setMessage(zh ? '当前浏览器不支持语音输入，请打字搜索。' : 'Voice input is unavailable in this browser. Type your search instead.')
      return
    }

    let session: Recognition | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopping = false
    let previous = ''
    let current = ''
    const listeningMessage = zh ? '正在聆听，再点麦克风完成并搜索。' : 'Listening… Tap the microphone again to finish and search.'
    const recording = {
      stop() {
        if (stopping) return
        stopping = true
        clearTimeout(timer)
        if (session) {
          try { session.stop(); return } catch { /* Already disconnected. */ }
        }
        complete()
      },
      abort() {
        clearTimeout(timer)
        session?.abort()
      },
    }
    active.current = recording
    function complete() {
      const text = join([previous, current])
      finish('')
      if (text) onTranscript(text)
    }
    function reconnect() {
      if (stopping) return complete()
      setMessage(zh ? '语音识别正在重连，再点麦克风可结束。' : 'Reconnecting speech recognition… Tap again to finish.')
      timer = setTimeout(() => { if (active.current === recording) listen() }, 1200)
    }
    function join(parts: string[]) {
      return parts.map(text => text.trim()).filter(Boolean).join(' ').replace(/([\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '$1')
    }
    function finish(message: string) {
      active.current = null
      setListening(false)
      setMessage(message)
    }
    function listen() {
      try {
        const attempt = new Speech!()
        session = attempt
        session.lang = zh ? 'zh-CN' : 'en-US'
        session.continuous = true
        session.interimResults = true
        current = ''
        const live = () => active.current === recording && session === attempt
        session.onresult = event => {
          if (!live()) return
          setMessage(listeningMessage)
          // Each event contains the current session's cumulative, revisable results.
          current = join(Array.from(event.results, result => result[0]?.transcript ?? ''))
          onPreview(join([previous, current]))
        }
        session.onerror = ({ error }) => {
          if (!live()) return
          session = undefined
          previous = join([previous, current])
          current = ''
          if (stopping) return complete()
          if (error === 'not-allowed' || error === 'service-not-allowed') {
            finish(zh ? '请允许使用麦克风或语音服务。' : 'Allow microphone and speech service access.')
          } else if (error === 'audio-capture' || error === 'language-not-supported') {
            finish(zh ? '请检查麦克风和浏览器识别语言。' : 'Check your microphone and browser speech language.')
          } else {
            reconnect()
          }
        }
        session.onend = () => {
          if (!live()) return
          session = undefined
          if (stopping) return complete()
          previous = join([previous, current])
          current = ''
          if (previous) listen()
          else reconnect()
        }
        session.start()
      } catch {
        session = undefined
        reconnect()
      }
    }
    setListening(true)
    setMessage(listeningMessage)
    listen()
  }

  return { listening, message, toggle, cancel }
}
