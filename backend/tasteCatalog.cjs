const { gzipSync } = require('node:zlib')
const { CUISINE_META } = require('./catalogStore.cjs')
const { specificNames, specificStatus } = require('./ai/catalogRules.mjs')
const images = require('./dishImagesMap.json')
const ingredientNames = require('../src/data/ingredientNames.json')

// Only a projection of the Guangzhou source records. No location, user input,
// Discover ranking, radius, diet verdicts or "image required" filter here.
const allergenTags = {
  gluten_cereals: 'gluten', crustaceans: 'crustacean', eggs: 'egg', fish: 'fish',
  peanuts: 'peanut', soybeans: 'soy', milk_dairy: 'dairy', tree_nuts: 'tree_nut',
  celery: 'celery', mustard: 'mustard', sesame: 'sesame', sulfites: 'sulfite',
  lupin: 'lupin', molluscs: 'mollusc',
}

// Keep the original tag as the ID for explicit taboo selections. Additional
// names connect the same evidence to the existing matcher vocabulary.
const equivalents = new Map([
  ['animal_derived', 'animal_product'], ['five_pungent', 'allium'],
  ['cilantro_coriander', 'cilantro'], ['chili_pepper', 'chili'], ['lamb_mutton', 'lamb'],
])
function ingredient(id, label) {
  const other = equivalents.get(id)
  const names = ingredientNames[id]
  // Catalog labels can include research notes and examples in parentheses.
  const nameZh = names?.[0] ?? label.zh.split('（')[0].trim()
  const nameEn = names?.[1] ?? label.en.split('(')[0].trim()
  return { id, nameZh, nameEn, tags: other ? [id, other] : [id] }
}

function recipe(d) {
  const confirmed = new Set(d._confirmed)
  const possible = new Set(d._likely)
  for (const id of specificNames.keys()) {
    const status = specificStatus(d, id)
    if (status === 'confirmed') confirmed.add(id)
    if (status === 'likely_hidden') possible.add(id)
  }
  const allergens = []
  for (const [key, id] of Object.entries(allergenTags)) {
    const value = d.allergen_labels?.[key]
    if (value === 'contains') allergens.push(id)
    if (value === 'likely_contains') possible.add(id)
  }
  for (const id of [...confirmed, ...allergens]) possible.delete(id)
  // A canonical recipe is shared between branches. A "confirmed" tag in
  // that recipe is not a verified, complete ingredient list at a branch.
  return {
    id: d.dish_id, nameZh: d.names.zh_canonical, nameEn: d.names.en_canonical,
    image: images[d.dish_id], ingredients: [...confirmed], allergens, mayContain: [...possible],
    ingredientStatus: 'unknown', ingredientEvidence: 'gz_standard_recipe',
  }
}

function certificate(record) {
  const status = record?.status
  if (status === 'not_certified') {
    const pork = ['menu_contains_pork', 'cleaning_rule_pork_menu_contradiction'].includes(record.authority_or_source)
    return { status, source: pork ? 'menu_contains_pork' : 'gz_venue' }
  }
  // Neither the cuisine category nor a sign is a verified certificate.
  return { status: 'unknown', source: status === 'signage_clue' ? 'gz_signage' : undefined }
}

function restaurant(v, menuIds) {
  const { names, location, business, path_a_venue_identity: identity } = v
  const tags = [...new Set([identity.cuisine_signage_primary, ...(identity.cuisine_signage_tags ?? [])]
    .filter(tag => Object.hasOwn(CUISINE_META, tag)))]
  const veg = identity.is_pure_vegetarian_venue
  return {
    id: v.venue_id, nameZh: names.zh, nameEn: names.en, district: location.district,
    businessArea: location.business_area, address: location.address,
    phone: business.phones?.[0], openingHours: business.opening_hours,
    priceRmb: business.price_rmb, image: business.cover_photo,
    cuisineTags: tags, cuisineCountries: [...new Set(tags.flatMap(tag => CUISINE_META[tag].countries))],
    certifications: {
      halal: certificate(identity.certifications?.halal_certified),
      kosher: certificate(identity.certifications?.kosher_certified),
    },
    venueDietType: veg === true ? 'vegetarian' : veg === false ? 'regular' : 'unknown',
    evidence: 'gz_venue', menuIds,
  }
}

function buildTasteCatalog(store) {
  const ingredients = [...store.tagLabels].map(([id, label]) => ingredient(id, label))
  for (const [id, label] of specificNames) {
    if (!store.tagLabels.has(id)) ingredients.push(ingredient(id, label))
  }
  const recipes = new Map()
  const restaurants = store.venues.map(v => {
    const menuIds = [...new Set(v.path_b_menu_derived?.matched_dish_ids ?? [])]
    for (const id of menuIds) {
      if (recipes.has(id)) continue
      const d = store.dishesById.get(id)
      if (!d) throw new Error('Missing Guangzhou menu reference ' + id)
      recipes.set(id, recipe(d))
    }
    return restaurant(v, menuIds)
  })
  return { restaurants, recipes: [...recipes.values()], ingredients }
}

// Cache only the public, profile-free snapshot for this server instance.
function createTasteCatalogHandler(store) {
  let raw, compressed
  return async (req, res) => {
    await store.ensureLoaded()
    if (!raw) raw = Buffer.from(JSON.stringify(buildTasteCatalog(store)))
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
    if (gzip && !compressed) compressed = gzipSync(raw, { level: 3 })
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache',
      Vary: 'Accept-Encoding', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
    })
    res.end(gzip ? compressed : raw)
  }
}

module.exports = { buildTasteCatalog, createTasteCatalogHandler }
