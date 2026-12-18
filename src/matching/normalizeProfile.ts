import { manualFragment } from '../ai/manual.js'
import { allowsId, vegetarianRules } from '../ai/vocabulary.js'
import { normalizeKey } from './catalog'
import templates from '../data/dietTemplates.json'
import { resolveIngredient } from './ingredientRules'
import type { CertificationId, Ingredient, MatchingCriteria, MatchingProfile } from './types'

type Origin = 'diet' | 'vegetarian' | 'allergy' | 'custom' | 'cuisine' | 'kitchen' | 'interpreted'
const certifications = new Map<string, CertificationId>([
  ['餐厅须有清真认证', 'halal'], ['清真认证', 'halal'], ['halal', 'halal'],
  ['餐厅须有犹太洁食认证', 'kosher'], ['kosher 认证', 'kosher'], ['kosher', 'kosher'],
])

// The UI stores the same Chinese option values in both languages. Most
// single ingredients are already aliases in the shared ingredient vocabulary.
const selections = new Map<string, string[]>([
  ['不吃猪肉', ['pork']], ['只避开猪肉本身', ['pork']], ['不吃牛肉', ['beef']],
  ['不含酒精或料酒', ['alcohol', 'cooking_wine']], ['不吃蛋', ['egg']],
  ['不吃畜肉和禽肉', ['meat', 'poultry']], ['畜肉与禽肉', ['meat', 'poultry']],
  ['不吃葱蒜等五辛', ['allium']], ['避开葱蒜等五辛', ['allium']],
  ['不吃根茎类蔬菜', ['root_vegetable']], ['所有水产及其制品', ['seafood']],
  ['鱼露、蚝油、虾酱等调料', ['seafood_sauce']], ['鱼露、蚝油等', ['seafood_sauce']],
  ['小麦 / 麸质', ['wheat', 'gluten']], ['wheat / gluten', ['wheat', 'gluten']],
])

const groups = new Set([
  'pork_origin', 'allium', 'root_vegetable', 'meat', 'poultry', 'fish', 'crustacean',
  'mollusc', 'seafood', 'seafood_sauce', 'shellfish', 'animal_product', 'animal_derivative',
  'animal_fat', 'animal_stock', 'dairy',
])
const vegetarian = [...templates.vegetarian, 'animal_derivative']
const diets = new Map<string, string[]>([
  ['蛋奶素', vegetarian], ['蛋素', [...vegetarian, 'dairy']], ['奶素', [...vegetarian, 'egg']],
  ['纯素', [...templates.vegan, 'animal_product']], ['自定义', []],
])

/** Convert only the final requirements in a DiningProfile. Home country and
 * identity do not establish a cuisine, certification or ingredient rule. */
export function normalizeProfile(profile: MatchingProfile, ingredients: readonly Ingredient[] = []): MatchingCriteria {
  const r = profile.restaurantMatching
  const sources = new Map<string, Set<Origin>>()
  function record(id: string, source: Origin) {
    const origins = sources.get(id) ?? new Set<Origin>()
    origins.add(source)
    sources.set(id, origins)
  }

  const certs = new Set<CertificationId>()
  const cuisines = new Set((r.requiredCuisines ?? []).map(normalizeKey).filter(Boolean))
  const checks = new Set((r.requiredChecks ?? []).map(normalizeKey).filter(Boolean))
  for (const id of cuisines) record(id, 'cuisine')
  for (const id of checks) record(id, 'kitchen')
  let venue: MatchingCriteria['requiredVenueType']
  function requireVenue(type: 'vegetarian' | 'vegan', origin: Origin) {
    if (venue !== 'vegan') venue = type
    record(type, origin)
  }

  const unresolved = new Set<string>()
  function pending(label: string, source: Origin) {
    unresolved.add(label)
    record(label, source)
  }
  const exclusions = new Set<string>()
  const allergens = new Set<string>()
  function exclude(ids: string[], source: Origin, allergy = false) {
    for (const id of ids) {
      if (allergy) allergens.add(id)
      else exclusions.add(id)
      record(id, source)
    }
  }
  function ingredient(raw: string, source: Origin) {
    // Recognize only complete names following a few explicit phrases. Leave
    // unsupported prose intact for clarification, avoiding substring guesses.
    const value = raw.trim().toLowerCase()
    const { name, allergy: explicit } = manualFragment(raw)
    const allergy = source === 'allergy' || explicit
    const tags = selections.get(value) ?? selections.get(name)
    if (tags) return exclude(tags, source, allergy)
    const id = name && resolveIngredient(name, ingredients)
    if (!id) return pending(raw, source)
    exclude(allergy && id === 'milk' ? ['milk', 'dairy'] : [id], source, allergy)
  }

  const requestedCerts = new Set<string>(r.certifications)
  for (const value of new Set([...requestedCerts, ...r.restrictions])) {
    const certification = certifications.get(value.toLowerCase())
    if (certification) {
      certs.add(certification)
      record(certification, 'diet')
    } else if (requestedCerts.has(value)) {
      pending(value, 'diet')
    } else if (value === '肉类与乳制品分开') {
      checks.add('meat_dairy_separation')
      record('meat_dairy_separation', 'diet')
    } else if (value === '吃素') {
      requireVenue('vegetarian', 'diet')
      exclude(vegetarian, 'diet')
    } else if (value === '不吃海鲜或部分水产') {
      if (!r.seaDetails.length) pending(value, 'diet')
    } else ingredient(value, 'diet')
  }
  for (const value of [...r.porkDetails, ...r.seaDetails]) ingredient(value, 'diet')
  if (r.porkDetails.includes('只避开猪肉本身') && new Set(r.porkDetails).size > 1) {
    pending(r.porkDetails.join('、'), 'diet')
  }

  if (r.vegetarian && r.vegetarian !== '非素食') {
    const tags = diets.get(r.vegetarian)
    if (tags) {
      requireVenue(r.vegetarian === '纯素' ? 'vegan' : 'vegetarian', 'vegetarian')
      exclude(tags, 'vegetarian')
    } else pending(r.vegetarian, 'vegetarian')
  }
  for (const value of [...r.vegAvoid, ...r.vegExtra]) {
    if (value === '必须是全素食餐厅') requireVenue('vegetarian', 'vegetarian')
    else if (value === '必须是纯素餐厅') requireVenue('vegan', 'vegetarian')
    else ingredient(value, 'vegetarian')
  }

  let uncertainAllergens = r.allergensUnknown
  for (const { name, status } of r.allergens) {
    if (status === 'confirmed') ingredient(name, 'allergy')
    else {
      uncertainAllergens = true
      pending(name, 'allergy')
    }
  }
  for (const raw of r.customRestrictions) {
    const items = selections.has(raw) ? [raw] : raw.split(/[,，、;；\n]/).map(s => s.trim()).filter(Boolean)
    if (!items.length) pending(raw, 'custom')
    for (const item of items) ingredient(item, 'custom')
  }

  // The editor stores sources independently. Only the confirmed, validated
  // projection enters the rule engine. Never tokenize its prose a second time.
  for (const row of r.interpreted ?? []) {
    if (row.type === 'preference') continue
    const id = row.canonicalId
    if (row.requiresClarification || !id || !allowsId(row.type, id)) {
      pending(row.originalText, 'interpreted')
      if (row.type === 'allergy') uncertainAllergens = true
    } else if (row.type === 'certification' && (id === 'halal' || id === 'kosher')) {
      certs.add(id)
      record(id, 'interpreted')
    } else if (row.type === 'vegetarian') {
      requireVenue(id === 'vegan' || id === 'vegan_venue' ? 'vegan' : 'vegetarian', 'interpreted')
      if (!id.endsWith('_venue')) exclude(diets.get(vegetarianRules.get(id)!) ?? vegetarian, 'interpreted')
    } else {
      const allergy = row.type === 'allergy'
      exclude(allergy && id === 'milk' ? ['milk', 'dairy'] : [id], 'interpreted', allergy)
    }
  }

  // An allergen subsumes an ordinary exclusion but must retain every origin
  // and still trigger the cross-contact checks.
  const excluded = [...exclusions].filter(id => !allergens.has(id))
  const answered = !!r.vegetarian || !!r.interpreted?.length || profile.answers.completed.some(id => ['diet', 'allergy', 'veg'].includes(id))
  return {
    mode: sources.size || uncertainAllergens ? 'restricted' : answered ? 'unrestricted' : 'browse',
    requiredCertifications: [...certs], requiredCuisines: [...cuisines], requiredVenueType: venue,
    requiredChecks: [...checks],
    excludedIngredients: excluded.filter(id => !groups.has(id)),
    excludedIngredientGroups: excluded.filter(id => groups.has(id)),
    allergens: [...allergens], uncertainAllergens, customRestrictions: [...r.customRestrictions],
    unresolvedRestrictions: [...unresolved],
    sources: Object.fromEntries([...sources].map(([id, origins]) => [id, [...origins]])),
    preferences: profile.crossCulturalRecommendation,
  }
}
