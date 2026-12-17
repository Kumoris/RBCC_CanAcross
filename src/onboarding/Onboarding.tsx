import { useEffect, useRef, useState } from 'react'
import { openSettings, type Settings } from './settings.js'
import './modal.css'

interface Props {
  initial: Settings
  onComplete: (answers: Settings) => boolean
  onCancel?: () => void
}

export function Onboarding(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [initial] = useState(props.initial)
  const callbacks = useRef(props)
  useEffect(() => { callbacks.current = props }, [props])
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    openSettings(body.current!, initial, answers => callbacks.current.onComplete(answers),
      callbacks.current.onCancel && (() => callbacks.current.onCancel?.()))
    return () => modal.close()
  }, [initial])
  return <dialog className="user-onboarding" ref={dialog} aria-labelledby="step-title"
    onCancel={event => { event.preventDefault(); props.onCancel?.() }}>
    <div ref={body} lang="en" />
  </dialog>
}
