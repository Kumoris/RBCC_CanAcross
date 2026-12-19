// Start the local merchant app before running node tests/media.mjs.
// Both cases use Chromium's synthetic devices, never the machine's camera or mic.
import assert from 'node:assert/strict'
import { chromium, executablePath } from './screen.mjs'
import { fileURLToPath } from 'node:url'

const url = new URL(process.env.APP_URL || 'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname), 'Use a local test origin')
const fixture = fileURLToPath(new URL('../public/images/rolls.webp', import.meta.url))

// Wait for a committed draft instead of sleeping for a guessed save delay.
async function reloadDraft(page, field, prefix) {
  await page.waitForFunction(async ({ field, prefix }) => {
    const id=location.hash.split('/').at(-1)
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('canacross-merchant')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      return await new Promise((resolve, reject) => {
        const req = db.transaction('work').objectStore('work').get('v1')
        req.onsuccess = () => resolve(req.result?.drafts.some(d => d.id === id && d.input[field]?.startsWith(prefix)))
        req.onerror = () => reject(req.error)
      })
    } finally { db.close() }
  }, {field, prefix}, {polling:100})
  await page.reload()
  await page.locator('.capture').waitFor()
}

async function denied(page, capture) {
  const permissions = await page.evaluate(async () =>
    Promise.all(['camera','microphone'].map(async name => (await navigator.permissions.query({name})).state)))
  assert.deepEqual(permissions, ['denied','denied'])
  await capture.getByRole('button',{name:/^(打开相机|Open camera)$/}).click()
  assert.match(await capture.getByRole('alert').innerText(), /无法打开相机|Camera unavailable/)
  assert.equal(await capture.locator('video').count(),0)
  await capture.locator('input[type=file]').setInputFiles(fixture)
  const photo = capture.locator('.cap-preview img')
  await photo.waitFor()
  assert.equal(await capture.getByRole('alert').count(),0)
  const uploaded = await photo.getAttribute('src')
  assert.match(uploaded.slice(0,32), /^data:image\/webp;base64,/)
  await reloadDraft(page,'photo','data:image/webp')
  assert.ok(uploaded === await photo.getAttribute('src'), 'Uploaded image should be restored')
  assert.ok(await photo.evaluate(async img => { await img.decode(); return img.naturalWidth > 0 }))

  await capture.getByRole('button',{name:/^(语音|Voice)$/}).click()
  await capture.getByRole('button',{name:/^(开始录音|Start recording)$/}).click()
  assert.match(await capture.getByRole('alert').innerText(), /无法录音|Microphone unavailable/)
  await capture.getByRole('button',{name:/^(文字|Text)$/}).click()
  assert.equal(await capture.getByRole('alert').count(),0)
  const note = '手工补录 · Test dish ¥12'
  await capture.locator('textarea').fill(note)
  await reloadDraft(page, 'text', note)
  await capture.getByRole('button',{name:/^(拍照|Camera)$/}).click()
  assert.ok(uploaded === await photo.getAttribute('src'), 'Text should not erase the uploaded image')
  await capture.getByRole('button',{name:/^(文字|Text)$/}).click()
  assert.equal(await capture.locator('textarea').inputValue(),note)
  console.log('PASS — camera and microphone denied, image upload, text fallback and draft reload')
}

async function granted(page, capture) {
  await capture.getByRole('button',{name:/^(打开相机|Open camera)$/}).click()
  await page.waitForFunction(() => document.querySelector('.capture video')?.videoWidth > 0)
  const track = await capture.locator('video').evaluateHandle(video => video.srcObject.getVideoTracks()[0])
  assert.equal(await track.evaluate(t => t.readyState), 'live')
  await capture.getByRole('button',{name:/^(拍摄|Take photo)$/}).click()
  assert.equal(await track.evaluate(t => t.readyState),'ended')
  await track.dispose()
  const photo = capture.locator('.cap-preview img')
  const photoData = await photo.getAttribute('src')
  assert.match(photoData.slice(0,32), /^data:image\/jpeg;base64,/)
  const size = await photo.evaluate(async image => {
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  })
  assert.ok(size.every(n => n > 0))
  const voice = capture.getByRole('button',{name:/^(语音|Voice)$/})
  await voice.click()
  await capture.getByRole('button',{name:/^(开始录音|Start recording)$/}).click()
  // Wait for the app's timer to advance before stopping the actual MediaRecorder.
  await capture.getByRole('button',{name:/^(停止录音|Stop) [1-9]\d*s/}).click()
  const audio = capture.locator('audio')
  const recorded = await audio.getAttribute('src')
  assert.match(recorded.slice(0,32), /^data:audio\//)
  await reloadDraft(page,'audio','data:audio/')
  await capture.getByRole('button',{name:/^(拍照|Camera)$/}).click()
  assert.ok(photoData === await photo.getAttribute('src'), 'Recording should preserve the captured photo')
  await voice.click()
  assert.ok(recorded === await audio.getAttribute('src'), 'Reload should preserve the captured audio')

  // A MediaRecorder WebM stream can report Infinity before playback. Decode the
  // exact saved bytes for a reliable duration and separately verify playback.
  const result = await audio.evaluate(async el => {
    const bytes = await (await fetch(el.src)).arrayBuffer()
    const offline = new OfflineAudioContext(1, 1, 48000)
    const decoded = await offline.decodeAudioData(bytes)
    el.muted = true
    await el.play()
    await new Promise((resolve, reject) => {
      if (el.currentTime > 0.1) return resolve()
      const timer = setTimeout(() => reject(new Error('Playback never advanced')), 5000)
      const advance = () => {
        if (el.currentTime <= 0.1) return
        el.removeEventListener('timeupdate',advance)
        clearTimeout(timer)
        resolve()
      }
      el.addEventListener('timeupdate', advance)
    })
    el.pause()
    return { duration: decoded.duration, played: el.currentTime }
  })
  assert.ok(Number.isFinite(result.duration) && result.duration > 0.4)
  assert.ok(result.played > 0.1)
  console.log('PASS — simulated camera ' + size.join('×') + ', recording ' + result.duration.toFixed(2) + 's, reload and playback')
}

async function run(check) {
  const args = ['--use-fake-device-for-media-stream']
  if (check === granted) args.push('--use-fake-ui-for-media-stream')
  const browser = await chromium.launch({executablePath,headless:true,args})
  try {
    const context = await browser.newContext(check === denied
      ? {permissions:[],viewport:{width:390,height:844}} : {viewport:{width:1280,height:900}})
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.goto(url.href)
    const capture = page.locator('.capture')
    const note='鲜虾肠粉 18 元'
    await page.locator('.composer textarea').fill(note)
    await page.getByRole('button',{name:'上传图片',exact:true}).click()
    await page.getByRole('dialog',{name:'拍照录入'}).locator('.q-dish').click()
    await capture.waitFor()
    assert.equal(await capture.locator('.cap-tabs [aria-pressed=true]').innerText(),'拍照')
    await capture.getByRole('button',{name:'文字',exact:true}).click()
    assert.equal(await capture.locator('textarea').inputValue(),note)
    await capture.getByRole('button',{name:'拍照',exact:true}).click()
    await check(page,capture)
    await page.locator('.brand').click()
    await page.getByRole('button',{name:'语音输入',exact:true}).click()
    await page.getByRole('dialog',{name:'语音录入'}).locator('.q-menu').click()
    await capture.getByRole('button',{name:'开始录音',exact:true}).click()
    if(check===granted) {
      await capture.getByRole('button',{name:/停止录音 [1-9]/}).click()
      await capture.locator('audio').waitFor()
    } else {
      assert.match(await capture.getByRole('alert').innerText(),/无法录音/)
    }
    assert.deepEqual(errors,[])
    await context.close()
  } finally { await browser.close() }
}

await run(denied)
await run(granted)
