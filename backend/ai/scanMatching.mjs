import { z } from 'zod'
import catalog from '../catalogStore.cjs'

const input = z.object({
  profile: z.object({ answers: z.record(z.string(), z.unknown()) }),
  dishes: z.array(z.object({
    nameZh: z.string().max(120).nullable(), nameEn: z.string().max(120).nullable(),
    needsReview: z.boolean(), uncertain: z.boolean().optional(), hints: z.array(z.string().max(120)).max(72),
  })).min(1).max(60),
})

function normalize(name) {
  return name.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
    .replace(/^(招牌|特色|经典|传统|精品)+/, '')
    .replace(/^(水晶)?鲜虾饺皇?$/, '虾饺')
}

function indexDish(index, name, dish) {
  if (name) index.set(name, index.has(name) && index.get(name) !== dish ? null : dish)
}

export function nameMatcher(dishes) {
  const exact = new Map(), aliases = new Map(), normalized = new Map()
  for (const d of dishes) {
    const { zh_canonical: zh, en_canonical: en, raw_menu_aliases: names = [] } = d.names
    indexDish(exact, zh, d)
    for (const name of names) indexDish(aliases, name, d)
    for (const name of [zh, en, ...names]) if (name) indexDish(normalized, normalize(name), d)
  }
  return name => {
    if (exact.has(name)) return { recipe: exact.get(name), method: 'exact' }
    if (aliases.has(name)) return { recipe: aliases.get(name), method: 'alias' }
    const key = normalize(name)
    if (normalized.has(key)) return { recipe: normalized.get(key), method: 'normalized' }
    // Limit approximate matches to a single duplicated OCR glyph. Never drop
    // unknown prefixes or substitute one ingredient for another.
    const candidates = new Set()
    if (key.length >= 5) for (let i = 1; i < key.length; i++) {
      if (key[i] !== key[i - 1]) continue
      const candidate = normalized.get(key.slice(0, i) + key.slice(i + 1))
      if (candidate) candidates.add(candidate)
    }
    return { recipe: candidates.size === 1 ? [...candidates][0] : null, method: 'fuzzy' }
  }
}

function check(ruleId, messageZh, messageEn, ruleType = 'evidence') {
  return { ruleId, messageZh, messageEn, ruleType, status: 'NEEDS_CONFIRMATION' }
}

export function matchScan(store, lookup, { dishes, profile }) {
  const criteria = catalog.parseCriteria(profile, {}, store.religionTaboosById)
  // A scanned menu has no verified venue or kitchen.
  criteria.checkContact ||= criteria.allergens.length > 0
  const venueUnknown = criteria.requiredVenueType || criteria.requiredChecks.length ||
    criteria.requiredCertifications.length || criteria.religionCertRules.length
  return dishes.map(({ nameZh, nameEn, needsReview, uncertain, hints }) => {
    const { recipe, method } = lookup(nameZh || nameEn || '')
    // Add image evidence as possible only, never write into shared catalog sets.
    const clues = [nameZh, nameEn, ...hints].filter(Boolean).join(' ').toLowerCase()
    const possible = new Set(recipe?._likely)
    for (const [id, tag] of Object.entries(store.tagDefinitions)) {
      const chinese = [tag.zh, ...tag.aliases_zh ?? []]
      const english = [tag.en, ...tag.aliases_en ?? []]
      if (chinese.some(word => word && clues.includes(word)) ||
          english.some(word => word && (' ' + clues + ' ').includes(' ' + word.toLowerCase() + ' '))) possible.add(id)
    }
    for (const id of possible) {
      for (const parent of store.tagDefinitions[id]?.parents ?? []) possible.add(parent)
    }
    const evidence = { _confirmed: new Set(), _absent: new Set(), ...recipe, _likely: possible }
    const decision = store.evaluateDish(evidence, criteria)
    const pending = decision.pendingChecks
    if (venueUnknown) pending.push(check('VENUE_UNKNOWN', '请核实餐厅资质和厨房操作。', 'Check venue requirements and kitchen practices with staff.', 'venue'))
    if (needsReview || method === 'fuzzy') pending.push(check('READING', '请核对菜名和配料。', 'Check the dish name and ingredients with staff.'))
    if ((uncertain && criteria.mode === 'restricted') || !recipe?.atomic_facts?.fact_entries?.length || recipe.audit_meta?.needs_human_review || recipe.audit_meta?.confidence_grade?.startsWith('C')) {
      pending.push(check('INCOMPLETE', '菜谱信息不足，请确认实际配料。', 'Limited recipe evidence. Ask about the actual ingredients.'))
    }
    const status = decision.conflicts.length ? 'EXCLUDED' : pending.length ? 'NEEDS_CONFIRMATION' : decision.status
    const risks = [...new Set([...decision.conflicts, ...pending].map(r => r.ingredientId).filter(Boolean))].map(id => {
      const allergy = criteria.allergens.find(a => a.key === id)
      const { zh, en } = allergy ?? store.tagLabel(id)
      return { id, zh, en }
    })
    if (!recipe) return { status: 'UNRECOGNIZED', pending, conflicts: [], recipe: null, risks }
    // Scope assertions from evaluateDish to the standard recipe.
    const conflicts = decision.conflicts.map(r => ({
      ...r, messageZh: '标准菜谱中' + r.messageZh, messageEn: 'Standard recipe · ' + r.messageEn,
    }))
    const matchedRules = status === 'MATCHED' ? decision.matchedRules : []
    const detail = store.formatDishDetail(recipe, { ...decision, conflicts, status, matchedRules })
    return { status, method, recipe: detail, conflicts, pending, risks }
  })
}

export function createMatchHandler(store, readJsonBody, respond) {
  let lookup
  return async (req, res) => {
    if (req.method !== 'POST') return respond(res, 405, { error: 'invalid_method' })
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(res, 415, { error: 'invalid_input' })
    const data = input.safeParse(await readJsonBody(req))
    if (!data.success) return respond(res, 400, { error: 'invalid_input' })
    await store.ensureLoaded()
    lookup ??= nameMatcher(store.dishes)
    return respond(res, 200, matchScan(store, lookup, data.data))
  }
}
