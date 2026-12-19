const { readFileSync } = require('node:fs')
const { Pool } = require('pg')

// Deliberately do not pass an unparsed URI to pg. URI sslmode parameters
// must never disable peer verification or replace our explicit root CA.
function connectionOptions(env) {
  const value = env.SUPABASE_DB_URL?.trim()
  if (!value || value.includes('[YOUR-PASSWORD]')) throw new Error('Set SUPABASE_DB_URL in .env.local')
  let url, password, user
  try {
    url = new URL(value)
    user = decodeURIComponent(url.username)
    password = decodeURIComponent(url.password)
  } catch {
    throw new Error('Invalid SUPABASE_DB_URL. URL-encode the password.')
  }
  const host = url.hostname
  const local = ['localhost','127.0.0.1','[::1]'].includes(host)
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !user || !password ||
      !/^\/[\w-]+$/.test(url.pathname) || url.hash ||
      (!local && !/^(?:[\w-]+\.pooler\.supabase\.com|db\.[\w-]+\.supabase\.co)$/.test(host))) {
    throw new Error('Expected a Supabase PostgreSQL URI or a loopback test database')
  }
  const port = Number(url.port || 5432)
  if (!local && port !== 5432) throw new Error('Use the Session pooler or Direct connection on port 5432')
  const ssl = local ? false : { rejectUnauthorized:true }
  const pem = env.SUPABASE_DB_CA_PEM?.trim()
  if (ssl && pem) ssl.ca = pem.replaceAll('\\n', '\n')
  else if (ssl && env.SUPABASE_DB_CA_FILE) ssl.ca = readFileSync(env.SUPABASE_DB_CA_FILE, 'utf8')
  return { host:host === '[::1]' ? '::1' : host, port, database:url.pathname.slice(1), user, password, ssl,
    application_name:'canacross', max:4, connectionTimeoutMillis:12000, idleTimeoutMillis:30000 }
}

function createPool(env = process.env) {
  const pool = new Pool(connectionOptions(env))
  pool.on('error', error => console.error('[database] Connection lost', error.code || 'unavailable'))
  return pool
}

async function transaction(pool, work) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

module.exports = { connectionOptions, createPool, transaction }
