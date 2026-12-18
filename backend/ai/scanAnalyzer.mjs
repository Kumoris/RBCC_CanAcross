import sharp from 'sharp'
import { createProvider } from './provider.mjs'
import { scanPrompt } from './scanPrompt.mjs'
import { parseScan } from './scanContract.mjs'

const limit = 4 * 1024 * 1024
const formats = ['image/jpeg', 'image/png', 'image/webp']

async function decode(req, type) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) return null
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  const image = sharp(bytes, { limitInputPixels: 4096 ** 2, failOn: 'warning' })
  const { format, pages } = await image.metadata()
  if ('image/' + format !== type || pages > 1) throw Error('Invalid image')
  // Fully decode and strip metadata, even for a direct API client.
  const clean = await image.autoOrient().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: 'white' }).jpeg({ quality: 92 }).toBuffer()
  return 'data:image/jpeg;base64,' + clean.toString('base64')
}

export function createScanHandler(respond, options) {
  const provider = createProvider(options)
  let recent = []
  return async (req, res) => {
    const fail = (status, error) => respond(res, status, { error })
    if (req.method !== 'POST') return fail(405, 'invalid_input')
    if (req.headers['sec-fetch-site'] === 'same-site') return fail(403, 'invalid_input')
    const type = req.headers['content-type']
    if (!formats.includes(type)) return fail(415, 'invalid_image')
    if (Number(req.headers['content-length']) > limit) return fail(413, 'too_large')
    if (!provider) return fail(503, 'unavailable')
    const now = Date.now()
    recent = recent.filter(t => now - t < 60000)
    if (recent.length >= 12) return fail(429, 'rate_limited')
    recent.push(now)
    const cancel = new AbortController()
    const close = () => cancel.abort()
    res.once('close', close)
    const timeout = AbortSignal.timeout(Math.max(45000, provider.timeout))
    const signal = AbortSignal.any([cancel.signal, timeout])
    try {
      const image = await decode(req, type).catch(() => undefined)
      if (image === null) return fail(413, 'too_large')
      if (!image) return fail(400, 'invalid_image')
      signal.throwIfAborted()
      const result = await provider.vision(image, signal, scanPrompt)
      signal.throwIfAborted()
      if (result.limited) return fail(429, 'rate_limited')
      return respond(res, 200, parseScan(result.raw))
    } catch {
      if (!cancel.signal.aborted) return timeout.aborted ? fail(504, 'timeout') : fail(502, 'invalid_response')
    } finally {
      res.off('close', close)
    }
  }
}
