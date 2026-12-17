import { useEffect, useRef, useState, type ReactNode } from 'react'
import './landing.css'

export function LandingEntry({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [entered, setEntered] = useState(() => location.pathname !== '/' || Boolean(location.search || location.hash))
  useEffect(() => {
    if (entered) return
    function start(event: MessageEvent) {
      if (event.source === frame.current?.contentWindow && event.data === 'canacross:start') {
        window.scrollTo(0, 0)
        setEntered(true)
      }
    }
    window.addEventListener('message', start)
    return () => window.removeEventListener('message', start)
  }, [entered])
  return entered ? children : <iframe className="ca-landing-frame" ref={frame} title="CanAcross welcome" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" src="/landing/index.html" />
}
