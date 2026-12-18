import { parseDraft } from '../../src/ai/contract.js'
import { createProvider } from './provider.mjs'

const fields = ['text', 'locale', 'inputType']
const inputTypes = ['dietary_requirements', 'allergens']

// Reject obvious disclosures rather than forwarding them or silently changing their meaning.
// Free text can still contain private details. The entry form also asks people to omit them.
function sensitive(text) {
  const note = text.normalize('NFKC')
  return /<\/?[a-z][^>]*>|https?:\/\/|\S+@\S+\.\S+|\d(?:[(). +\-]*\d){6}/i.test(note) ||
    /\b(?:my name is|my (?:address|location|faith|religion|nationality) is|i(?: am|['’]m) from)\b/i.test(note) ||
    /\b(?:name|address|nationality|religion|location)\s*:|\b(?:muslim|jewish|jew|hindu|buddhist|christian|catholic|sikh|jain)\b/i.test(note) ||
    /\b(?:i(?: am|['’]m)|as) (?:an? )?(?:indian|israeli|chinese|american|british|malaysian|indonesian|japanese|korean|vietnamese)\b/i.test(note) ||
    /我叫|我的名字|我来自|我是[^，。的、；\s]{1,8}人|国籍|姓名|住址|手机号|我的位置|宗教信仰|我信仰|穆斯林|伊斯兰教|印度教|犹太人|佛教|基督教|天主教|耆那教/.test(note)
}

function validateInput(data) {
  if (!data || typeof data.text !== 'string' || !inputTypes.includes(data.inputType) ||
      !['en', 'zh-CN', 'zh'].includes(data.locale) || Object.keys(data).some(key => !fields.includes(key))) {
    return { status: 400 }
  }
  const text = data.text.trim()
  if (!text || !text.isWellFormed() ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd]/u.test(text)) return { status: 400 }
  if ([...text].length > 1000) return { status: 413 }
  if (sensitive(text)) return { status: 400, error: 'sensitive_input' }
  return { input: { text, locale: data.locale, inputType: data.inputType } }
}

export function createInterpretHandler({ readJsonBody, respond }, options, task) {
  const bodyLimit = task?.bodyLimit ?? 8192
  const provider = createProvider(options)
  // A single-user local demo has one quota. Never retain user text, IDs or addresses.
  let recent = []
  return async function interpret(req, res) {
    const fail = (status, error) => respond(res, status, { error })
    if (req.method !== 'POST') return fail(405, 'invalid_input')
    if (req.headers['sec-fetch-site'] === 'same-site') return fail(403, 'invalid_input')
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail(415, 'invalid_input')
    }
    if (Number(req.headers['content-length']) > bodyLimit) return fail(413, 'invalid_input')
    const { input, status, error } = await readJsonBody(req, bodyLimit).then(task?.validateInput ?? validateInput)
      .catch(err => ({ status: err.statusCode === 413 ? 413 : 400 }))
    if (!input) return fail(status, error || 'invalid_input')
    if (!provider) return fail(503, 'unavailable')
    const now = Date.now()
    recent = recent.filter(time => time > now - 60_000)
    if (recent.length >= 12) return fail(429, 'rate_limited')
    recent.push(now)

    const cancel = new AbortController()
    const onClose = () => cancel.abort()
    res.once('close', onClose)
    const timeout = AbortSignal.timeout(provider.timeout * (task?.maxSteps ?? 1))
    try {
      const signal = AbortSignal.any([cancel.signal, timeout])
      if (task?.run) {
        const result = await task.run(provider, input, signal)
        signal.throwIfAborted()
        return result.limited ? fail(429, 'rate_limited') : respond(res, 200, result)
      }
      const result = await provider.complete(input, signal, task?.prompt)
      signal.throwIfAborted()
      if (result.limited) return fail(429, 'rate_limited')
      const draft = task ? task.parse(result.raw) : parseDraft(result.raw, input.text, input.inputType)
      return respond(res, 200, draft)
    } catch {
      if (cancel.signal.aborted) return
      return timeout.aborted ? fail(504, 'timeout') : fail(502, 'invalid_response')
    } finally {
      res.off('close', onClose)
    }
  }
}
