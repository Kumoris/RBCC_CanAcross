import { manualFragment } from '../../src/ai/manual.js'
import { normalizeAnswers } from '../../src/profile/document.js'
import { vocabulary } from '../../src/ai/vocabulary.js'

const foods = vocabulary.filter(item => item.kind === 'ingredient')
const byName = new Map()
for (const { id, zh, en } of foods) {
  for (const name of [id, zh, en]) byName.set(name.toLowerCase(), id)
}

// Catalog tags are coarser than some of the profile's ingredient IDs. Only
// use equivalent tags. Where a group is too broad, match specific evidence.
const aliases = new Map([
  ['cilantro', ['cilantro_coriander']], ['chili', ['chili_pepper']], ['allium', ['five_pungent']],
  ['pork_origin', ['pork', 'lard', 'pork_bone_broth', 'pork_skin_jelly', 'pork_gelatin']],
  ['seafood_sauce', ['fish_sauce', 'oyster_sauce', 'shrimp_paste', 'xo_sauce']],
  ['peanut', ['peanut', 'peanut_oil']],
])
const references = new Map([
  ['shrimp', new Set(['ING_SHRIMP_PRAWN', 'ING_DRIED_SHRIMP'])],
  ['crab', new Set(['ING_CRAB'])],
])

export const specificNames = new Map(foods.filter(f => references.has(f.id)).map(f => [f.id, f]))

export function specificStatus(dish, tag) {
  const refs = references.get(tag)
  if (!refs) return
  const entries = dish.atomic_facts?.fact_entries ?? []
  const statuses = entries.filter(e => refs.has(e.ref_id)).map(e => e.status)
  if (statuses.includes('confirmed')) return 'confirmed'
  if (statuses.includes('likely_hidden')) return 'likely_hidden'
  if (tag === 'shrimp') {
    if (dish._confirmed.has('shrimp_paste') || dish._confirmed.has('dried_shrimp')) return 'confirmed'
    if (dish._likely.has('shrimp_paste') || dish._likely.has('dried_shrimp')) return 'likely_hidden'
  }
  return dish._absent.has('crustacean') ? 'absent' : 'unknown'
}

// Conservative local fallback. An entire fragment has to match a food name.
// Never turn a clause such as "can eat cooked garlic" into a garlic exclusion.
function manual(text, allergenField) {
  return text.split(/[,，、;；\n]/).map(s => s.trim()).filter(Boolean).map(originalText => {
    const { name, allergy } = manualFragment(originalText)
    return { originalText, type: allergenField || allergy ? 'allergy' : 'restriction', canonicalId: byName.get(name) }
  })
}

export function catalogNotes(answers, paused) {
  // Revalidate the source link and IDs. Never accept a client-supplied verdict
  // or derived restaurantMatching.interpreted projection.
  const a = normalizeAnswers(answers)
  const diet = a.dietaryInterpretation?.requirements ??
    (paused.has('custom:' + a.other) ? [] : manual(a.other, false))
  const allergies = a.allergyInterpretation?.requirements ?? manual(a.customAllergy ?? '', true)
  return [...diet, ...allergies]
}

export function catalogTags(id) {
  return aliases.get(id) ?? [id]
}
