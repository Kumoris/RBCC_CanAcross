import { useState } from 'react'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import type { VenueSummary } from '../api/catalogApi'

export function CatalogLocationActions({ venue, zh, desktop }: { venue: VenueSummary; zh: boolean; desktop: boolean }) {
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const amapUrl = `https://uri.amap.com/marker?position=${venue.lonGcj02},${venue.latGcj02}&name=${encodeURIComponent(venue.nameZh)}&coordinate=gaode&callnative=0`

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(venue.address)
      setCopyState('done')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <div className="rd-location-actions">
      <button type="button" onClick={copyAddress}>
        {copyState === 'done' ? <Check size={16} /> : <Copy size={16} />}
        <span role="status">
          {desktop && copyState === 'failed' ? (zh ? '复制失败，请重试' : 'Copy failed. Try again')
            : copyState === 'done' ? (zh ? '已复制地址' : 'Copied') : (zh ? '复制中文地址' : 'Copy address')}
        </span>
      </button>
      <a href={amapUrl} target="_blank" rel="noopener noreferrer">
        {zh ? '高德地图坐标导航' : 'Open in Amap'}
        <ArrowUpRight size={16} />
      </a>
    </div>
  )
}
