const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')

const venueId = 'GZ_M_RONGJI'
const prefix = 'M_RONGJI_'
const fields = ['ingredients', 'cookingOil', 'broth', 'sauces', 'allergens', 'method', 'crossContact']
const samples = new Set(['chow-fun','congee','douhua','fish','gai-lan','har-gow','pork-buns','pudding','rolls','tarts','turnip-cake','wonton']
  .map(id => '/images/' + id + '.webp'))
const imageRoute = '/api/v1/local-menu/images/'
const invalid = (statusCode = 422, message = 'Invalid published dish') => {
  throw Object.assign(new Error(message), { statusCode })
}
function record(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !keys.includes(k))) invalid()
}
function label(s, max = 100) {
  if (typeof s !== 'string' || s.length > max) invalid()
  return s.trim()
}
function readFields(dish) {
  record(dish, ['nameZh', 'nameEn', 'priceFen', 'category', 'facts', 'imageRef'])
  const nameZh = label(dish.nameZh ?? '')
  const nameEn = label(dish.nameEn ?? '')
  const { priceFen, category } = dish
  if (!(nameZh || nameEn) || !Number.isSafeInteger(priceFen) || priceFen < 0 ||
      !['dimSum','rice','dessert','main','drink','other'].includes(category)) invalid()
  const facts = {}
  record(dish.facts, fields)
  for (const key of fields) {
    const f = dish.facts[key]
    if (f === undefined) continue
    record(f, ['value','status'])
    const value = label(f.value, 1000)
    if (!['confirmed','suggested','unknown'].includes(f.status) ||
        (!value && f.status !== 'unknown')) invalid()
    if (value) facts[key] = { value, status:f.status }
  }
  return { nameZh, nameEn, priceFen, category, facts }
}

function photo(ref, previous) {
  if (ref == null) return { imageRef: null }
  if (typeof ref !== 'string') invalid()
  if (samples.has(ref) || ref === previous?.imageRef) return { imageRef:ref }
  const match = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(ref)
  if (!match) invalid(415, 'Unsupported image')
  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length > 256 * 1024) invalid(413, 'Image too large')
  const jpeg = match[1] === 'jpeg'
  if (bytes.length < 16 || (jpeg
    ? bytes.readUIntBE(0,3) !== 0xffd8ff || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
    : bytes.toString('ascii',0,4) !== 'RIFF' || bytes.toString('ascii',8,12) !== 'WEBP')) invalid(415, 'Invalid image')
  const file = createHash('sha256').update(bytes).digest('hex') + (jpeg ? '.jpg' : '.webp')
  return { imageRef:imageRoute + file, file, bytes }
}

async function atomicWrite(target, contents) {
  const tmp = target + '.' + randomUUID() + '.tmp'
  await fs.mkdir(path.dirname(target), { recursive:true })
  try {
    await fs.writeFile(tmp, contents, { mode:0o600 })
    await fs.rename(tmp, target)
  } finally {
    await fs.rm(tmp, {force:true}).catch(() => {})
  }
}

// Shared validation, image normalization, idempotency and revision checks for both stores.
function prepareChange(old, id, expected, dish) {
  if (!/^[\w-]{1,90}$/.test(id) || !Number.isSafeInteger(expected) || expected < 0) invalid()
  const prior = old.items.find(item => item.localDishId === id)
  const dishId = prefix + id
  let next, image
  const reply = (revision, created = false) => ({ revision, dishId, created, publishedAt:next?.publishedAt ?? null })
  if (dish !== null) {
    const fields = readFields(dish)
    image = photo(dish.imageRef, prior)
    next = { ...fields, imageRef:image.imageRef, dishId, localDishId:id, publishedAt:prior?.publishedAt }
    if (isDeepStrictEqual(next, prior)) return { result:reply(old.revision) }
    next.publishedAt = new Date().toISOString()
  } else if (!prior) return { result:reply(old.revision) }
  if (expected !== old.revision) invalid(409, 'Menu changed. Review the current version.')
  const items = old.items.filter(item => item.localDishId !== id)
  if (next) items.unshift(next)
  const updated = { ...old, items, revision:old.revision + 1 }
  return { updated, prior, next, image, result:reply(updated.revision, !prior) }
}

// One local writer. Keep the previous immutable snapshot available while committing.
function createLocalMenu(directory) {
  const target = path.join(directory, 'published.json')
  const pictures = path.join(directory, 'images')
  let state, queue = Promise.resolve()
  async function read() {
    if (state) return state
    try {
      const data = JSON.parse(await fs.readFile(target, 'utf8'))
      if (data.venueId !== venueId || data.schemaVersion !== 1 || !Number.isSafeInteger(data.revision) ||
          !Array.isArray(data.items)) invalid(503)
      for (const row of data.items) {
        if (!/^[\w-]{1,90}$/.test(row.localDishId) || row.dishId !== prefix + row.localDishId) invalid(503)
        const {localDishId, dishId, publishedAt, ...dish} = row
        readFields(dish)
        if (dish.imageRef && !samples.has(dish.imageRef) &&
            !/^\/api\/v1\/local-menu\/images\/[a-f0-9]{64}\.(jpg|webp)$/.test(dish.imageRef)) invalid(503)
      }
      return state ??= data
    } catch (e) {
      if (e.code !== 'ENOENT') invalid(503, 'Cannot read published menu')
      return state ??= { schemaVersion:1, revision:0, venueId, items:[] }
    }
  }
  async function write(id, expected, dish) {
    const old = await read()
    const {updated, prior, image, result} = prepareChange(old, id, expected, dish)
    if (!updated) return result
    try {
      if (image?.bytes) await atomicWrite(path.join(pictures,image.file), image.bytes)
      await atomicWrite(target, JSON.stringify(updated))
    } catch {
      if (image?.file && !old.items.some(i=>i.imageRef===image.imageRef)) {
        await fs.rm(path.join(pictures,image.file), {force:true}).catch(()=>{})
      }
      invalid(503, 'Could not save menu')
    }
    state = updated
    if (prior?.imageRef?.startsWith(imageRoute) && !updated.items.some(i=>i.imageRef===prior.imageRef)) {
      await fs.rm(path.join(pictures, path.basename(prior.imageRef)), {force:true}).catch(()=>{})
    }
    return result
  }
  return {
    read,
    change(id, expected, dish) {
      const job = queue.then(()=>write(id, expected, dish))
      queue = job.catch(()=>{})
      return job
    },
    async image(file) {
      const snapshot = await read()
      if (!/^[a-f0-9]{64}\.(jpg|webp)$/.test(file) ||
          !snapshot.items.some(item=>item.imageRef === imageRoute+file)) return null
      return fs.readFile(path.join(pictures,file)).catch(()=>null)
    },
  }
}

function localRequest(req) {
  const host = req.headers.host || ''
  const origin = req.headers.origin
  const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
  const sameOrigin = origin === 'http://' + host
  return localHost && ((req.method === 'GET' && !origin) || sameOrigin) &&
    ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
}

async function handleLocalMenu(menu, route, req, res, respond, readJsonBody, merchantAuth) {
  if (merchantAuth) {
    if (route === '/session') return merchantAuth.session(req,res,respond,readJsonBody)
    if (req.method !== 'GET') {
      if (!await merchantAuth.authenticated(req)) return respond(res,401,{error:'Sign in required'})
      if (!merchantAuth.sameOrigin(req)) return respond(res,403,{error:'Origin'})
    }
  } else if (!localRequest(req)) {
    return respond(res,403,{error:'Local demo only'})
  }
  if (req.method === 'GET') {
    if (route === '' || route === '/version') {
      if (route && menu.version) return respond(res,200,{venueId,revision:await menu.version()})
      const data = await menu.read()
      if (!route && merchantAuth) {
        if (await merchantAuth.authenticated(req)) return respond(res,200,{...data,access:'merchant'})
        const items = data.items.map(({dishId,nameZh,nameEn,priceFen,category,imageRef,facts,publishedAt}) =>
          ({dishId,nameZh,nameEn,priceFen,category,imageRef,facts,publishedAt}))
        return respond(res,200,{venueId,revision:data.revision,items,access:'guest'})
      }
      return respond(res,200,route ? { venueId,revision:data.revision } : data)
    }
    if (route.startsWith('/images/')) {
      const data = await menu.image(route.slice(8))
      if (data) {
        res.writeHead(200,{'Content-Type':route.endsWith('.jpg')?'image/jpeg':'image/webp',
          'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
        return res.end(data)
      }
    }
    return respond(res,404,{error:'Not found'})
  }
  const id = /^\/dishes\/([\w-]{1,90})$/.exec(route)?.[1]
  if (!id) return respond(res,400,{error:'Invalid dish ID'})
  let result
  if (req.method === 'PUT') {
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') invalid(415,'Expected JSON')
    const body = await readJsonBody(req)
    record(body,['dish','expectedRevision'])
    if (!body.dish) invalid()
    result = await menu.change(id,body.expectedRevision,body.dish)
  } else if (req.method === 'DELETE') {
    const tag = /^"(\d+)"$/.exec(req.headers['if-match'] || '')
    if (!tag) invalid(400,'Expected If-Match')
    result = await menu.change(id,Number(tag[1]),null)
  } else return respond(res,405,{error:'Use PUT or DELETE'})
  respond(res,result.created ? 201 : 200,result)
}
module.exports = {createLocalMenu, handleLocalMenu, venueId, prefix, prepareChange, imageRoute}
