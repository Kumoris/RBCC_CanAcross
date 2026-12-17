const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { parseProfile } = require('../src/profile/document.js')

const dataFile = path.join(__dirname, 'data', 'current-profile.json')

function respond(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

// One shared prototype slot. Serialize writes and publish only a complete document.
function createProfileServer(file = dataFile) {
  let pending = Promise.resolve()
  function commit(write) {
    const task = pending.then(write)
    pending = task.catch(() => {})
    return task
  }

  return http.createServer(async (req, res) => {
    if (req.url !== '/api/v1/profile') return respond(res, 404, { error: 'Not found' })
    if (req.headers['sec-fetch-site'] === 'cross-site') return respond(res, 403, { error: 'Cross-site request' })
    try {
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
      let length = 0
      const parts = []
      for await (const part of req) {
        length += part.length
        if (length > 256 * 1024) return respond(res, 413, { error: 'Profile too large' })
        parts.push(part)
      }
      let profile
      try {
        profile = parseProfile(JSON.parse(Buffer.concat(parts).toString('utf8')))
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
      respond(res, 200, profile)
    } catch {
      respond(res, 500, { error: 'Profile storage unavailable' })
    }
  })
}

module.exports = { createProfileServer }
if (require.main === module) {
  const port = Number(process.env.PROFILE_PORT || 3010)
  createProfileServer().listen(port, '127.0.0.1', () => {
    console.log('Demo profile API listening on http://127.0.0.1:' + port)
  })
}
