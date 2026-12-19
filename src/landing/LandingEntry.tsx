import { useEffect, useRef, useState, type ReactNode } from 'react'
import './landing.css'

export function LandingEntry({ children }: { children: (fromWelcome: boolean) => ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [entered, setEntered] = useState<'welcome' | 'direct' | 'started'>(() =>
    location.pathname !== '/' || location.search || location.hash ? 'direct' : 'welcome')
  useEffect(() => {
    if (entered !== 'welcome') return
    function start(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return
      if (event.data === 'canacross:merchant') {
        window.location.assign('/landing/merchant.html')
      } else if (event.data === 'canacross:start') {
        window.scrollTo(0, 0)
        setEntered('started')
      }
    }
    window.addEventListener('message', start)
    return () => window.removeEventListener('message', start)
  }, [entered])
  return entered !== 'welcome' ? children(entered === 'started') : <iframe className="ca-landing-frame" ref={frame} title="CanAcross welcome" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" src="/landing/index.html" />
}
