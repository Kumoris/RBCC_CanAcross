import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, LocateFixed, MapPin, RotateCcw } from 'lucide-react'
import { CANTON_TOWER_LOCATION, useUserLocation } from './location/LocationProvider'

export function LocationButton({ zh = false, onClose }: { zh?: boolean; onClose?: () => void }) {
  const { location, setDeviceLocation, setManualLocation, resetToCantonTower } = useUserLocation()
  const [draftLabel, setDraftLabel] = useState('')
  const [draftCoords, setDraftCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const headingId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const request = useRef(0)
  const held = useRef(false)
  useEffect(() => () => { clearTimeout(timer.current); request.current++ }, [])

  const displayLabel = zh ? location.labelZh : location.labelEn

  function open() {
    if (dialog.current?.open) return
    setDraftLabel(displayLabel)
    setDraftCoords({ lat: location.latWgs84, lon: location.lonWgs84 })
    setStatus('')
    dialog.current?.showModal()
  }

  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setStatus(zh ? '当前环境不支持本机定位，将继续使用当前演示坐标。' : 'Device geolocation is unavailable here. Keeping current demo coordinates.')
      return
    }
    const id = ++request.current
    setPending(true)
    setStatus(zh ? '正在获取本机位置…' : 'Finding your current location…')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request.current !== id) return
      const lat = coords.latitude
      const lon = coords.longitude
      setDraftCoords({ lat, lon })
      setDraftLabel(zh
        ? `当前位置 (${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E)`
        : `Current location (${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E)`)
      setPending(false)
      setStatus(zh ? '已获取本机坐标，点击保存即可按新位置筛选附近餐厅。' : 'Coordinates acquired. Save to filter nearby restaurants from here.')
    }, error => {
      if (request.current !== id) return
      setPending(false)
      setStatus(error.code === 1
        ? (zh ? '未授予本机定位权限，可使用默认广州塔位置。' : 'Location permission was denied. You can continue using Canton Tower.')
        : (zh ? '暂时无法获取本机定位，请重试或使用默认广州塔位置。' : 'Could not determine your location. Retry or reset to Canton Tower.'))
    }, { timeout: 12000, maximumAge: 60000 })
  }

  return <>
    <button type="button" className="tea-location" aria-haspopup="dialog"
      title={zh ? '切换定位（当前按距离排序基准）' : 'Change anchor location for distance filter & sort'}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        held.current = false
        clearTimeout(timer.current)
        timer.current = setTimeout(() => { held.current = true; open(); locate() }, 550)
      }}
      onPointerUp={() => clearTimeout(timer.current)} onPointerLeave={() => clearTimeout(timer.current)}
      onPointerCancel={() => clearTimeout(timer.current)}
      onClick={event => { if (!held.current || event.detail === 0) open(); held.current = false }}>
      <MapPin size={16} aria-hidden="true" />
      <span>{onClose ? (zh ? '切换位置' : 'Change location') : displayLabel}</span>
      {location.source === 'demo_default' && <span className="location-badge">{zh ? '演示坐标' : 'Demo'}</span>}
      <ChevronDown size={14} aria-hidden="true" />
    </button>

    <dialog className="location-editor" ref={dialog} aria-labelledby={headingId}
      onClose={() => { request.current++; setPending(false); onClose?.() }}>
      <form onSubmit={event => {
        event.preventDefault()
        const nextLabel = draftLabel.trim()
        if (!nextLabel || !draftCoords) return
        if (
          draftCoords.lat === CANTON_TOWER_LOCATION.latWgs84 &&
          draftCoords.lon === CANTON_TOWER_LOCATION.lonWgs84 &&
          (nextLabel === CANTON_TOWER_LOCATION.labelZh || nextLabel === CANTON_TOWER_LOCATION.labelEn)
        ) {
          resetToCantonTower()
        } else if (nextLabel.startsWith('当前位置') || nextLabel.startsWith('Current location')) {
          setDeviceLocation(draftCoords.lat, draftCoords.lon, nextLabel, nextLabel)
        } else {
          setManualLocation({
            latWgs84: draftCoords.lat,
            lonWgs84: draftCoords.lon,
            labelZh: nextLabel,
            labelEn: nextLabel,
          })
        }
        dialog.current?.close()
      }}>
        <h2 id={headingId}>{zh ? '当前定位基准' : 'Your anchor location'}</h2>
        <p className="location-note">
          {zh
            ? `当前演示默认定位为「广州塔」(${CANTON_TOWER_LOCATION.latWgs84.toFixed(4)}°N, ${CANTON_TOWER_LOCATION.lonWgs84.toFixed(4)}°E)。可读取本机位置。修改显示名称不会改变坐标。`
            : `Demo defaults to Canton Tower (${CANTON_TOWER_LOCATION.latWgs84.toFixed(4)}°N, ${CANTON_TOWER_LOCATION.lonWgs84.toFixed(4)}°E). Use your device location to change coordinates. Editing the label only changes the name.`}
        </p>
        <div className="location-quick-actions">
          <button type="button" disabled={pending} onClick={locate}>
            <LocateFixed size={17} /> {zh ? '读取本机当前位置' : 'Use my current location'}
          </button>
          <button type="button" className="secondary" onClick={() => {
            request.current++
            setPending(false)
            setDraftLabel(zh ? CANTON_TOWER_LOCATION.labelZh : CANTON_TOWER_LOCATION.labelEn)
            setDraftCoords({ lat: CANTON_TOWER_LOCATION.latWgs84, lon: CANTON_TOWER_LOCATION.lonWgs84 })
            setStatus(zh ? '点击保存以重置为广州塔。' : 'Save to reset to Canton Tower.')
          }}>
            <RotateCcw size={16} /> {zh ? '重置为广州塔' : 'Reset to Canton Tower'}
          </button>
        </div>
        {status && <p role="status" className="location-status">{status}</p>}
        <label>
          {zh ? '位置显示名称' : 'Location label'}
          <input autoComplete="off" maxLength={100} value={draftLabel} onChange={event => {
            request.current++; setPending(false); setStatus(''); setDraftLabel(event.target.value)
          }} />
        </label>
        <div className="location-actions">
          <button type="button" onClick={() => dialog.current?.close()}>{zh ? '取消' : 'Cancel'}</button>
          <button type="submit" disabled={pending || !draftLabel.trim()}>{zh ? '保存定位' : 'Save location'}</button>
        </div>
      </form>
    </dialog>
  </>
}
