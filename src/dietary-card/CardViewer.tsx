import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'

// Only navigation state is recorded. Names, answers, generated text and images
// stay in memory. A history entry lets the phone's back action dismiss one layer.
export function useCardViewer(scope: string) {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const layer = state?.cardScope === scope ? state.cardLayer : undefined
  function open(cardLayer: 'context' | 'staff' | 'image') {
    navigate(pathname, { state: { ...state, cardScope: scope, cardLayer } })
  }
  return { layer, open, close: () => navigate(-1) }
}

export function CardViewer({ children, mode, close, zh }: {
  children: ReactNode
  mode: 'staff' | 'context' | 'image'
  close: () => void
  zh: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const title = mode === 'image' ? zh ? '图片预览' : 'Image preview' : zh ? '饮食沟通卡' : 'Dietary Card'
  const exitLabel = zh ? '退出' : 'Exit'
  return createPortal(<dialog ref={ref} aria-label={title} className={'dc-viewer dc-viewer-' + mode}
    onClick={event => {
      if (mode !== 'staff' || !(event.target instanceof Element)) return
      if (event.target.matches('.dc-viewer, .dc-viewer-inner, .dc-dismiss, .dc-paper, .dc-section, .dc-pair')
        && !window.getSelection()?.toString()) close()
    }}
    onCancel={event => {
      event.preventDefault()
      event.stopPropagation()
      close()
    }}>
    <div className="dc-viewer-inner">
      <div className="dc-dismiss">
        {mode === 'context' && <h1>{zh ? '我的饮食沟通卡' : 'My Dietary Card'}</h1>}
        <button type="button" aria-label={exitLabel} onClick={close}>
          <X size={23} />{mode === 'staff' && exitLabel}
        </button>
      </div>
      {children}
    </div>
  </dialog>, document.body)
}
