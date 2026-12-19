import { createRequire } from 'node:module'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseEnv } from 'node:util'

// Read database settings on the server only. Each local profile can point to
// the same connection file without copying credentials between worktrees.
export function previewCatalogEnv(root, env = process.env) {
  const local = resolve(root, '.env.local')
  const settings = existsSync(local) ? parseEnv(readFileSync(local, 'utf8')) : {}
  const shared = env.CANACROSS_CATALOG_ENV_FILE || settings.CANACROSS_CATALOG_ENV_FILE
  const file = shared ? resolve(root, shared) : local
  const db = shared ? parseEnv(readFileSync(file, 'utf8')) : settings
  const url = env.SUPABASE_DB_URL || db.SUPABASE_DB_URL
  if (!url?.trim()) {
    if (shared) throw new Error('Set SUPABASE_DB_URL in the configured catalog file.')
    return
  }
  const ca = env.SUPABASE_DB_CA_FILE || db.SUPABASE_DB_CA_FILE
  return {
    SUPABASE_DB_URL: url,
    SUPABASE_DB_CA_FILE: ca && resolve(env.SUPABASE_DB_CA_FILE ? root : dirname(file), ca),
    SUPABASE_DB_CA_PEM: env.SUPABASE_DB_CA_PEM || db.SUPABASE_DB_CA_PEM,
  }
}

// Each Vite instance can use its own loopback port. A standalone API is optional.
async function connect(server, config) {
  let target = process.env.PROFILE_API_URL
  const database = process.env.CANACROSS_STORAGE === 'supabase'
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(config.host ?? 'localhost')
  if (database && (target || !loopback)) throw new Error('Use dev:supabase on loopback without PROFILE_API_URL')
  if (!target) {
    const require = createRequire(import.meta.url)
    const { configuredServer } = require('./server.cjs')
    const localMenu = database || (process.env.LOCAL_MENU_ENABLED === '1' && loopback)
    const settings = loopback && !localMenu && previewCatalogEnv(server.config.root)
    const pool = settings && require('./database/connection.cjs').createPool(settings)
    const api = configuredServer(pool ? { pool, catalogOnly: true } : localMenu
      ? { directory: process.env.LOCAL_MENU_DIR || 'backend/data/local-menu-demo' }
      : undefined)
    if (pool) api.once('close', () => pool.end())
    if (database || pool) {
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
  config.proxy = { ...config.proxy, '/api/ready': target, '/api/v1/search/voice': { target, ws: true }, '/api/v1': target }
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
