const { attachSpeech } = require('./ai/speech.mjs')
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { parseProfile } = require('../src/profile/document.js')
const { CatalogStore } = require('./catalogStore.cjs')
const { createLocalMenu, handleLocalMenu } = require('./localMenuStore.cjs')
const { createPool } = require('./database/connection.cjs')
const { createDatabaseMenu } = require('./database/menu.cjs')
const { readCatalog, serveCatalogImage } = require('./database/catalog.cjs')
const { createTasteCatalogHandler } = require('./tasteCatalog.cjs')
const { createInterpretHandler } = require('./ai/dietaryParser.mjs')

const { createScanHandler } = require('./ai/scanAnalyzer.mjs')
const { createMatchHandler } = require('./ai/scanMatching.mjs')

const dataFile = path.join(__dirname, 'data', 'current-profile.json')

function respond(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readJsonBody(req, maxBytes = 512 * 1024) {
  let length = 0
  const parts = []
  for await (const part of req) {
    length += part.length
    if (length > maxBytes) {
      const err = new Error('Payload too large')
      err.statusCode = 413
      throw err
    }
    parts.push(part)
  }
  const text = Buffer.concat(parts).toString('utf8').trim()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    const err = new Error('Invalid JSON body')
    err.statusCode = 400
    throw err
  }
}

// The visitor profile stays local even when the public catalog uses Supabase.
function createProfileServer(file = dataFile, catalogDir = process.env.CATALOG_DATA_DIR, aiOptions, localOptions) {
  const interpret = createInterpretHandler({ readJsonBody, respond }, aiOptions)
  const { searchTask } = require('./ai/searchIntent.mjs')
  const { createCatalogAgent } = require('./ai/catalogAgent.mjs')
  const interpretSearch = createInterpretHandler({ readJsonBody, respond }, aiOptions, searchTask)
  let pending = Promise.resolve()
  const pool = localOptions?.pool
  const hosted = localOptions?.hosted
  const merchantAuth = localOptions?.merchantAuth
  // Gate the shared store itself, including catalog venue and dish lookups.
  const localMenu = localOptions?.catalogOnly || (hosted && !merchantAuth) ? undefined : pool ? createDatabaseMenu(pool)
    : localOptions?.directory && createLocalMenu(localOptions.directory)
  const store = new CatalogStore(catalogDir, localMenu, pool ? () => readCatalog(pool) : undefined)
  const scan = createScanHandler(respond, aiOptions)
  const match = createMatchHandler(store, readJsonBody, respond)
  const searchChat = createInterpretHandler({ readJsonBody, respond }, aiOptions, createCatalogAgent(store))
  const tasteCatalog = createTasteCatalogHandler(store)
  // Pre-warm catalog in the background so first request is instant.
  const ready = store.ensureLoaded()
  ready.catch(err => {
    console.error('[catalog] Failed to load Guangzhou catalog:', pool ? err.code || 'Check npm run db:check' : err.message)
  })

  function commit(write) {
    const task = pending.then(write)
    pending = task.catch(() => {})
    return task
  }

  const server = http.createServer(async (req, res) => {
    if (req.headers['sec-fetch-site'] === 'cross-site') return respond(res, 403, { error: 'Cross-site request' })
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = parsedUrl.pathname

    try {
      if (req.method === 'GET' && pathname === '/api/health') return respond(res,200,{ok:true})
      if (req.method === 'GET' && pathname === '/api/ready') {
        const meta = await store.ensureLoaded()
        if (pool && meta.catalogSource !== 'postgres') return respond(res,503,{ok:false})
        if (localMenu?.version) await localMenu.version()
        else if (pool) await pool.query('select 1')
        return respond(res,200,{ok:true,storage:pool?'postgres':'file',publicMenu:!!merchantAuth,
          catalogRelease:meta.catalogRelease,commit:process.env.RAILWAY_GIT_COMMIT_SHA})
      }
      if (pathname === '/api/v1/scan/analyze') return await scan(req, res)
      if (pathname === '/api/v1/scan/match') return await match(req, res)
      if (pool && req.method === 'GET') {
        const image = /^\/api\/v1\/catalog\/images\/([a-f0-9]{64})\.webp$/.exec(pathname)
        if (image) return await serveCatalogImage(pool,image[1],res)
      }
      const localPath = '/api/v1/local-menu'
      if (localMenu && (pathname === localPath || pathname.startsWith(localPath + '/'))) {
        return await handleLocalMenu(localMenu, pathname.slice(localPath.length), req, res, respond, readJsonBody, merchantAuth)
      }
      if (pathname === '/api/v1/search/chat') return await searchChat(req, res)
      if (pathname === '/api/v1/search/interpret') return await interpretSearch(req, res)
      if (req.url === '/api/v1/dietary/interpret') return await interpret(req, res)
      if (pathname === '/api/v1/taste-of-home/catalog' && req.method === 'GET') return await tasteCatalog(req, res)

      // ---- 1. Profile CRUD (/api/v1/profile) ----
      if (pathname === '/api/v1/profile') {
        if (hosted) return respond(res,404,{error:'Browser profiles only'})
        if (req.method === 'GET') {
          await pending
          const data = await fs.readFile(file, 'utf8').catch(error => {
            if (error.code === 'ENOENT') return null
            throw error
          })
          return respond(res, 200, data === null ? null : parseProfile(JSON.parse(data)))
        }
        if (req.method === 'DELETE') {
          await commit(() => fs.rm(file, { force: true }))
          return respond(res, 200, null)
        }
        if (req.method !== 'PUT') return respond(res, 405, { error: 'Use GET, PUT or DELETE' })
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
          return respond(res, 415, { error: 'Expected application/json' })
        }
        let rawBody
        try {
          rawBody = await readJsonBody(req, 256 * 1024)
        } catch (err) {
          return respond(res, err.statusCode || 400, { error: err.message })
        }
        let profile
        try {
          profile = parseProfile(rawBody)
        } catch {
          return respond(res, 400, { error: 'Invalid v2 profile' })
        }
        await commit(async () => {
          await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
          const tmp = file + '.' + randomUUID() + '.tmp'
          try {
            await fs.writeFile(tmp, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600 })
            await fs.rename(tmp, file)
          } finally {
            await fs.rm(tmp, { force: true })
          }
        })
        return respond(res, 200, profile)
      }

      // ---- 2. Real Guangzhou Catalog & Distance Query API (/api/v1/catalog/*) ----
      if (pathname === '/api/v1/catalog/meta' && req.method === 'GET') {
        const meta = await store.ensureLoaded()
        return respond(res, 200, merchantAuth ? {...meta,publicMenu:true} : meta)
      }

      if (pathname === '/api/v1/catalog/venues/query' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const result = await store.queryVenues(body)
        return respond(res, 200, result)
      }

      if (pathname.startsWith('/api/v1/catalog/venues/') && (req.method === 'GET' || req.method === 'POST')) {
        const venueId = decodeURIComponent(pathname.slice('/api/v1/catalog/venues/'.length))
        const body = req.method === 'POST'
          ? await readJsonBody(req)
          : { lat: parsedUrl.searchParams.get('lat'), lon: parsedUrl.searchParams.get('lon') }
        const detail = await store.getVenueDetail(venueId, body)
        if (!detail) return respond(res, 404, { error: 'Venue not found' })
        return respond(res, 200, detail)
      }

      if (pathname === '/api/v1/catalog/dishes/query' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const result = await store.queryDishes(body)
        return respond(res, 200, result)
      }

      if (pathname.startsWith('/api/v1/catalog/dishes/') && (req.method === 'GET' || req.method === 'POST')) {
        const dishId = decodeURIComponent(pathname.slice('/api/v1/catalog/dishes/'.length))
        const body = req.method === 'POST'
          ? await readJsonBody(req)
          : {
              lat: parsedUrl.searchParams.get('lat'),
              lon: parsedUrl.searchParams.get('lon'),
              radiusKm: parsedUrl.searchParams.get('radiusKm'),
            }
        const detail = await store.getDishDetail(dishId, body)
        if (!detail) return respond(res, 404, { error: 'Dish not found' })
        return respond(res, 200, detail)
      }

      return respond(res, 404, { error: 'Not found' })
    } catch (err) {
      if (err && err.statusCode) return respond(res, err.statusCode, { error: err.message })
      if (pool) {
        console.error('[server] Request failed', pathname, err.code || 'unavailable')
        return respond(res, 503, { error: 'Service unavailable' })
      }
      console.error('[server] Error handling', pathname, err)
      return respond(res, 500, { error: 'Server error' })
    }
  })
  server.catalogReady = ready
  return attachSpeech(server)
}

function configuredServer(localOptions) {
  if (process.env.CANACROSS_STORAGE !== 'supabase') {
    return createProfileServer(process.env.PROFILE_FILE, undefined, undefined, localOptions)
  }
  const pool = createPool()
  const server = createProfileServer(process.env.PROFILE_FILE, undefined, undefined, {...localOptions,pool})
  server.once('close', () => pool.end())
  return server
}

module.exports = { createProfileServer, configuredServer, attachSpeech }
if (require.main === module) {
  const port = Number(process.env.PROFILE_PORT || 3010)
  configuredServer().listen(port, '127.0.0.1', () => {
    console.log('Beyond the Menu API listening on http://127.0.0.1:' + port)
  })
}
