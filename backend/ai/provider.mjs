import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { systemPrompt } from './prompts.mjs'

// Neither Vite's browser-facing env object nor its config needs the secret.
export function readEnvironment() {
  const settings = {}
  for (const file of ['.env', '.env.local']) {
    try {
      const data = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
      Object.assign(settings, parseEnv(data))
    } catch (error) {
      if (error.code !== 'ENOENT') return {}
    }
  }
  return { ...settings, ...process.env }
}

// Only the server config selects an endpoint. Allow loopback HTTP for local tests.
function endpoint(base) {
  if (!URL.canParse(base)) return
  const url = new URL(base)
  if (url.username || url.password || url.search || url.hash) return
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return
  url.pathname = url.pathname.replace(/\/+$/, '') + '/chat/completions'
  return url
}

async function readCompletion(response) {
  // Bound even a chunked response. Never expose an upstream HTTP body or error.
  const parts = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 128 * 1024) throw new Error('Response too large')
    parts.push(chunk)
  }
  const data = JSON.parse(Buffer.concat(parts).toString('utf8'))
  const choice = data?.choices?.[0]
  const message = choice?.message
  if (choice?.finish_reason !== 'stop' || message?.role !== 'assistant' || message.tool_calls ||
      typeof message.content !== 'string' || !message.content.trim()) throw new Error('Incomplete response')
  return JSON.parse(message.content)
}

/** fetch and env can be injected by tests but never by the HTTP request. */
export function createProvider({ env = readEnvironment(), fetch = globalThis.fetch } = {}) {
  const key = env.AI_API_KEY?.trim() || env.DEEPSEEK_API_KEY?.trim()
  const url = endpoint(env.AI_BASE_URL?.trim() || 'https://api.deepseek.com')
  if (env.AI_ENABLED !== 'true' || !key || !url) return
  const ms = Number(env.AI_TIMEOUT_MS)
  const timeout = Number.isInteger(ms) && ms > 0 && ms <= 60000 ? ms : 15000
  const model = env.AI_MODEL?.trim() || 'deepseek-flash'
  return {
    timeout,
    async complete(input, signal, prompt = systemPrompt) {
      return request(JSON.stringify(input), signal, prompt, model, 4096)
    },
    vision(image, signal, prompt) {
      return request([
        { type: 'text', text: 'Analyze this image. Return only the requested JSON object.' },
        { type: 'image_url', image_url: { url: image, detail: 'high' } },
      ], signal, prompt, 'deepseek-flash', 16384)
    },
  }

  async function request(content, signal, prompt, model, maxTokens) {
    const response = await fetch(url, {
      method: 'POST', signal, redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model, stream: false, max_tokens: maxTokens,
        ...(url.hostname === 'api.deepseek.com' ? { thinking: { type: 'disabled' } } : {}),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content },
        ],
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 429) return { limited: true }
      throw new Error('Provider unavailable')
    }
    return { raw: await readCompletion(response) }
  }
}
