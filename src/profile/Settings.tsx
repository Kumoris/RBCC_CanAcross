import { useEffect, useId, useRef, useState } from 'react'
import { House, Languages, RotateCcw, Settings } from 'lucide-react'

type Props = {
  zh: boolean
  switchLanguage: () => void
  confirmReset: () => void
}

export function SettingsPopover({ zh, switchLanguage, confirmReset }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const title = zh ? '设置' : 'Settings'
  const language = zh ? '语言' : 'Language'

  function dismiss() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return <div className="me-settings" ref={root}>
    <button type="button" className="me-link" ref={trigger} aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(!open)}>
      <Settings size={18} aria-hidden="true" />{title}
    </button>
    <div className="settings-popover" id={id} role="group" aria-label={title} inert={!open}>
      <div className="settings-row">
        <Languages size={20} aria-hidden="true" />{language}
        <div className="language-toggle" role="group" aria-label={language}>
          <button type="button" lang="en" aria-pressed={!zh} onClick={() => zh && switchLanguage()}>EN</button>
          <button type="button" lang="zh-CN" aria-pressed={zh} onClick={() => !zh && switchLanguage()}>中文</button>
        </div>
      </div>
      <a href="/" className="settings-row">
        <House size={20} aria-hidden="true" />{zh ? '返回欢迎页' : 'Return to landing page'}
      </a>
      <hr />
      <button type="button" className="settings-row reset-row" aria-haspopup="dialog"
        onClick={() => { dismiss(); confirmReset() }}>
        <RotateCcw size={20} aria-hidden="true" />{zh ? '重置饮食偏好' : 'Reset dietary preferences'}
      </button>
    </div>
  </div>
}
