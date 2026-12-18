// @ts-check
// ESM shared by the Node profile store, the provider boundary and React.
// No browser state, credentials or model calls here.
import { allowsId, standardPair, vocabulary } from './vocabulary.js'
export { vocabulary, standardPair } from './vocabulary.js'

/** @typedef {import('./types').Draft} Draft
 * @typedef {import('./types').Confirmed} Confirmed
 * @typedef {import('./types').InputType} InputType
 * @typedef {import('./types').Requirement} Requirement */

const types = ['allergy', 'restriction', 'preference', 'certification', 'vegetarian', 'conditional', 'unresolved']
const languages = ['en', 'zh', 'mixed', 'other']
const maxItems = 20

/** @param {number} maxLength */
const line = maxLength => ({ type: 'string', minLength: 1, maxLength })
/** @param {Record<string,unknown>} properties */
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const quotes = { type: 'array', maxItems, items: line(1000) }
const requirementSchema = object({
  type: { enum: types }, canonicalId: { anyOf: [line(80), { type: 'null' }] },
  originalText: line(1000), textZh: line(1500), textEn: line(1500), requiresClarification: { type: 'boolean' },
})
export const draftSchema = object({
  schemaVersion: { const: '1.0' }, detectedLanguage: { enum: languages },
  requirements: { type: 'array', minItems: 1, maxItems, items: requirementSchema },
  translation: object({ zh: line(4000), en: line(4000) }),
  clarifications: quotes, unresolvedRequirements: quotes,
})

/** @param {unknown} ok @returns {asserts ok} */
function check(ok) {
  if (!ok) throw new TypeError('Invalid dietary interpretation')
}

/** @param {unknown} value @param {string[]} required @param {string[]} [optional] */
function fields(value, required, optional = []) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  check(required.every(key => Object.hasOwn(value, key)))
  check(Object.keys(value).every(key => required.includes(key) || optional.includes(key)))
}

/** @param {string} s @param {number} max */
function clean(s, max) {
  check(typeof s === 'string' && s.trim() && [...s].length <= max)
  check(!/[\x00-\x08\x0B\x0C\x0E-\x1F\u202A-\u202E\u2066-\u2069]|<\/?[a-z][^>]*>/i.test(s))
  return s.trim()
}

/** @param {string} zh @param {string} en @param {number} max */
function bilingual(zh, en, max) {
  check(/\p{Script=Han}/u.test(clean(zh, max)) && /[a-z]/i.test(clean(en, max)))
  // No verdicts or product safety claims on the staff-facing card.
  check(!/100\s*%|保证安全|绝对安全|保证无|已核实认证|已通过认证|已认证|完全安全|无过敏风险|\b(?:safe to eat|guaranteed|completely safe|(?:is|are|absolutely|perfectly) safe|allergen[- ]free|MATCHED|EXCLUDED|NEEDS_CONFIRMATION)\b/i.test(zh + '\n' + en))
}

/** @param {string} value @param {string} text */
function source(value, text) {
  const quote = clean(value, 1000)
  check(text.includes(quote))
  return quote
}

/** @param {string} text @param {InputType} inputType */
function input(text, inputType) {
  check(inputType === 'dietary_requirements' || inputType === 'allergens')
  return clean(text, 1000)
}

/** Model output cannot assert a confirmation, edit or a restaurant verdict.
 * @param {Requirement} row @param {string} text @param {boolean} local @returns {Requirement} */
function validateRow(row, text, local) {
  fields(row, requirementSchema.required, local ? ['edited'] : [])
  check(types.includes(row.type) && typeof row.requiresClarification === 'boolean')
  check(row.edited === undefined || typeof row.edited === 'boolean')
  const originalText = source(row.originalText, text)
  bilingual(row.textZh, row.textEn, 1500)
  const { type, canonicalId } = row
  if (canonicalId !== null) clean(canonicalId, 80)
  const id = canonicalId && allowsId(type, canonicalId) ? canonicalId : null
  // Bad model IDs are inspectable but can never become a filter. A forged
  // stored ID is rejected instead of trusting a previously derived result.
  if (local) check(canonicalId === id)
  return { type, canonicalId: id, originalText, textZh: row.textZh.trim(), textEn: row.textEn.trim(),
    requiresClarification: row.requiresClarification || (!id && type !== 'preference'),
    ...(row.edited ? { edited: true } : {}) }
}

/** @param {Draft} draft @param {string} text */
function validateEnvelope(draft, text) {
  check(draft.schemaVersion === '1.0' && languages.includes(draft.detectedLanguage))
  check(Array.isArray(draft.requirements) && draft.requirements.length > 0 && draft.requirements.length <= maxItems)
  fields(draft.translation, ['zh', 'en'])
  bilingual(draft.translation.zh, draft.translation.en, 4000)
  for (const list of [draft.clarifications, draft.unresolvedRequirements]) {
    check(Array.isArray(list) && list.length <= maxItems)
    for (const span of list) check(draft.requirements.some(r => r.originalText === source(span, text)))
  }
}

const allergyWords = /\ballerg(?:ic|y|ies|en|ens)\b|过敏/i
const deniedAllergy = /(?:不|没|没有|并无|无)过敏|(?:没有|并无|无).{0,10}过敏|\b(?:not allergic|no (?:food )?allerg(?:y|ies))\b/i
const certEvidence = { halal: /\bhalal\b|清真/i, kosher: /\bkosher\b|洁食|犹太饮食/i }
const vegEvidence = /素食|吃素|纯素|奶素|蛋素|\b(?:vegan|vegetarian)s?\b/i
const conditions = /(?:生|熟)(?:大)?蒜|(?:raw|cooked|uncooked)\s+garlic/i
const permitted = /^(?:i\s+)?(?:can|may)\s+(?:eat|drink|have|tolerate)\b|^(?:我)?(?:可以|能)(?:吃|喝|食用)|(?:没|不)过敏/i

/** Reject obvious contradictions instead of guessing a different requirement.
 * A reviewer may explicitly reclassify a pending item in the local form.
 * @param {Requirement} row @param {string} text @param {InputType} kind */
function checkEvidence(row, text, kind) {
  const { canonicalId: id, type, originalText: quote } = row
  check(!/^(?:我来自|我叫|i(?: am|['’]m) from |my name is )/i.test(text))
  if (type === 'preference' || type === 'conditional' || type === 'unresolved') return
  if (type === 'certification' && id) {
    const expression = id === 'halal' ? certEvidence.halal : certEvidence.kosher
    check(expression.test(text) && /certif|认证|持证|证书/i.test(text))
    check(!/(?:不需要|不要求|无需).{0,12}认证|(?:do not|don['’]t) (?:need|require).{0,24}certif/i.test(text))
  }
  if (type === 'vegetarian') {
    check(vegEvidence.test(text) && !/非素食|不吃素|\bnot (?:a )?(?:vegan|vegetarian)\b/i.test(text))
    if (id?.endsWith('_venue')) check(/餐厅|餐馆|整店|全店|restaurant|venue|kitchen/i.test(text))
  }
  if (type === 'allergy') {
    const explicit = allergyWords.test(quote) || text.split(/[.!?。！？；;]|(?:\bbut\b|但是|不过)/i)
      .some(part => part.includes(quote) && allergyWords.test(part) && !deniedAllergy.test(part))
    check((kind === 'allergens' || explicit) && !deniedAllergy.test(quote))
  }
  if (!id) return
  // Never expand raw-only or oil-only avoidance to the whole food.
  if (id === 'garlic' && conditions.test(text)) check(false)
  if (id === 'peanut' && /peanut oil|花生油/i.test(text)) {
    check(/peanuts?\b|花生/i.test(text.replace(/peanut oil|花生油/gi, '')))
  }
  if (id === 'pork' && /pork (?:bone|broth|fat|gelatin)/i.test(text)) {
    check(/\bpork\b|猪肉/i.test(text.replace(/pork (?:bone|broth|fat|gelatin)/gi, '')))
  }
  if (type !== 'restriction' && type !== 'allergy') return
  const allowed = text.split(/[，,;；。.!?！？]|\bbut\b|但是|但|却/i).map(s => s.trim()).filter(s => permitted.test(s))
  const food = id.replaceAll('_', ' ')
  const name = vocabulary.find(entry => entry.id === id)?.zh.replace(/类$/, '')
  if (allowed.some(s => s.includes(quote) || s.toLowerCase().includes(food) || (name && s.includes(name)))) check(false)
  if (id === 'dairy' && allowed.some(s => /牛奶|奶酪|乳制品|milk|cheese|dairy/i.test(s))) check(false)
  if (id === 'seafood' && allowed.some(s => /fish|鱼|虾|蟹|shrimp|crab/i.test(s))) check(false)
}

/** @param {unknown} raw @param {string} value @param {InputType} inputType @returns {Draft} */
export function parseDraft(raw, value, inputType) {
  const text = input(value, inputType)
  fields(raw, draftSchema.required)
  const draft = /** @type {Draft} */ (raw)
  validateEnvelope(draft, text)
  const pending = new Set([...draft.clarifications, ...draft.unresolvedRequirements])
  const requirements = draft.requirements.map(entry => {
    const row = validateRow(entry, text, false)
    checkEvidence(row, text, inputType)
    if (pending.has(row.originalText)) row.requiresClarification = true
    // A single quote may name two foods. Each chip must have its own
    // sentence so removing a sibling cannot leave it in the translation.
    const pair = !row.requiresClarification && row.type !== 'preference'
      ? standardPair(row.type, row.canonicalId) : null
    return pair ? { ...row, ...pair } : row
  })
  // A partial translation which drops the allergy cannot be reviewed safely.
  if (allergyWords.test(text) && !deniedAllergy.test(text)) {
    check(requirements.some(r => r.type === 'allergy' ||
      (r.requiresClarification && allergyWords.test(r.originalText))))
  }
  return { ...draft, requirements }
}

/** Single boundary for a user's explicit confirmation. Rebuild summaries
 * from the visible rows so removed or corrected rows never survive in prose.
 * @param {Draft} draft @param {string} value @param {InputType} inputType @returns {Confirmed} */
export function confirmDraft(draft, value, inputType) {
  const originalText = input(value, inputType)
  check(Array.isArray(draft.requirements))
  const requirements = draft.requirements.map(row => validateRow(row, originalText, true))
  const pending = [...new Set(requirements.filter(r => r.requiresClarification).map(r => r.originalText))]
  const result = {
    schemaVersion: /** @type {const} */ ('1.0'), detectedLanguage: draft.detectedLanguage, requirements,
    translation: { zh: requirements.map(r => r.textZh).join('\n'), en: requirements.map(r => r.textEn).join('\n') },
    clarifications: pending, unresolvedRequirements: pending,
    originalText, inputType, confirmed: /** @type {const} */ (true), confirmedAt: new Date().toISOString(),
  }
  validateEnvelope(result, originalText)
  return result
}

/** No real authentication is implied by the demo's editable JSON. Recheck the
 * full shape, source, IDs and derived summaries every time it crosses the API.
 * @param {unknown} raw @param {string} value @param {InputType} inputType @returns {Confirmed} */
export function readConfirmed(raw, value, inputType) {
  fields(raw, [...draftSchema.required, 'originalText', 'inputType', 'confirmed', 'confirmedAt'])
  const saved = /** @type {Confirmed} */ (raw)
  check(saved.confirmed === true && saved.inputType === inputType && saved.originalText === value.trim())
  check(typeof saved.confirmedAt === 'string' && new Date(saved.confirmedAt).toISOString() === saved.confirmedAt)
  validateEnvelope(saved, saved.originalText)
  const result = confirmDraft(saved, value, inputType)
  check(result.translation.zh === saved.translation.zh && result.translation.en === saved.translation.en)
  check(result.requirements.every((row, i) => row.requiresClarification === saved.requirements[i].requiresClarification))
  for (const key of /** @type {const} */ (['clarifications', 'unresolvedRequirements'])) {
    check(JSON.stringify(saved[key]) === JSON.stringify(result[key]))
  }
  return { ...result, confirmedAt: saved.confirmedAt }
}
