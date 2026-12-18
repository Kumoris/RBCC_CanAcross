import { createRequire } from 'node:module'
import { once } from 'node:events'

// Each Vite instance can use its own loopback port. A standalone API is optional.
async function connect(server, config) {
  let target = process.env.PROFILE_API_URL
  if (!target) {
    const { createProfileServer } = createRequire(import.meta.url)('./server.cjs')
    const api = createProfileServer(process.env.PROFILE_FILE)
    api.listen(0, '127.0.0.1')
    await once(api, 'listening')
    server.httpServer?.once('close', () => api.close())
    target = 'http://127.0.0.1:' + api.address().port
  }
  config.proxy = { ...config.proxy, '/api/v1/search/voice': { target, ws: true }, '/api/v1': target }
}

export function demo() {
  return {
    name: 'rbcc-demo',
    apply: (_config, { mode }) => mode !== 'test',
    async configureServer(server) {
      await connect(server, server.config.server)
    },
    async configurePreviewServer(server) {
      await connect(server, server.config.preview)
    },
  }
}
