const { randomBytes, timingSafeEqual } = require('node:crypto')

// One demonstration store on a single replica. No account database or client secret.
const cookie = '__Host-canacross-merchant'
const lifetime = 8 * 60 * 60

function demoAccess(env) {
  if (env.CANACROSS_PUBLIC_MENU_ENABLED !== 'true') return null
  if (env.CANACROSS_STORAGE !== 'supabase') throw Error('Public menu requires Supabase')
  const origin = env.MERCHANT_ORIGIN?.trim()
  const url = URL.parse(origin)
  if (url?.protocol !== 'https:' || url.origin !== origin) throw Error('Set MERCHANT_ORIGIN to the HTTPS origin')
  const code = Buffer.from(env.MERCHANT_DEMO_CODE?.trim() || '')
  if (code.length < 16 || code.length > 128) throw Error('Set a random MERCHANT_DEMO_CODE (16 to 128 bytes)')

  const sessions = new Map()
  let failures = 0, windowEnds = 0
  function token(req) {
    return req.headers.cookie?.split(/;\s*/).find(pair => pair.startsWith(cookie + '='))?.slice(cookie.length + 1)
  }
  function authenticated(req) {
    return (sessions.get(token(req)) || 0) > Date.now()
  }
  function sameOrigin(req) {
    return req.headers.host === url.host && req.headers.origin === origin
  }
  function setCookie(res, value, seconds) {
    res.setHeader('Set-Cookie', cookie + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + seconds)
  }
  async function session(req, res, respond, readJsonBody) {
    if (!sameOrigin(req)) return respond(res,403,{error:'Origin'})
    if (req.method === 'DELETE') {
      sessions.delete(token(req))
      setCookie(res,'',0)
      return respond(res,200,{signedIn:false})
    }
    if (req.method !== 'POST') return respond(res,405,{error:'Method'})
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(res,415,{error:'JSON required'})
    const body = await readJsonBody(req,1024)
    const now = Date.now()
    if (now >= windowEnds) {
      windowEnds = now + 60000
      failures = 0
    }
    if (failures >= 12) return respond(res,429,{error:'Try later'})
    const attempt = Buffer.from(typeof body?.code === 'string' ? body.code.trim() : '')
    if (attempt.length !== code.length || !timingSafeEqual(attempt,code)) {
      failures++
      return respond(res,401,{error:'Invalid code'})
    }
    sessions.delete(token(req))
    for (const [key,expiry] of sessions) if (expiry <= now) sessions.delete(key)
    if (sessions.size >= 16) sessions.delete(sessions.keys().next().value)
    const value = randomBytes(32).toString('hex')
    sessions.set(value,now + lifetime * 1000)
    setCookie(res,value,lifetime)
    return respond(res,200,{signedIn:true})
  }
  return { authenticated, sameOrigin, session }
}

module.exports = { demoAccess }
