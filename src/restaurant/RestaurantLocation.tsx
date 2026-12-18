import { useState } from 'react'
import { ArrowUpRight, Check, Copy, MapPin } from 'lucide-react'
import type { Restaurant } from '../matching'

export function mapSearch(r: Restaurant) {
  const address = r.address?.trim()
  if (r.mock || !r.addressVerified || !address) return
  const query = new URLSearchParams({ keyword: address, city: '广州', view: 'map', src: 'BeyondTheMenu' })
  return 'https://uri.amap.com/search?' + query
}

export function RestaurantLocation({ restaurant: r, zh }: { restaurant: Restaurant; zh: boolean }) {
  return <section className="rd-location">
    <h2><MapPin size={19} />{zh ? '餐厅位置' : 'Location'}</h2>
    <p>{r.address || (zh ? '暂未收录详细地址' : 'Street address not listed')}</p>
    <RestaurantLocationActions restaurant={r} zh={zh} />
  </section>
}

export function RestaurantLocationActions({ restaurant: r, zh }: { restaurant: Restaurant; zh: boolean }) {
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle')
  const href = mapSearch(r)
  const t = (en: string, cn: string) => zh ? cn : en
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(r.address!.trim())
      setCopy('done')
    } catch { setCopy('failed') }
  }
  if (!href) return null
  return <div className="rd-location-actions">
    <button type="button" onClick={copyAddress}>
      {copy === 'done' ? <Check size={16} /> : <Copy size={16} />}
      <span role="status">{copy === 'done' ? t('Copied', '已复制') : t('Copy address', '复制中文地址')}</span>
    </button>
    <a href={href} target="_blank" rel="noopener noreferrer">{t('Open in Amap', '在高德地图中查看')}<ArrowUpRight size={16} /></a>
    {copy === 'failed' && <span role="alert">{t('Select the address above to copy it.', '请选中上方地址手动复制。')}</span>}
  </div>
}
