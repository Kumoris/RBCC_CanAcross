import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
  config.proxy = { ...config.proxy, '/api/v1/profile': target }
}

export function demo() {
  const file = resolve(process.env.CANACROSS_HTML || '../local-canacross/frontend/offline.html')
  // Serve the existing single-file build in its offline mode, even under HTTP.
  // The embedded guide must not send a second set of recommendation requests.
  const html = existsSync(file)
    ? readFileSync(file, 'utf8').replaceAll("location.protocol==='file:'", 'true')
    : ''
  return {
    name: 'rbcc-demo',
    apply: (_config, { mode }) => mode !== 'test',
    config() {
      return { define: { __HAS_GUIDE__: JSON.stringify(Boolean(html)) } }
    },
    async configureServer(server) {
      if (html) server.middlewares.use('/canacross.html', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(html)
      })
      await connect(server, server.config.server)
    },
    async configurePreviewServer(server) {
      await connect(server, server.config.preview)
    },
    generateBundle() {
      if (html) this.emitFile({ type: 'asset', fileName: 'canacross.html', source: html })
    },
  }
}
