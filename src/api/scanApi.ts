import type { Profile } from '../profile/guide'
import type { Match, ScanData } from '../scan/scanTypes'
import { postJson } from './catalogApi'

export async function prepareImage(file: Blob) {
  if (file.size > 20 * 1024 * 1024) throw Error('too_large')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  const type = header.startsWith('\xff\xd8\xff') ? 'image/jpeg'
    : header.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png'
    : header.startsWith('RIFF') && header.slice(8) === 'WEBP' ? 'image/webp' : ''
  if (!type || (file.type && file.type !== type)) throw Error('invalid_image')
  const bitmap = await createImageBitmap(file).catch(() => { throw Error('invalid_image') })
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .9))
    if (!blob || blob.size > 4 * 1024 * 1024) throw Error('too_large')
    return blob
  } finally {
    bitmap.close()
  }
}

export async function analyze(image: Blob, signal: AbortSignal): Promise<ScanData> {
  const res = await fetch('/api/v1/scan/analyze', {
    method: 'POST', body: image, signal: AbortSignal.any([signal, AbortSignal.timeout(65000)]),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  if (data.imageType === 'unsupported') throw Error('unsupported')
  return data
}

export function matchDishes(data: ScanData, profile: Profile, signal: AbortSignal) {
  const dishes = data.dishes.map(d => ({
    nameZh: d.nameZh, nameEn: d.nameEn, needsReview: d.needsReview, uncertain: !!d.unknownFactors?.length,
    hints: [...d.visibleIngredients ?? [], ...d.explicitIngredients ?? [], ...d.potentialHiddenIngredients ?? []],
  }))
  const request = { profile, dishes }
  return postJson<Match[]>('/api/v1/scan/match', request,
    AbortSignal.any([signal, AbortSignal.timeout(12000)]))
}
