import { createRequire } from 'node:module'
import { once } from 'node:events'

// Each Vite instance can use its own loopback port. A standalone API is optional.
async function connect(server, config) {
  let target = process.env.PROFILE_API_URL
  const database = process.env.CANACROSS_STORAGE === 'supabase'
  const loopback = ['127.0.0.1','localhost','::1'].includes(config.host)
  if (database && (target || !loopback)) throw new Error('Use dev:supabase on loopback without PROFILE_API_URL')
  if (!target) {
    const { configuredServer } = createRequire(import.meta.url)('./server.cjs')
    const localMenu = database || (process.env.LOCAL_MENU_ENABLED === '1' && loopback)
    const api = configuredServer(localMenu
      ? { directory: process.env.LOCAL_MENU_DIR || 'backend/data/local-menu-demo' }
      : undefined)
    if (database) {
      // Finish the cold read before the guest view starts its live polling.
      try {
        const meta = await api.catalogReady
        console.log('[catalog] PostgreSQL ready', meta.catalogRelease, meta.totalVenues, meta.totalDishes)
      } catch {
        api.close()
        throw new Error('Cannot load PostgreSQL catalog. Check npm run db:check and npm run db:verify.')
      }
    }
    api.listen(0, '127.0.0.1')
    await once(api, 'listening')
    server.httpServer?.once('close', () => api.close())
    target = 'http://127.0.0.1:' + api.address().port
    // Keep the browser's Host for the same-origin check on local writes.
    if (localMenu) config.proxy = { ...config.proxy, '/api/v1/local-menu': { target, changeOrigin:false } }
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
