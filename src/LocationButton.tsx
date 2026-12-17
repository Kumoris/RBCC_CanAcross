import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LocateFixed, MapPin } from 'lucide-react'

const storageKey = 'canacross.location-label'
function initialLocation() {
  try { return localStorage.getItem(storageKey) || 'Guangzhou, China' }
  catch { return 'Guangzhou, China' }
}

export function LocationButton() {
  const [label, setLabel] = useState(initialLocation)
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const request = useRef(0)
  const held = useRef(false)
  useEffect(() => () => { clearTimeout(timer.current); request.current++ }, [])

  function open() {
    if (dialog.current?.open) return
    setDraft(label)
    setStatus('')
    dialog.current?.showModal()
  }
  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setStatus('Location is unavailable here. Enter a city below.')
      return
    }
    const id = ++request.current
    setPending(true)
    setStatus('Finding your location…')
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (request.current !== id) return
      const lat = coords.latitude, lon = coords.longitude
      setDraft(`${Math.abs(lat).toFixed(3)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(3)}° ${lon < 0 ? 'W' : 'E'}`)
      setPending(false)
      setStatus('Location found. Save it or enter a city name below.')
    }, error => {
      if (request.current !== id) return
      setPending(false)
      setStatus(error.code === 1 ? 'Location permission was denied. Enter a city below.' : 'Could not find your location. Try again or enter a city.')
    }, {timeout: 12000, maximumAge: 60000})
  }
  return <>
    <button type="button" className="tea-location" aria-haspopup="dialog"
      title="Change location, or hold to locate me"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        held.current = false
        clearTimeout(timer.current)
        timer.current = setTimeout(() => { held.current = true; open(); locate() }, 550)
      }}
      onPointerUp={() => clearTimeout(timer.current)} onPointerLeave={() => clearTimeout(timer.current)}
      onPointerCancel={() => clearTimeout(timer.current)}
      onClick={event => { if (!held.current || event.detail === 0) open(); held.current = false }}>
      <MapPin size={16} aria-hidden="true" />{label}<ChevronDown size={14} aria-hidden="true" />
    </button>
    <dialog className="location-editor" ref={dialog} aria-labelledby="location-heading"
      onClose={() => { request.current++; setPending(false) }}>
      <form onSubmit={event => {
        event.preventDefault()
        const next = draft.trim()
        if (!next) return
        setLabel(next)
        try { localStorage.setItem(storageKey, next) } catch { /* session only */ }
        dialog.current?.close()
      }}>
        <h2 id="location-heading">Your location</h2>
        <button type="button" disabled={pending} onClick={locate}><LocateFixed size={18} /> Use my current location</button>
        <p role="status">{status}</p>
        <label>City or location<input autoComplete="off" maxLength={100} value={draft} onChange={event => {
          request.current++; setPending(false); setStatus(''); setDraft(event.target.value)
        }} /></label>
        <div className="location-actions"><button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={pending || !draft.trim()}>Save location</button></div>
      </form>
    </dialog>
  </>
}
