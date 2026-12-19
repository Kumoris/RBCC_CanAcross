const { randomBytes } = require('node:crypto')

const cookie = '__Host-canacross-merchant'
const lifetime = 8 * 60 * 60

// Only the hosted Rong Ji menu uses this account. Supabase tokens stay on the
// single Node instance. The browser only gets an opaque, revocable session ID.
function merchantAccess(env, send = fetch) {
  if (env.CANACROSS_PUBLIC_MENU_ENABLED !== 'true') return null
  if (env.CANACROSS_STORAGE !== 'supabase') throw Error('Public menu requires Supabase')
  const origin = env.MERCHANT_ORIGIN?.trim()
  const url = URL.parse(origin)
  if (url?.protocol !== 'https:' || url.origin !== origin) throw Error('Set MERCHANT_ORIGIN to the HTTPS origin')
  const project = env.SUPABASE_URL?.trim()
  const apikey = env.SUPABASE_PUBLISHABLE_KEY?.trim()
  const merchantId = env.MERCHANT_AUTH_USER_ID?.trim()
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)) throw Error('Set SUPABASE_URL to the project HTTPS origin')
  if (!/^sb_publishable_[\w-]+$/.test(apikey)) throw Error('Set SUPABASE_PUBLISHABLE_KEY')
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(merchantId)) throw Error('Set MERCHANT_AUTH_USER_ID to the merchant UID')

  const sessions = new Map()
  let attempts = 0, windowEnds = 0
  function token(req) {
    return req.headers.cookie?.split(/;\s*/).find(pair => pair.startsWith(cookie + '='))?.slice(cookie.length + 1)
  }
  function sameOrigin(req) {
    return req.headers.host === url.host && req.headers.origin === origin
  }
  function setCookie(res, value, seconds) {
    res.setHeader('Set-Cookie', cookie + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + seconds)
  }
  async function revoke(accessToken) {
    if (!accessToken) return
    // Local logout cannot depend on the availability of the remote service.
    try {
      await send(project+'/auth/v1/logout?scope=local', {
        method:'POST', headers:{apikey, Authorization:'Bearer '+accessToken},
        signal:AbortSignal.timeout(3000), redirect:'error',
      })
    } catch { /* The browser session has already been invalidated. */ }
  }
  async function grant(type, credentials) {
    try {
      const res = await send(project+'/auth/v1/token?grant_type='+type, {
        method:'POST', headers:{apikey,'Content-Type':'application/json'},
        body:JSON.stringify(credentials), signal:AbortSignal.timeout(7000), redirect:'error',
      })
      if (!res.ok) {
        if (res.status === 429) return {status:429}
        return {status: [400,422].includes(res.status) ? 401 : 503}
      }
      const data = await res.json()
      if (!data?.access_token || !data.refresh_token || !(data.expires_in > 0)) return {status:503}
      // Only trust the identity returned by Auth, never the submitted email or metadata.
      if (data.user?.id !== merchantId || !data.user.email_confirmed_at) {
        void revoke(data.access_token)
        return {status:401}
      }
      return {status:200, auth:{
        access:data.access_token, refresh:data.refresh_token, expires:Date.now()+data.expires_in*1000,
      }}
    } catch { return {status:503} }
  }
  function remove(id) {
    const state = sessions.get(id)
    sessions.delete(id)
    return revoke(state?.auth.access)
  }
  async function authenticated(req) {
    const id = token(req)
    const state = sessions.get(id)
    if (!state) return false
    if (state.until <= Date.now()) {
      void remove(id)
      return false
    }
    if (state.auth.expires > Date.now()+30000) return true
    // Refresh tokens rotate. Concurrent menu and AI requests must share one grant.
    state.refreshing ??= grant('refresh_token',{refresh_token:state.auth.refresh}).then(result => {
      state.refreshing = null
      if (sessions.get(id) !== state) {
        void revoke(result.auth?.access)
        return false
      }
      if (result.status === 401) sessions.delete(id)
      if (!result.auth) return false
      state.auth = result.auth
      return state.until > Date.now()
    })
    return state.refreshing
  }
  async function session(req, res, respond, readJsonBody) {
    if (!sameOrigin(req)) return respond(res,403,{error:'Origin'})
    if (req.method === 'DELETE') {
      setCookie(res,'',0)
      await remove(token(req))
      return respond(res,200,{signedIn:false})
    }
    if (req.method !== 'POST') return respond(res,405,{error:'Method'})
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(res,415,{error:'JSON required'})
    const body = await readJsonBody(req,2048)
    const email = typeof body?.email === 'string' ? body.email.trim() : ''
    const password = body?.password
    if (!email || typeof password !== 'string' || !password) return respond(res,401,{error:'Invalid credentials'})
    const now = Date.now()
    if (now >= windowEnds) {
      windowEnds = now + 60000
      attempts = 0
    }
    if (++attempts > 12) return respond(res,429,{error:'Try later'})
    const result = await grant('password',{email,password})
    if (!result.auth) return respond(res,result.status,{error:result.status===401?'Invalid credentials':'Try later'})
    void remove(token(req))
    for (const [key,state] of sessions) if (state.until <= now) void remove(key)
    if (sessions.size >= 16) void remove(sessions.keys().next().value)
    const value = randomBytes(32).toString('hex')
    sessions.set(value,{until:Date.now()+lifetime*1000,auth:result.auth})
    setCookie(res,value,lifetime)
    return respond(res,200,{signedIn:true})
  }
  return { authenticated, sameOrigin, session }
}

module.exports = { merchantAccess }
