import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { parseScan } from './scanContract.mjs'
import { createScanHandler } from './scanAnalyzer.mjs'
import { matchScan, nameMatcher } from './scanMatching.mjs'
import catalog from '../catalogStore.cjs'

const row = { nameZh: '虾饺', nameEn: 'Har Gow', price: 28, currency: 'CNY', needsReview: false, bbox: [80, 100, 400, 140] }
const menu = { imageType: 'menu', sourceLanguage: 'zh', dishes: [row, {
  nameZh: '艇仔粥', nameEn: 'Sampan Congee', price: 22, currency: 'CNY', needsReview: false, bbox: [80, 150, 400, 190],
}] }

describe('Scan contract', () => {
  it('preserves order, names, prices and normalized regions', () => {
    expect(parseScan(menu)).toEqual(menu)
  })
  it.each([null, [-1, 0, 100, 200], [0, 0, 1001, 500], [900, 0, 80, 32], [120, 101, 380, 139], 'invalid'])(
    'keeps all rows without unreliable geometry %j', bbox => {
      const result = parseScan({ ...menu, dishes: [row, { ...menu.dishes[1], bbox }] })
      expect(result.dishes.map(d => d.bbox)).toEqual([null, null])
    })
  it('never returns prices inferred from a plate or dishes for unsupported input', () => {
    expect(parseScan({ ...menu, imageType: 'food', dishes: [row] }).dishes[0].price).toBeNull()
    expect(parseScan({ ...menu, imageType: 'unsupported' }).dishes).toEqual([])
  })
  it.each([{ status: 'MATCHED' }, { nameZh: '¥38' }, { nameZh: 'a'.repeat(121) },
    { visibleIngredients: ['<script>'] }, { price: -4 }, { needsReview: 'false' }])('rejects %j', fields => {
    expect(() => parseScan({ ...menu, dishes: [{ ...row, ...fields }] })).toThrow()
  })
})

describe('Guangzhou recipe matching', () => {
  const store = new catalog.CatalogStore()
  let lookup
  beforeAll(async () => {
    await store.ensureLoaded()
    lookup = nameMatcher(store.dishes)
  }, 20000)
  const check = (nameZh, answers = {}, hints = [], needsReview = false) => matchScan(store, lookup, {
    profile: { answers: { completed: ['diet'], ...answers } }, dishes: [{ nameZh, hints, needsReview }],
  })[0]
  it.each([['虾饺', 'exact'], ['虾饺皇', 'alias'], ['招牌水晶鲜虾饺皇', 'normalized']])('matches %s', (name, method) => {
    expect(check(name)).toMatchObject({ method, recipe: { nameZh: '虾饺' } })
  })
  it('never strips ingredients or falls back to a less specific English translation', () => {
    const unmatched = matchScan(store, lookup, { profile: { answers: { allergy: ['peanut'] } },
      dishes: [{ nameZh: '花生酱肠粉', nameEn: 'Cheung Fun', hints: [] }] })[0]
    expect(unmatched.status).toBe('UNRECOGNIZED')
    expect(unmatched.risks[0].zh).toBe('花生')
  })
  it('preserves uncertainty on fuzzy, reviewed, missing-profile and certification checks', () => {
    expect(check('干炒牛牛河')).toMatchObject({ method: 'fuzzy', status: 'NEEDS_CONFIRMATION' })
    expect(check('双皮奶', {}, [], true).status).toBe('NEEDS_CONFIRMATION')
    expect(check('双皮奶', { completed: [] }).status).toBe('NEEDS_CONFIRMATION')
    expect(check('双皮奶', { avoid: ['餐厅须有清真认证'] }).status).toBe('NEEDS_CONFIRMATION')
  })
  it('isolates personas and preserves conflicts even with low OCR confidence', () => {
    expect(check('艇仔粥', { allergy: ['peanut'] }, [], true).status).toBe('EXCLUDED')
    expect(check('艇仔粥').status).toBe('MATCHED')
    expect(check('虾饺', { veg: '蛋奶素' }).status).toBe('EXCLUDED')
    expect(check('虾饺', { avoid: ['不吃猪肉'] }).status).toBe('EXCLUDED')
    expect(check('干炒牛河', { allergy: ['peanut'] }).status).toBe('NEEDS_CONFIRMATION')
  })
  it('treats inferred risks as possible and never mutates shared recipe evidence', () => {
    const result = check('双皮奶', { veg: '蛋奶素' }, ['Pork fat | 猪油'])
    expect(result.status).toBe('NEEDS_CONFIRMATION')
    expect(result.recipe.confirmedTags.map(t => t.id)).not.toContain('pork')
    expect(check('双皮奶', { veg: '蛋奶素' }).status).toBe('MATCHED')
  })
})

describe('Scan endpoint with offline DeepSeek fixtures', () => {
  const env = { AI_ENABLED: 'true', AI_API_KEY: 'test-key', AI_MODEL: 'text-only' }
  const photo = sharp({ create: { width: 60, height: 40, channels: 3, background: 'orange' } })
  const completion = (raw, finish_reason = 'stop') => Response.json({
    choices: [{ finish_reason, message: { role: 'assistant', content: JSON.stringify(raw) } }],
  })
  async function request(fetch, body, type = 'image/jpeg', res = new EventEmitter()) {
    const req = Readable.from([body ?? await photo.clone().jpeg().toBuffer()])
    req.method = 'POST'
    req.headers = { 'content-type': type }
    const handle = createScanHandler((_, status, data) => ({ status, data }), { fetch, env })
    return handle(req, res)
  }
  it.each(['jpeg', 'png', 'webp'])('sends one image and no profile in %s mode', async format => {
    const fetch = vi.fn(async () => completion(menu))
    expect(await request(fetch, await photo.clone().toFormat(format).toBuffer(), 'image/' + format))
      .toEqual({ status: 200, data: menu })
    expect(fetch).toHaveBeenCalledOnce()
    const body = JSON.parse(fetch.mock.calls[0][1].body)
    expect(body.model).toBe('deepseek-flash')
    expect(body.messages[1].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/)
    expect(JSON.stringify(body)).not.toMatch(/profile|test-key|answers/i)
  })
  it('rejects broken, oversized and mislabeled images before calling the provider', async () => {
    const fetch = vi.fn()
    expect((await request(fetch, Buffer.from('not jpeg'))).status).toBe(400)
    expect((await request(fetch, await photo.clone().png().toBuffer())).status).toBe(400)
    expect((await request(fetch, Buffer.alloc(4 * 1024 * 1024 + 1))).status).toBe(413)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('rejects incomplete and malformed output and propagates rate limiting', async () => {
    expect((await request(async () => completion(menu, 'length'))).status).toBe(502)
    expect((await request(async () => completion({}))).status).toBe(502)
    expect((await request(async () => new Response('', { status: 429 }))).status).toBe(429)
  })
  it('returns a timeout without attempting a second completion', async () => {
    const timer = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal)
    const fetch = vi.fn(async () => {
      timer.abort()
      return completion(menu)
    })
    try {
      expect((await request(fetch)).status).toBe(504)
      expect(fetch).toHaveBeenCalledOnce()
    } finally {
      timeout.mockRestore()
    }
  })
  it('aborts the upstream call on disconnect', async () => {
    const res = new EventEmitter()
    let signal
    const result = await request(async (_, init) => {
      signal = init.signal
      res.emit('close')
      return completion(menu)
    }, undefined, 'image/jpeg', res)
    expect(signal.aborted).toBe(true)
    expect(result).toBeUndefined()
  })
})
