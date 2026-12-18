import { useEffect, useRef, useState } from 'react'
import type { T } from './model'

type Recognition = {
  lang:string
  continuous:boolean
  start():void
  stop():void
  abort():void
  onresult:(event:{results:SpeechRecognitionResultList;resultIndex:number})=>void
  onerror:(event:{error:string})=>void
  onend:()=>void
}
type SpeechWindow = Window & {
  SpeechRecognition?:new()=>Recognition
  webkitSpeechRecognition?:new()=>Recognition
}

export function useDictation(t:T,append:(text:string)=>void,fallback:()=>void) {
  const active=useRef<Recognition|null>(null)
  const [state,setState]=useState<'idle'|'recording'|'stopping'>('idle')
  const [error,setError]=useState('')
  useEffect(()=>()=>{
    const recognition=active.current
    active.current=null
    recognition?.abort()
  },[])

  function toggle() {
    if (active.current) {
      setState('stopping')
      active.current.stop()
      return
    }
    const browser=window as SpeechWindow
    const Speech=browser.SpeechRecognition??browser.webkitSpeechRecognition
    if (!Speech) return fallback()
    setError('')
    try {
      const recognition=new Speech()
      active.current=recognition
      recognition.lang=t('zh-CN','en-US')
      recognition.continuous=true
      let heard=false
      recognition.onresult=({results,resultIndex})=>{
        if (active.current!==recognition) return
        for (let i=resultIndex;i<results.length;i++) {
          const text=results[i][0].transcript.trim()
          if (results[i].isFinal && text) {
            heard=true
            append(text)
          }
        }
      }
      recognition.onerror=event=>{
        if (active.current!==recognition) return
        active.current=null
        setState('idle')
        setError(event.error)
      }
      recognition.onend=()=>{
        if (active.current!==recognition) return
        active.current=null
        setState('idle')
        if (!heard) setError('no-speech')
      }
      recognition.start()
      setState('recording')
    } catch {
      active.current=null
      setState('idle')
      setError('audio-capture')
    }
  }
  const message=error==='no-speech' ? t('没有听清，请重试。','No speech detected. Try again.') :
    error==='network' ? t('语音识别连接失败，请重试或输入文字。','Voice service unavailable. Try again or type your message.') :
    error ? t('无法录音，请检查麦克风权限或输入文字。','Check microphone permissions or type your message.') : ''
  return {state,toggle,message,clear:()=>setError('')}
}
