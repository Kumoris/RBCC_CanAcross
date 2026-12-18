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
  const active = useRef<{ session?: Recognition; stopping: boolean } | null>(null)
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState('')

  function abort() {
    const session = active.current
    active.current = null
    session?.session?.abort()
  }
  useLayoutEffect(() => abort, [])

  function cancel() {
    abort()
    setListening(false)
    setMessage('')
  }

  function toggle() {
    if (active.current) {
      if (!active.current.stopping) {
        active.current.stopping = true
        active.current.session?.stop()
      }
      return
    }
    const browser = window as SpeechWindow
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Speech) {
      setMessage(zh ? '当前浏览器不支持语音输入，请打字搜索。' : 'Voice input is unavailable in this browser. Type your search instead.')
      return
    }

    const retry = zh ? '未能识别语音，请重试或打字搜索。' : 'Couldn’t recognize speech. Try again or type your search.'
    const recording: { session?: Recognition; stopping: boolean } = { stopping: false }
    active.current = recording
    let previous = ''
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
        const session = new Speech!()
        recording.session = session
        session.lang = zh ? 'zh-CN' : 'en-US'
        session.continuous = true
        session.interimResults = true
        let current = ''
        const live = () => active.current === recording && recording.session === session
        session.onresult = event => {
          if (!live()) return
          // Each event contains the current session's cumulative, revisable results.
          current = join(Array.from(event.results, result => result[0]?.transcript ?? ''))
          onPreview(join([previous, current]))
        }
        session.onerror = ({ error }) => {
          if (!live() || error === 'no-speech' || (recording.stopping && error === 'aborted')) return
          const denied = error === 'not-allowed' || error === 'service-not-allowed'
          finish(denied ? zh ? '请允许使用麦克风，或打字搜索。' : 'Allow microphone access or type your search.' : retry)
        }
        session.onend = () => {
          if (!live()) return
          previous = join([previous, current])
          if (!recording.stopping) return listen()
          finish(previous ? '' : retry)
          if (previous) onTranscript(previous)
        }
        session.start()
      } catch {
        finish(retry)
      }
    }
    setListening(true)
    setMessage(zh ? '正在聆听，再点麦克风完成并搜索。' : 'Listening… Tap the microphone again to finish and search.')
    listen()
  }

  return { listening, message, toggle, cancel }
}
