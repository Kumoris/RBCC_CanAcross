import { once } from 'node:events'
import { createServer } from 'node:http'
import WebSocket, { WebSocketServer } from 'ws'
import { expect, it } from 'vitest'
import { attachSpeech } from './speech.mjs'

it('forwards microphone frames and drains final results before signalling done', async () => {
  const provider = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await once(provider, 'listening')
  let frames = 0
  provider.on('connection', ws => ws.on('message', (data, binary) => {
    if (binary) frames++
    ws.send(JSON.stringify({ type: 'Results', is_final: !binary,
      channel: { alternatives: [{ transcript: binary ? 'hello' : 'hello world' }] } }))
    if (!binary) ws.close(1000)
  }))
  const server = attachSpeech(createServer(), { key: 'test', endpoint: 'ws://127.0.0.1:' + provider.address().port })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const host = '127.0.0.1:' + server.address().port
  const client = new WebSocket('ws://' + host + '/api/v1/search/voice', { origin: 'http://' + host })
  const events = []
  client.on('message', raw => {
    const event = JSON.parse(raw)
    events.push(event)
    if (event.type === 'ready') client.send(Buffer.from([1, 2, 3]))
    if (event.type === 'text' && !event.final) client.send('finish')
  })
  try {
    await once(client, 'close')
    expect(frames).toBe(1)
    expect(events).toEqual([{ type: 'ready' }, { type: 'text', text: 'hello', final: false },
      { type: 'text', text: 'hello world', final: true }, { type: 'done' }])
  } finally {
    client.terminate()
    server.close()
    provider.close()
  }
})
