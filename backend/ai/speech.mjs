import WebSocket, { WebSocketServer } from 'ws'
import { readEnvironment } from './provider.mjs'

export function attachSpeech(server, { key: configuredKey,
  endpoint = 'wss://api.deepgram.com/v1/listen' } = {}) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
  let lastStarts = []
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname !== '/api/v1/search/voice') return socket.destroy()
    let origin
    try { origin = new URL(req.headers.origin).host } catch { return socket.destroy() }
    if (origin !== req.headers.host) return socket.destroy()
    sockets.handleUpgrade(req, socket, head, client => {
      const fail = reason => client.close(1011, reason)
      const key = configuredKey ?? readEnvironment().DEEPGRAM_API_KEY
      if (!key) return fail('asr_not_configured')
      const now = Date.now()
      lastStarts = lastStarts.filter(time => now - time < 60000)
      if (sockets.clients.size > 3 || lastStarts.length >= 20) return fail('busy')
      lastStarts.push(now)
      const target = new URL(endpoint)
      target.search = new URLSearchParams({ model: 'nova-2', language: url.searchParams.get('lang') === 'zh' ? 'zh-CN' : 'en-US',
        interim_results: 'true', smart_format: 'true', endpointing: '300' }).toString()
      const upstream = new WebSocket(target, { headers: { Authorization: 'Token ' + key }, handshakeTimeout: 8000 })
      let closing = false
      let bytes = 0
      const timeout = setTimeout(() => fail('time_limit'), 180000)
      client.on('close', () => { clearTimeout(timeout); upstream.terminate() })
      client.on('error', () => client.terminate())
      upstream.on('open', () => client.send(JSON.stringify({ type: 'ready' })))
      client.on('message', (data, binary) => {
        if (closing || upstream.readyState !== WebSocket.OPEN) return fail('protocol_error')
        if (binary) {
          bytes += data.length
          if (bytes > 8 * 1024 * 1024 || upstream.bufferedAmount > 1024 * 1024) return fail('audio_limit')
          upstream.send(data)
        } else if (data.toString() === 'finish') {
          closing = true
          upstream.send(JSON.stringify({ type: 'CloseStream' }))
        } else fail('protocol_error')
      })
      upstream.on('message', raw => {
        if (client.readyState !== WebSocket.OPEN) return
        try {
          const event = JSON.parse(raw.toString())
          if (event.type === 'Results') {
            const text = event.channel?.alternatives?.[0]?.transcript
            if (typeof text === 'string') client.send(JSON.stringify({ type: 'text', text, final: event.is_final === true }))
          }
        } catch { fail('invalid_response') }
      })
      upstream.on('error', () => fail('provider_unavailable'))
      upstream.on('close', code => {
        if (client.readyState !== WebSocket.OPEN) return
        if (closing && code === 1000) {
          client.send(JSON.stringify({ type: 'done' }))
          client.close()
        } else fail('provider_unavailable')
      })
    })
  })
  return server
}
