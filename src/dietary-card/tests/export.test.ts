import { afterEach, expect, it, vi } from 'vitest'
import { confirmDraft } from '../../ai/contract.js'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { exportCard } from '../exportCard'
import { cardText, generateDietaryCard } from '../generateDietaryCard'

// Vitest runs in Node. Record the rows sent to Canvas, including ones beyond
// the first viewport. Browser tests separately check actual PNG encoding.
function recordCanvas(fail = false) {
  const rows: { text: string; x: number; y: number }[] = []
  const measureText = (text: string) => ({ width: Array.from(text).length * 15 })
  const ctx = {
    measureText, fillText(text: string, x: number, y: number) { rows.push({ text, x, y }) },
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, clip() {}, scale() {},
  }
  const canvas = {
    width: 0, height: 0, encodedHeight: 0, getContext: () => ctx,
    toBlob(done: BlobCallback, type: string) {
      this.encodedHeight = this.height
      done(fail ? null : new Blob([], { type }))
    },
  }
  vi.stubGlobal('document', { fonts: { ready: Promise.resolve() }, createElement: () => canvas, querySelector: () => null })
  return { rows, canvas, measureText }
}

afterEach(() => vi.unstubAllGlobals())

it('35–36 lays out every bilingual row inside the exported image, including a long custom word', async () => {
  const card = generateDietaryCard(buildProfile(fallbackInfo, normalizeAnswers({
    allergy: ['花生', '牛奶'], veg: '蛋奶素', other: '请核对' + 'OriginalWord'.repeat(40) + '末尾',
  })))
  const { rows, canvas, measureText } = recordCanvas()
  const output = await exportCard(card)
  const compact = (s: string) => s.replace(/\s+/g, '')
  expect(output.type).toBe('image/png')
  expect(canvas.width).toBeGreaterThanOrEqual(1080)
  expect(compact(rows.map(row => row.text).join(''))).toBe(compact(cardText(card)))
  const scale = canvas.width / 400
  for (const row of rows) {
    expect((row.x + measureText(row.text).width) * scale).toBeLessThan(canvas.width)
    expect(row.y * scale).toBeLessThan(canvas.encodedHeight)
  }
})

it('rejects a failed encoder so the UI can offer a fallback', async () => {
  recordCanvas(true)
  const card = generateDietaryCard(buildProfile(fallbackInfo, normalizeAnswers({ allergy: ['花生'] })))
  await expect(exportCard(card)).rejects.toThrow(/encode/)
})

it('exports the complete confirmed requests section even when the natural bitmap is too tall', async () => {
  const originalText = 'Please serve each sauce in a separate dish.'
  const textZh = '酱汁另放。\n'.repeat(220) + '谢谢您。'
  const textEn = 'PleaseSeparate'.repeat(100) + 'EndOfRequest'
  const dietaryInterpretation = confirmDraft({
    schemaVersion: '1.0', detectedLanguage: 'en', translation: { zh: textZh, en: textEn },
    requirements: [{ type: 'preference', canonicalId: null, edited: true, originalText, textZh, textEn, requiresClarification: false }],
    clarifications: [], unresolvedRequirements: [],
  }, originalText, 'dietary_requirements')
  const card = generateDietaryCard(buildProfile(fallbackInfo, normalizeAnswers({
    other: originalText, dietaryInterpretation,
  })))
  const { rows, canvas } = recordCanvas()
  await exportCard(card)
  expect(canvas.width).toBeLessThan(1200)
  expect(canvas.encodedHeight).toBeLessThanOrEqual(16384)
  const text = rows.map(row => row.text).join('')
  expect(text).toContain('Additional Requests')
  expect(text).toContain(textZh.replaceAll('\n', ''))
  expect(text).toContain(textEn)
  expect(text.replace(/\s/g, '')).toEqual(cardText(card).replace(/\s/g, ''))
})
