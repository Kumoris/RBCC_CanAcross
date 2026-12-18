const fs = require('node:fs')
const path = require('node:path')
const readline = require('node:readline')
const { catalogNotes, catalogTags, specificNames, specificStatus } = require('./ai/catalogRules.mjs')
const { venueId: merchantId, prefix: merchantDishPrefix } = require('./localMenuStore.cjs')
const { merchantVenue } = require('./merchantCatalog.cjs')

const CANTON_TOWER = {
  latWgs84: 23.10647,
  lonWgs84: 113.32452,
  latGcj02: 23.10407,
  lonGcj02: 113.32989,
  labelZh: '广州塔',
  labelEn: 'Canton Tower',
}

const CUISINE_META = {
  cantonese_cuisine: { zh: '粤菜', en: 'Cantonese', countries: ['CN', 'HK', 'MO'] },
  cantonese_dessert_tong_sui: { zh: '广式糖水甜品', en: 'Cantonese Dessert', countries: ['CN', 'HK'] },
  chaoshan_cuisine: { zh: '潮汕菜', en: 'Chaoshan', countries: ['CN'] },
  sichuan_hunan_hotpot: { zh: '川湘/火锅', en: 'Sichuan, Hunan & Hotpot', countries: ['CN'] },
  chinese_general: { zh: '中餐/地方菜', en: 'Chinese', countries: ['CN'] },
  halal_mideast_northwest: { zh: '清真/西北/中东', en: 'Halal & Middle Eastern', countries: ['MY', 'ID', 'SA', 'AE', 'TR', 'PK', 'EG'] },
  pure_vegetarian_venue: { zh: '素食馆', en: 'Vegetarian', countries: ['IN', 'CN', 'SG'] },
  southeast_asian: { zh: '东南亚菜', en: 'Southeast Asian', countries: ['VN', 'TH', 'MY', 'SG', 'ID', 'PH'] },
  indian_cuisine: { zh: '印度菜', en: 'Indian', countries: ['IN', 'PK', 'BD'] },
  japanese_cuisine: { zh: '日料', en: 'Japanese', countries: ['JP'] },
  korean_cuisine: { zh: '韩餐', en: 'Korean', countries: ['KR'] },
  western_fast_food: { zh: '西餐/快餐', en: 'Western & Fast Food', countries: ['US', 'GB', 'IT', 'FR', 'DE', 'AU', 'CA'] },
  cafe_tea_beverage: { zh: '咖啡/茶饮', en: 'Cafe & Tea', countries: ['US', 'GB', 'CN', 'MY', 'SG'] },
  other_dining: { zh: '其他餐饮', en: 'Other Dining', countries: [] },
}

const ALLERGEN_MAP = {
  '花生': { key: 'peanuts', tags: ['peanut', 'peanut_oil'], zh: '花生', en: 'Peanuts' },
  peanut: { key: 'peanuts', tags: ['peanut', 'peanut_oil'], zh: '花生', en: 'Peanuts' },
  peanuts: { key: 'peanuts', tags: ['peanut', 'peanut_oil'], zh: '花生', en: 'Peanuts' },
  '树坚果': { key: 'tree_nuts', tags: ['tree_nut', 'almond_walnut_cashew'], zh: '树坚果', en: 'Tree nuts' },
  tree_nut: { key: 'tree_nuts', tags: ['tree_nut', 'almond_walnut_cashew'], zh: '树坚果', en: 'Tree nuts' },
  tree_nuts: { key: 'tree_nuts', tags: ['tree_nut', 'almond_walnut_cashew'], zh: '树坚果', en: 'Tree nuts' },
  '牛奶': { key: 'milk_dairy', tags: ['dairy'], zh: '牛奶/乳制品', en: 'Milk / dairy' },
  milk: { key: 'milk_dairy', tags: ['dairy'], zh: '牛奶/乳制品', en: 'Milk / dairy' },
  dairy: { key: 'milk_dairy', tags: ['dairy'], zh: '牛奶/乳制品', en: 'Milk / dairy' },
  milk_dairy: { key: 'milk_dairy', tags: ['dairy'], zh: '牛奶/乳制品', en: 'Milk / dairy' },
  '鸡蛋': { key: 'eggs', tags: ['egg'], zh: '鸡蛋', en: 'Eggs' },
  egg: { key: 'eggs', tags: ['egg'], zh: '鸡蛋', en: 'Eggs' },
  eggs: { key: 'eggs', tags: ['egg'], zh: '鸡蛋', en: 'Eggs' },
  '鱼': { key: 'fish', tags: ['fish', 'fish_sauce'], zh: '鱼类', en: 'Fish' },
  fish: { key: 'fish', tags: ['fish', 'fish_sauce'], zh: '鱼类', en: 'Fish' },
  '虾蟹等甲壳类': { key: 'crustaceans', tags: ['crustacean', 'shrimp_paste'], zh: '甲壳类（虾蟹）', en: 'Crustaceans' },
  crustacean: { key: 'crustaceans', tags: ['crustacean', 'shrimp_paste'], zh: '甲壳类（虾蟹）', en: 'Crustaceans' },
  crustaceans: { key: 'crustaceans', tags: ['crustacean', 'shrimp_paste'], zh: '甲壳类（虾蟹）', en: 'Crustaceans' },
  shellfish: { key: 'crustaceans', tags: ['shellfish', 'crustacean', 'mollusc'], zh: '虾蟹贝类', en: 'Shellfish' },
  '贝类等软体动物': { key: 'molluscs', tags: ['mollusc', 'oyster_sauce'], zh: '软体动物（贝类/蚝油）', en: 'Molluscs' },
  mollusc: { key: 'molluscs', tags: ['mollusc', 'oyster_sauce'], zh: '软体动物（贝类/蚝油）', en: 'Molluscs' },
  molluscs: { key: 'molluscs', tags: ['mollusc', 'oyster_sauce'], zh: '软体动物（贝类/蚝油）', en: 'Molluscs' },
  '大豆': { key: 'soybeans', tags: ['soy', 'soy_sauce'], zh: '大豆', en: 'Soy' },
  soy: { key: 'soybeans', tags: ['soy', 'soy_sauce'], zh: '大豆', en: 'Soy' },
  soybeans: { key: 'soybeans', tags: ['soy', 'soy_sauce'], zh: '大豆', en: 'Soy' },
  '小麦 / 麸质': { key: 'gluten_cereals', tags: ['wheat', 'gluten'], zh: '小麦/麸质', en: 'Wheat / gluten' },
  wheat: { key: 'gluten_cereals', tags: ['wheat', 'gluten'], zh: '小麦/麸质', en: 'Wheat / gluten' },
  gluten: { key: 'gluten_cereals', tags: ['wheat', 'gluten'], zh: '小麦/麸质', en: 'Wheat / gluten' },
  gluten_cereals: { key: 'gluten_cereals', tags: ['wheat', 'gluten'], zh: '小麦/麸质', en: 'Wheat / gluten' },
  '芝麻': { key: 'sesame', tags: ['sesame'], zh: '芝麻', en: 'Sesame' },
  sesame: { key: 'sesame', tags: ['sesame'], zh: '芝麻', en: 'Sesame' },
  celery: { key: 'celery', tags: ['celery'], zh: '芹菜', en: 'Celery' },
  mustard: { key: 'mustard', tags: ['mustard'], zh: '芥末', en: 'Mustard' },
  sulfites: { key: 'sulfites', tags: ['sulfite'], zh: '亚硫酸盐', en: 'Sulfites' },
  lupin: { key: 'lupin', tags: ['lupin'], zh: '羽扇豆', en: 'Lupin' },
}

const KITCHEN_RISK_EN = {
  likely_peanut_oil_kitchen: 'Cantonese/Chinese kitchens frequently cook or finish dishes with peanut oil; confirm oil substitution if peanut-allergic.',
  shared_wok_with_pork: 'Regular non-Halal restaurants commonly share woks and fryers with pork dishes.',
  shared_fryer_shellfish_gluten: 'Fryers and utensils may be shared with shellfish and wheat-battered items.',
  likely_oyster_sauce_and_soy_sauce: 'Oyster sauce (molluscs/gluten) and soy sauce (soy/gluten) are common kitchen defaults.',
  likely_cooking_wine_in_marinades: 'Chinese cooking wine (alcohol) is frequently used to marinate meats and seafood.',
}

const PORK_ALL_TAGS = ['pork', 'lard', 'pork_bone_broth', 'pork_gelatin']
const VEG_BASE_TAGS = ['meat', 'poultry', 'land_animal', 'seafood', 'fish', 'crustacean', 'mollusc', 'shellfish', 'animal_fat', 'animal_stock', 'lard', 'beef_fat', 'pork_bone_broth', 'gelatin', 'pork_gelatin', 'oyster_sauce', 'fish_sauce', 'shrimp_paste', 'seafood_stock']
const VEGAN_EXTRA_TAGS = ['animal_derived', 'egg', 'dairy', 'honey', 'bird_nest']
const ALLIUM_TAGS = ['five_pungent', 'garlic', 'scallion', 'onion', 'chive', 'leek']

// Verified 1-to-1 dish photo mapping loaded from backend/dishImagesMap.json (246 dishes).
// Discover defaults to showing only dishes with verified dish images.
const VERIFIED_DISH_IMAGES = (() => {
  const mapPath = path.join(__dirname, 'dishImagesMap.json')
  if (fs.existsSync(mapPath)) {
    return JSON.parse(fs.readFileSync(mapPath, 'utf8'))
  }
  return {}
})()

// Bilingual flavor notes (EN->ZH) and ordering tips (ZH->EN)
const DISH_NOTES_BILINGUAL = (() => {
  const p = path.join(__dirname, 'dishNotesBilingual.json')
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { notesZh: {}, tipsEn: {} }
})()

// Supplement bilingual English names for dishes & venues missing English in source JSON
const BILINGUAL_NAMES_MAP = (() => {
  const mapPath = path.join(__dirname, 'bilingualNamesMap.json')
  if (fs.existsSync(mapPath)) {
    return JSON.parse(fs.readFileSync(mapPath, 'utf8'))
  }
  return { dishes: {}, venues: {} }
})()

function resolveDataDir() {
  if (process.env.CATALOG_DATA_DIR && fs.existsSync(process.env.CATALOG_DATA_DIR)) {
    return process.env.CATALOG_DATA_DIR
  }
  const candidates = [
    path.resolve(__dirname, 'catalog_data'),
    path.resolve(__dirname, '..', '..', 'research', '04_供给侧与产品底层数据', '4.2_MVP结构化菜单与规则库', 'frontend_ready_data'),
    path.resolve(process.cwd(), '..', 'research', '04_供给侧与产品底层数据', '4.2_MVP结构化菜单与规则库', 'frontend_ready_data'),
  ]
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'gz_venues_prototype_demo.jsonl')) ||
      fs.existsSync(path.join(dir, 'gz_venues_complete_all.jsonl'))
    ) {
      return dir
    }
  }
  throw new Error('Could not locate catalog data directory (backend/data or frontend_ready_data). Set CATALOG_DATA_DIR env var.')
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const toRad = d => (d * Math.PI) / 180
  const p1 = toRad(lat1)
  const p2 = toRad(lat2)
  const dp = toRad(lat2 - lat1)
  const dl = toRad(lon2 - lon1)
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(Math.min(1, a))))
}

function priceLevelFromRmb(price) {
  if (!Number.isFinite(price) || price <= 0) return ''
  if (price < 50) return '¥'
  if (price < 130) return '¥¥'
  return '¥¥¥'
}

function makeReason(ruleId, ruleType, status, messageZh, messageEn, extra = {}) {
  return { ruleId, ruleType, status, messageZh, messageEn, ...extra }
}

function parseCriteria(profile, options = {}, religionTaboosById = null, merchant = false) {
  const paused = new Set(Array.isArray(options.pausedNeeds) ? options.pausedNeeds : [])
  const extras = Array.isArray(options.extras) ? options.extras : []
  const answers = profile?.answers || {}
  const rm = profile?.restaurantMatching || {}

  // When frontend explicitly sends religionTabooIds (including [] when user cleared it), respect it;
  // otherwise fall back to profile.answers.religionTaboos.
  const religionTabooIds = Array.isArray(options.religionTabooIds)
    ? options.religionTabooIds
    : (Array.isArray(answers.religionTaboos) ? answers.religionTaboos : [])

  const avoid = Array.isArray(answers.avoid) ? answers.avoid : (Array.isArray(rm.restrictions) ? rm.restrictions : [])
  const porkDetails = paused.has('diet:不吃猪肉') ? [] : Array.isArray(answers.porkDetails) ? answers.porkDetails : (Array.isArray(rm.porkDetails) ? rm.porkDetails : [])
  const seaDetails = paused.has('diet:不吃海鲜或部分水产') ? [] : Array.isArray(answers.seaDetails) ? answers.seaDetails : (Array.isArray(rm.seaDetails) ? rm.seaDetails : [])
  const veg = options.overrideVeg !== undefined
    ? String(options.overrideVeg || '')
    : (answers.veg || rm.vegetarian || '非素食')
  const vegAvoid = veg !== '自定义' ? [] : Array.isArray(answers.vegAvoid) ? answers.vegAvoid : (Array.isArray(rm.vegAvoid) ? rm.vegAvoid : [])
  const vegExtra = Array.isArray(options.overrideVegExtra)
    ? options.overrideVegExtra
    : (Array.isArray(answers.vegExtra) ? answers.vegExtra : (Array.isArray(rm.vegExtra) ? rm.vegExtra : []))
  const allergyList = Array.isArray(options.overrideAllergens)
    ? options.overrideAllergens
    : (Array.isArray(answers.allergy) ? answers.allergy : (Array.isArray(rm.allergens) ? rm.allergens : []))
  const allergyUncertain = !paused.has('allergyUncertain:') && Boolean(answers.allergyUncertain || rm.allergensUnknown)
  const completed = Array.isArray(answers.completed) ? answers.completed : []
  const certsRaw = Array.isArray(rm.certifications) ? rm.certifications : []

  const requiredCertifications = []
  let requiredVenueType = undefined
  const requiredChecks = []
  const excludedTags = new Set()
  let needsPorkScope = false
  const allergenKeys = new Map() // core14_key -> { key, tags, zh, en }
  const customUnresolved = []
  const customTags = new Set()
  let checkContact = false

  const addCert = c => {
    if (paused.has('cert:' + c)) return
    if (!requiredCertifications.includes(c)) requiredCertifications.push(c)
  }

  for (const raw of new Set([...certsRaw, ...avoid])) {
    const s = String(raw || '').trim()
    if (!s || paused.has('diet:' + s)) continue
    if (s === '餐厅须有清真认证' || s === '清真认证' || s.toLowerCase() === 'halal') {
      addCert('halal')
    } else if (s === '餐厅须有犹太洁食认证' || s === 'Kosher 认证' || s.toLowerCase() === 'kosher') {
      addCert('kosher')
    } else if (s === '肉类与乳制品分开') {
      if (!paused.has('kitchen:meat_dairy_separation')) requiredChecks.push('meat_dairy_separation')
    } else if (s === '不吃猪肉') {
      if (!paused.has('exclude:pork') && !paused.has('exclude:pork_origin')) {
        if (merchant) {
          excludedTags.add('pork')
          needsPorkScope = !porkDetails.length || porkDetails.includes('范围不确定，需再确认')
        } else if (porkDetails.includes('只避开猪肉本身') && porkDetails.length === 1) {
          excludedTags.add('pork')
        } else {
          PORK_ALL_TAGS.forEach(t => excludedTags.add(t))
        }
      }
    } else if (s === '不吃牛肉') {
      if (!paused.has('exclude:beef')) { excludedTags.add('beef'); excludedTags.add('beef_fat') }
    } else if (s === '不含酒精或料酒') {
      if (!paused.has('exclude:alcohol') && !paused.has('exclude:cooking_wine')) {
        excludedTags.add('alcohol'); excludedTags.add('cooking_wine')
      }
    } else if (s === '不吃蛋') {
      if (!paused.has('exclude:egg')) excludedTags.add('egg')
    } else if (s === '不吃畜肉和禽肉') {
      if (!paused.has('exclude:meat') && !paused.has('exclude:poultry')) {
        ['meat', 'poultry', 'land_animal', 'animal_fat', 'animal_stock', 'lard', 'beef_fat'].forEach(t => excludedTags.add(t))
      }
    } else if (s === '不吃葱蒜等五辛') {
      if (!paused.has('exclude:allium')) ALLIUM_TAGS.forEach(t => excludedTags.add(t))
    } else if (s === '不吃根茎类蔬菜') {
      if (!paused.has('exclude:root_vegetable')) excludedTags.add('root_vegetable')
    } else if (s === '吃素') {
      if (!paused.has('venue:vegetarian')) VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
    } else if (s === '不吃海鲜或部分水产') {
      if (!seaDetails.length && !paused.has('exclude:seafood')) {
        ['seafood', 'fish', 'crustacean', 'mollusc', 'shellfish', 'oyster_sauce', 'fish_sauce', 'shrimp_paste', 'seafood_stock'].forEach(t => excludedTags.add(t))
      }
    }
  }

  for (const p of porkDetails) {
    if (paused.has('exclude:pork') || paused.has('exclude:pork_origin')) continue
    if (p === '猪油') excludedTags.add('lard')
    else if (p === '猪骨汤') excludedTags.add('pork_bone_broth')
    else if (p === '猪源明胶') excludedTags.add('pork_gelatin')
    else if (p === '全部猪来源成分') PORK_ALL_TAGS.forEach(t => excludedTags.add(t))
    else if (p === '只避开猪肉本身') excludedTags.add('pork')
  }

  for (const s of seaDetails) {
    if (s === '鱼类' && !paused.has('exclude:fish')) excludedTags.add('fish')
    else if (s === '虾蟹等甲壳类' && !paused.has('exclude:crustacean')) excludedTags.add('crustacean')
    else if (s === '贝类及鱿鱼等软体动物' && !paused.has('exclude:mollusc')) excludedTags.add('mollusc')
    else if (s === '鱼露、蚝油、虾酱等调料' && !paused.has('exclude:seafood_sauce')) {
      ['oyster_sauce', 'fish_sauce', 'shrimp_paste'].forEach(t => excludedTags.add(t))
    } else if (s === '所有水产及其制品' && !paused.has('exclude:seafood')) {
      ['seafood', 'fish', 'crustacean', 'mollusc', 'shellfish', 'oyster_sauce', 'fish_sauce', 'shrimp_paste', 'seafood_stock'].forEach(t => excludedTags.add(t))
    }
  }

  let vegPreset = null
  if (veg && veg !== '非素食') {
    if (veg === '纯素') {
      vegPreset = 'vegan'
      if (!paused.has('venue:vegan')) {
        VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
        VEGAN_EXTRA_TAGS.forEach(t => excludedTags.add(t))
      }
    } else if (veg === '蛋奶素') {
      vegPreset = 'lacto_ovo_vegetarian'
      if (!paused.has('venue:vegetarian')) VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
    } else if (veg === '奶素') {
      vegPreset = 'indian_lacto_vegetarian'
      if (!paused.has('venue:vegetarian')) {
        VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
        excludedTags.add('egg')
      }
    } else if (veg === '蛋素') {
      vegPreset = 'ovo_vegetarian'
      if (!paused.has('venue:vegetarian')) {
        VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
        excludedTags.add('dairy')
      }
    }
  }

  for (const va of vegAvoid) {
    if (va === '畜肉与禽肉') ['meat', 'poultry', 'land_animal'].forEach(t => excludedTags.add(t))
    else if (va === '鱼类') excludedTags.add('fish')
    else if (va === '虾蟹、贝类等') ['crustacean', 'mollusc', 'shellfish'].forEach(t => excludedTags.add(t))
    else if (va === '鸡蛋') excludedTags.add('egg')
    else if (va === '奶制品') excludedTags.add('dairy')
    else if (va === '蜂蜜') excludedTags.add('honey')
    else if (va === '动物油脂') ['animal_fat', 'lard', 'beef_fat'].forEach(t => excludedTags.add(t))
    else if (va === '肉汤') ['animal_stock', 'pork_bone_broth'].forEach(t => excludedTags.add(t))
    else if (va === '鱼露、蚝油等') ['oyster_sauce', 'fish_sauce', 'shrimp_paste'].forEach(t => excludedTags.add(t))
  }

  for (const ve of vegExtra) {
    if (ve === '必须是纯素餐厅' && !paused.has('venue:vegan')) requiredVenueType = 'vegan'
    else if (ve === '必须是全素食餐厅' && !paused.has('venue:vegetarian') && requiredVenueType !== 'vegan') requiredVenueType = 'vegetarian'
    else if (ve === '避开葱蒜等五辛' && !paused.has('exclude:allium')) ALLIUM_TAGS.forEach(t => excludedTags.add(t))
  }

  for (const a of allergyList) {
    const raw = String(a || '').trim()
    if (!raw) continue
    const hit = Object.hasOwn(ALLERGEN_MAP, raw.toLowerCase()) ? ALLERGEN_MAP[raw.toLowerCase()] : undefined
    if (hit) {
      if (paused.has('allergen:' + hit.key) || paused.has('allergen:' + raw.toLowerCase()) || hit.tags.some(t => paused.has('allergen:' + t))) continue
      allergenKeys.set(hit.key, hit)
    } else {
      customUnresolved.push(raw)
    }
  }

  // A saved custom source is independent of the session checkbox overrides.
  for (const row of catalogNotes(answers, paused)) {
    if (row.type === 'preference') continue
    if (row.type === 'allergy') checkContact = true
    const id = row.canonicalId
    if (!id || row.requiresClarification) {
      customUnresolved.push(row.originalText)
    } else if (row.type === 'certification') {
      if (!requiredCertifications.includes(id)) requiredCertifications.push(id)
    } else if (row.type === 'vegetarian') {
      if (id.endsWith('_venue')) {
        if (requiredVenueType !== 'vegan') requiredVenueType = id === 'vegan_venue' ? 'vegan' : 'vegetarian'
      } else {
        VEG_BASE_TAGS.forEach(t => excludedTags.add(t))
        if (id === 'vegan') VEGAN_EXTRA_TAGS.forEach(t => excludedTags.add(t))
        if (id === 'lacto') excludedTags.add('egg')
        if (id === 'ovo') excludedTags.add('dairy')
      }
    } else if (row.type === 'allergy' && Object.hasOwn(ALLERGEN_MAP, id)) {
      const hit = ALLERGEN_MAP[id]
      allergenKeys.set(hit.key, hit)
    } else {
      for (const tag of catalogTags(id)) {
        customTags.add(tag)
        excludedTags.add(tag)
      }
    }
  }
  for (const { tags } of allergenKeys.values()) {
    for (const tag of tags) if (customTags.has(tag)) excludedTags.delete(tag)
  }

  // Session extras from UnifiedFilterBar (meat/seafood + specialty parts/ingredients exclusions)
  for (const ex of extras) {
    if (ex === 'pork') PORK_ALL_TAGS.forEach(t => excludedTags.add(t))
    else if (ex === 'beef') { excludedTags.add('beef'); excludedTags.add('beef_fat') }
    else if (ex === 'seafood') ['seafood', 'fish', 'crustacean', 'mollusc', 'shellfish', 'oyster_sauce', 'fish_sauce', 'shrimp_paste', 'seafood_stock'].forEach(t => excludedTags.add(t))
    else if (ex === 'offal') ['offal', 'liver', 'intestine', 'tripe_stomach', 'kidney_heart_lung', 'brain', 'tongue'].forEach(t => excludedTags.add(t))
    else if (ex === 'poultry_feet') ['chicken_feet', 'duck_goose_feet'].forEach(t => excludedTags.add(t))
    else if (ex === 'trotter_ear_tail') excludedTags.add('trotter_ear_tail')
    else if (ex === 'blood') excludedTags.add('blood')
    else if (ex === 'preserved_egg') excludedTags.add('preserved_egg')
    else if (ex === 'amphibian_reptile') excludedTags.add('amphibian_reptile')
    else if (ex === 'pigeon_quail') excludedTags.add('pigeon_quail')
    else if (ex === 'fish_head_skin') excludedTags.add('fish_head_skin')
    else if (ex === 'cilantro_coriander') excludedTags.add('cilantro_coriander')
    else if (ex === 'bone_in_fish_bones') ['bone_in', 'fine_fish_bones', 'whole_head_served'].forEach(t => excludedTags.add(t))
  }

  // Two-level Religion Filters (7 major religions x 42 flat editable taboos, UNION semantics)
  const religionExcludeRules = []
  const religionPairForbidRules = []
  const religionCertRules = []
  if (religionTaboosById && religionTabooIds.length > 0) {
    const seenTaboo = new Set()
    for (const tid of religionTabooIds) {
      if (seenTaboo.has(tid)) continue
      seenTaboo.add(tid)
      const tb = religionTaboosById.get(tid)
      if (!tb) continue
      if (tb.ruleType === 'ingredient_exclude') {
        religionExcludeRules.push({
          tabooId: tb.id,
          nameZh: tb.nameZh,
          nameEn: tb.nameEn,
          excludeTags: tb.excludeTags || [],
        })
      } else if (tb.ruleType === 'ingredient_pair_forbid') {
        religionPairForbidRules.push({
          tabooId: tb.id,
          nameZh: tb.nameZh,
          nameEn: tb.nameEn,
          forbidPairs: tb.forbidPairs || [],
        })
      } else if (tb.ruleType === 'certification_filter' && tb.certificationRule) {
        religionCertRules.push({
          tabooId: tb.id,
          nameZh: tb.nameZh,
          nameEn: tb.nameEn,
          mode: tb.certificationRule.mode,
          certifications: tb.certificationRule.certifications || [],
          appliesWhenDishHasAnyTag: tb.certificationRule.appliesWhenDishHasAnyTag || ['*'],
          noticeZh: tb.certificationRule.noticeZh || '',
          noticeEn: tb.certificationRule.noticeEn || '',
        })
      }
    }
  }

  const hasAnyRule =
    customUnresolved.length > 0 ||
    requiredCertifications.length > 0 ||
    Boolean(requiredVenueType) ||
    requiredChecks.length > 0 ||
    excludedTags.size > 0 ||
    allergenKeys.size > 0 ||
    religionExcludeRules.length > 0 ||
    religionPairForbidRules.length > 0 ||
    religionCertRules.length > 0 ||
    (allergyUncertain && !paused.has('allergen:uncertain'))

  const mode = !hasAnyRule
    ? (completed.some(section => section !== 'taste') ? 'unrestricted' : 'browse')
    : 'restricted'

  return {
    mode,
    requiredCertifications,
    requiredVenueType,
    requiredChecks,
    vegPreset,
    excludedTags: [...excludedTags],
    allergens: [...allergenKeys.values()],
    religionExcludeRules,
    religionPairForbidRules,
    religionCertRules,
    allergyUncertain: allergyUncertain && !paused.has('allergen:uncertain'),
    customUnresolved, customTags, checkContact,
    ...(merchant ? { needsPorkScope } : {}),
  }
}

class CatalogStore {
  constructor(dataDir, localMenu) {
    this.localMenu = localMenu
    this.dataDir = dataDir || resolveDataDir()
    this.readyPromise = null
    this.venues = []
    this.venuesById = new Map()
    this.dishes = []
    this.dishesById = new Map()
    this.dishToVenueIds = new Map()
    this.tagLabels = new Map()
    this.tagDefinitions = {}
    this.religionFilters = null
    this.religionTaboosById = new Map()
    this.meta = null
  }

  async ensureLoaded() {
    if (!this.readyPromise) {
      this.readyPromise = this._load()
    }
    return this.readyPromise
  }

  async _load() {
    const start = Date.now()

    // 1. Load atomic tag labels + 7-religion two-level filter rules
    const bundledRulesDir = path.join(this.dataDir, 'rules')
    const rulesDir = fs.existsSync(bundledRulesDir) ? bundledRulesDir : path.resolve(this.dataDir, '..', 'rules')
    const rulesTaxonomy = path.join(rulesDir, 'atomic_tags_taxonomy.json')
    if (fs.existsSync(rulesTaxonomy)) {
      const tax = JSON.parse(await fs.promises.readFile(rulesTaxonomy, 'utf8'))
      this.tagDefinitions = tax.tags || {}
      for (const [id, info] of Object.entries(this.tagDefinitions)) {
        this.tagLabels.set(id, { zh: info.zh || id, en: info.en || id.replaceAll('_', ' ') })
      }
    }
    const religionRulesPath = path.join(rulesDir, 'religion_filters.json')
    if (fs.existsSync(religionRulesPath)) {
      this.religionFilters = JSON.parse(await fs.promises.readFile(religionRulesPath, 'utf8'))
      for (const rel of this.religionFilters.religions || []) {
        for (const tb of rel.taboos || []) {
          this.religionTaboosById.set(tb.id, { ...tb, religionId: rel.id })
        }
      }
    }

    // 2. Load linked dishes
    const dishesRaw = JSON.parse(await fs.promises.readFile(path.join(this.dataDir, 'gz_dishes_for_complete_venues.json'), 'utf8'))
    for (const d of dishesRaw.dishes) {
      if (d.names && !d.names.en_canonical && BILINGUAL_NAMES_MAP.dishes?.[d.dish_id]) {
        d.names.en_canonical = BILINGUAL_NAMES_MAP.dishes[d.dish_id]
      }
      const exp = d.atomic_facts?.expanded_tags_by_status || {}
      d._confirmed = new Set(exp.confirmed || [])
      d._likely = new Set(exp.likely_hidden || [])
      d._absent = new Set(exp.absent || [])
      d._unknown = new Set(exp.unknown || [])
      this.dishes.push(d)
      this.dishesById.set(d.dish_id, d)
    }

    // 3. Decide venue dataset mode: default to prototype_demo (1,204 curated-threshold venues)
    //    Set CATALOG_VENUE_SET=complete_all or USE_FULL_VENUE_CATALOG=1 to switch back to all 14,201 venues.
    const wantFull = process.env.CATALOG_VENUE_SET === 'complete_all' || process.env.USE_FULL_VENUE_CATALOG === '1'
    const protoVenuesPath = path.join(this.dataDir, 'gz_venues_prototype_demo.jsonl')
    const protoIndexPath = path.join(this.dataDir, 'dish_to_prototype_demo_venues_index.json')
    const usePrototypeDemo = !wantFull && fs.existsSync(protoVenuesPath) && fs.existsSync(protoIndexPath)
    const venuesFile = usePrototypeDemo ? protoVenuesPath : path.join(this.dataDir, 'gz_venues_complete_all.jsonl')
    const indexFile = usePrototypeDemo ? protoIndexPath : path.join(this.dataDir, 'dish_to_complete_venues_index.json')
    this.venueDatasetMode = usePrototypeDemo ? 'prototype_demo' : 'complete_all'

    // Load dish -> venue IDs inverted index matching active venue dataset
    const invRaw = JSON.parse(await fs.promises.readFile(indexFile, 'utf8'))
    for (const [did, entry] of Object.entries(invRaw.by_dish_id || {})) {
      this.dishToVenueIds.set(did, entry.venue_ids || [])
    }

    // 4. Stream-load active venue dataset
    const rl = readline.createInterface({
      input: fs.createReadStream(venuesFile, { encoding: 'utf8' }),
      crlfDelay: Infinity,
    })
    const districtCounts = {}
    const cuisineCounts = {}
    for await (const line of rl) {
      if (!line.trim()) continue
      const v = JSON.parse(line)
      if (v.names && !v.names.en && BILINGUAL_NAMES_MAP.venues?.[v.venue_id]) {
        v.names.en = BILINGUAL_NAMES_MAP.venues[v.venue_id]
      }
      this.venues.push(v)
      this.venuesById.set(v.venue_id, v)
      const dist = v.location?.district || '未知'
      districtCounts[dist] = (districtCounts[dist] || 0) + 1
      const c = v.path_a_venue_identity?.cuisine_signage_primary || 'other_dining'
      cuisineCounts[c] = (cuisineCounts[c] || 0) + 1
    }

    this.meta = {
      loadedInMs: Date.now() - start,
      venueDatasetMode: this.venueDatasetMode,
      defaultLocation: CANTON_TOWER,
      totalVenues: this.venues.length,
      totalDishes: this.dishes.length,
      verifiedImageDishCount: Object.keys(VERIFIED_DISH_IMAGES).filter(id => this.dishesById.has(id)).length,
      religionFilters: this.religionFilters,
      radiusOptionsKm: [1, 3, 5, 10, null],
      defaultRadiusKm: 3,
      districts: Object.entries(districtCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      cuisines: Object.entries(cuisineCounts)
        .map(([id, count]) => ({
          id,
          zh: CUISINE_META[id]?.zh || id,
          en: CUISINE_META[id]?.en || id.replaceAll('_', ' '),
          countries: CUISINE_META[id]?.countries || [],
          count,
        }))
        .sort((a, b) => b.count - a.count),
      tasteSystem: {
        intensity: [
          { id: 'light', zh: '清淡', en: 'Light' },
          { id: 'balanced', zh: '适中', en: 'Balanced' },
          { id: 'bold', zh: '浓重', en: 'Bold' },
        ],
        flavorPreferences: [
          { id: 'umami', zh: '鲜香', en: 'Umami' },
          { id: 'savory', zh: '咸香', en: 'Savory' },
          { id: 'tangy', zh: '酸爽', en: 'Tangy' },
          { id: 'sweet', zh: '偏甜', en: 'Sweet' },
        ],
        spiciness: [
          { id: 'not_spicy', zh: '不辣', en: 'Not Spicy' },
          { id: 'spicy', zh: '有辣', en: 'Spicy' },
        ],
        menuCategories: [
          { id: 'Meals', zh: '正餐', en: 'Meals' },
          { id: 'Snacks', zh: '小吃/点心', en: 'Snacks' },
          { id: 'DessertsAndDrinks', zh: '甜品/饮品', en: 'Desserts & Drinks' },
        ],
      },
    }
    return this.meta
  }

  tagLabel(tagId) {
    return this.tagLabels.get(tagId) || { zh: tagId, en: tagId.replaceAll('_', ' ') }
  }

  evaluateDish(dish, criteria) {
    if (criteria.mode === 'browse') {
      return {
        status: 'MATCHED',
        matchedRules: [],
        conflicts: [],
        pendingChecks: [makeReason('PROFILE_SKIPPED', 'profile', 'NEEDS_CONFIRMATION', '尚未填写饮食要求，仅供浏览。', 'Browsing only. No dietary requirements entered.')],
      }
    }
    if (criteria.mode === 'unrestricted') {
      return {
        status: 'MATCHED',
        matchedRules: [makeReason('NO_INGREDIENT_RULES', 'ingredient', 'MATCHED', '未设置特殊饮食限制。', 'No dietary restrictions set.')],
        conflicts: [],
        pendingChecks: [],
      }
    }

    const conflicts = []
    const pendingChecks = []
    const matchedRules = []
    const seen = new Set()

    if (criteria.checkContact) {
      pendingChecks.push(makeReason('CROSS_CONTACT_CHECK', 'kitchen', 'NEEDS_CONFIRMATION',
        '共用油锅、厨具和备餐区的情况未核实，请与店员确认。',
        'Please confirm whether fryers, utensils or preparation areas are shared.'))
    }
    if (criteria.customUnresolved.length) {
      pendingChecks.push(makeReason('CUSTOM_UNRESOLVED', 'profile', 'NEEDS_CONFIRMATION',
        '有未能自动核对的自定义饮食要求，请向店员确认。', 'Custom dietary requirements need confirmation with staff.'))
    }
    if (criteria.allergyUncertain) {
      pendingChecks.push(makeReason('ALLERGEN_UNKNOWN', 'profile', 'NEEDS_CONFIRMATION', '您的过敏原尚不确定，点单前请务必与商家核实配料。', 'Your allergens are unconfirmed; verify all ingredients with staff.'))
    }

    const algCore = dish.derived_classifications?.allergen_matrix?.core_14 || {}

    // 1. Allergens
    for (const alg of criteria.allergens) {
      const matStatus = algCore[alg.key]
      const hitConf = matStatus === 'confirmed' || alg.tags.some(t => dish._confirmed.has(t))
      const hitLikely = !hitConf && (matStatus === 'likely_hidden' || alg.tags.some(t => dish._likely.has(t)))
      if (hitConf) {
        const k = 'alg_c_' + alg.key
        if (!seen.has(k)) {
          seen.add(k)
          conflicts.push(makeReason(
            'ALLERGEN_' + alg.key.toUpperCase(), 'allergen', 'EXCLUDED',
            `明确含有${alg.zh}，与您的${alg.zh}过敏要求冲突。`,
            `Confirmed to contain ${alg.en}, conflicting with your allergy.`,
            { ingredientId: alg.key, possible: false }
          ))
        }
      } else if (!hitLikely && matStatus !== 'absent') {
        pendingChecks.push(makeReason(
          'ALLERGEN_' + alg.key.toUpperCase(), 'allergen', 'NEEDS_CONFIRMATION',
          `未能确认是否含有${alg.zh}，请向店员核实。`,
          `No reliable information about ${alg.en}. Confirm with staff.`,
          { ingredientId: alg.key, possible: true }
        ))
      } else if (hitLikely) {
        const k = 'alg_l_' + alg.key
        if (!seen.has(k)) {
          seen.add(k)
          pendingChecks.push(makeReason(
            'ALLERGEN_' + alg.key.toUpperCase(), 'allergen', 'NEEDS_CONFIRMATION',
            `后厨可能含隐性${alg.zh}（如用油/酱料/汤底），点单前请向店员确认或要求调整。`,
            `May contain hidden ${alg.en} (via oil, sauces, or stock); confirm with staff before ordering.`,
            { ingredientId: alg.key, possible: true }
          ))
        }
      }
    }

    // 2. Excluded ingredient tags (religion / veg / custom / session extras)
    for (const tag of criteria.excludedTags) {
      const custom = criteria.customTags?.has(tag)
      const specific = custom && specificStatus(dish, tag)
      const lbl = specificNames.get(tag) || this.tagLabel(tag)
      if (custom && !specific && !this.tagLabels.has(tag)) {
        if (!pendingChecks.some(r => r.ruleId === 'CUSTOM_UNRESOLVED')) {
          pendingChecks.push(makeReason('CUSTOM_UNRESOLVED', 'profile', 'NEEDS_CONFIRMATION',
            '菜谱缺少核对自定义要求所需的食材信息，请向店员确认。',
            'This recipe lacks the ingredient detail needed to verify your request. Please check with staff.'))
        }
      } else if (dish._confirmed.has(tag) || specific === 'confirmed') {
        const k = 'ex_c_' + tag
        if (!seen.has(k)) {
          seen.add(k)
          conflicts.push(makeReason(
            'EXCLUDE_' + tag.toUpperCase(), 'ingredient', 'EXCLUDED',
            `含有${lbl.zh}，与您的忌口要求冲突。`,
            `Contains ${lbl.en}, conflicting with your dietary restriction.`,
            { ingredientId: tag, possible: false }
          ))
        }
      } else if (custom && (specific === 'unknown' || (!specific && !dish._likely.has(tag) && !dish._absent.has(tag)))) {
        pendingChecks.push(makeReason(
          'EXCLUDE_' + tag.toUpperCase(), 'ingredient', 'NEEDS_CONFIRMATION',
          `尚未确认是否含有${lbl.zh}，请向店员核实。`,
          `Please check with staff whether this dish contains ${lbl.en}.`,
          { ingredientId: tag, possible: true }
        ))
      } else if (dish._likely.has(tag) || specific === 'likely_hidden') {
        const k = 'ex_l_' + tag
        if (!seen.has(k)) {
          seen.add(k)
          pendingChecks.push(makeReason(
            'EXCLUDE_' + tag.toUpperCase(), 'ingredient', 'NEEDS_CONFIRMATION',
            `可能含有隐性${lbl.zh}（后厨默认配料/调料），可备注免加并向店员确认。`,
            `May contain hidden ${lbl.en} (common kitchen default); confirm or request omission.`,
            { ingredientId: tag, possible: true }
          ))
        }
      }
    }

    // 3. Two-level Religion Rules: ingredient_exclude & ingredient_pair_forbid
    for (const rule of criteria.religionExcludeRules || []) {
      let hitConfTag = null
      let hitLikelyTag = null
      for (const t of rule.excludeTags) {
        if (dish._confirmed.has(t)) { hitConfTag = t; break }
        if (!hitLikelyTag && dish._likely.has(t)) hitLikelyTag = t
      }
      if (hitConfTag) {
        const lbl = this.tagLabel(hitConfTag)
        const k = 'rel_ex_c_' + rule.tabooId
        if (!seen.has(k)) {
          seen.add(k)
          conflicts.push(makeReason(
            'RELIGION_' + rule.tabooId.toUpperCase(), 'ingredient', 'EXCLUDED',
            `含有${lbl.zh}，违反「${rule.nameZh}」。`,
            `Contains ${lbl.en}, violating “${rule.nameEn}”.`,
            { ingredientId: hitConfTag, possible: false }
          ))
        }
      } else if (hitLikelyTag) {
        const lbl = this.tagLabel(hitLikelyTag)
        const k = 'rel_ex_l_' + rule.tabooId
        if (!seen.has(k)) {
          seen.add(k)
          pendingChecks.push(makeReason(
            'RELIGION_' + rule.tabooId.toUpperCase(), 'ingredient', 'NEEDS_CONFIRMATION',
            `可能含隐性${lbl.zh}，请核实是否符合「${rule.nameZh}」。`,
            `May contain hidden ${lbl.en}; confirm compliance with “${rule.nameEn}”.`,
            { ingredientId: hitLikelyTag, possible: true }
          ))
        }
      }
    }

    for (const rule of criteria.religionPairForbidRules || []) {
      let confPair = null
      let likelyPair = null
      for (const [a, b] of rule.forbidPairs) {
        const aC = dish._confirmed.has(a)
        const bC = dish._confirmed.has(b)
        const aAny = aC || dish._likely.has(a)
        const bAny = bC || dish._likely.has(b)
        if (aC && bC) { confPair = [a, b]; break }
        if (!likelyPair && aAny && bAny) likelyPair = [a, b]
      }
      if (confPair) {
        const la = this.tagLabel(confPair[0])
        const lb = this.tagLabel(confPair[1])
        conflicts.push(makeReason(
          'RELIGION_' + rule.tabooId.toUpperCase(), 'ingredient', 'EXCLUDED',
          `同菜同时含${la.zh}与${lb.zh}，违反「${rule.nameZh}」。`,
          `Combines ${la.en} with ${lb.en} in the same dish, violating “${rule.nameEn}”.`,
          { possible: false }
        ))
      } else if (likelyPair) {
        const la = this.tagLabel(likelyPair[0])
        const lb = this.tagLabel(likelyPair[1])
        pendingChecks.push(makeReason(
          'RELIGION_' + rule.tabooId.toUpperCase(), 'ingredient', 'NEEDS_CONFIRMATION',
          `可能同时含${la.zh}与${lb.zh}，请向店员确认是否符合「${rule.nameZh}」。`,
          `May combine ${la.en} with ${lb.en}; confirm “${rule.nameEn}” with staff.`,
          { possible: true }
        ))
      }
    }

    // 4. Legacy profile-level Halal meat Zabiha check (when not already covered by religionCertRules)
    if (
      criteria.requiredCertifications.includes('halal') &&
      !(criteria.religionCertRules || []).some(r => r.tabooId === 'islam_zabiha_certified') &&
      (dish._confirmed.has('meat') || dish._confirmed.has('poultry') || dish._confirmed.has('land_animal')) &&
      !dish._confirmed.has('pork')
    ) {
      pendingChecks.push(makeReason(
        'HALAL_MEAT_SOURCE', 'certification', 'NEEDS_CONFIRMATION',
        '含肉禽主料，需确认门店使用清真屠宰肉源（Zabiha）。',
        'Contains meat/poultry; confirm certified Halal (Zabiha) meat sourcing on site.'
      ))
    }

    if (conflicts.length > 0) {
      return { status: 'EXCLUDED', matchedRules, conflicts, pendingChecks }
    }
    if (pendingChecks.length > 0) {
      return { status: 'NEEDS_CONFIRMATION', matchedRules, conflicts, pendingChecks }
    }
    matchedRules.push(makeReason(
      'INGREDIENTS_CHECKED', 'ingredient', 'MATCHED',
      '已按标准菜谱与隐性调料库核对，未发现与当前要求冲突的原料。',
      'Checked against standard recipes and hidden condiment priors; no conflicts found.'
    ))
    return { status: 'MATCHED', matchedRules, conflicts, pendingChecks }
  }

  matchesDishFilters(dish, filters) {
    if (!filters) return true
    if (filters.menuCategories && filters.menuCategories.size > 0 && !filters.menuCategories.has(dish.menu_category)) {
      return false
    }
    if (filters.cookingMethods?.length && !filters.cookingMethods.some(m => dish.sensory_profile?.cooking_methods?.includes(m))) {
      return false
    }
    const tt = dish.derived_classifications?.taste_tags || {}
    if (filters.intensity && tt.intensity !== filters.intensity) return false
    if (filters.spiciness && tt.spiciness !== filters.spiciness) return false
    if (filters.flavorPreferences && filters.flavorPreferences.length > 0) {
      const dishPrefs = tt.flavor_preferences || []
      if (!filters.flavorPreferences.some(fp => dishPrefs.includes(fp))) return false
    }
    return true
  }

  evaluateDishCertOnVenue(dish, venue, certRules) {
    if (!certRules || certRules.length === 0) return { status: 'MATCHED', reasons: [] }
    const certs = venue.path_a_venue_identity?.certifications || {}
    const reasons = []
    let worst = 'MATCHED'

    for (const rule of certRules) {
      if (rule.appliesWhenDishHasAnyTag.includes('*') && rule.mode === 'require_any') continue
      const applies = rule.appliesWhenDishHasAnyTag.includes('*') || rule.appliesWhenDishHasAnyTag.some(t => dish._confirmed.has(t) || dish._likely.has(t))
      if (!applies) continue

      const statuses = rule.certifications.map(cid => certs[cid]?.status || 'unknown')

      if (rule.mode === 'require_any') {
        if (statuses.includes('certified')) {
          reasons.push(makeReason('CERT_' + rule.tabooId.toUpperCase(), 'certification', 'MATCHED', `已核实满足「${rule.nameZh}」。`, `Verified for “${rule.nameEn}”.`))
        } else if (statuses.includes('signage_clue')) {
          if (worst === 'MATCHED') worst = 'NEEDS_CONFIRMATION'
          reasons.push(makeReason(
            'CERT_' + rule.tabooId.toUpperCase(), 'certification', 'NEEDS_CONFIRMATION',
            `${rule.nameZh}：该店有门头/品类线索（L2），现场请核实有效认证。`,
            `${rule.nameEn}: signage/category clue (L2); verify official certification on site.`
          ))
        } else {
          worst = 'EXCLUDED'
          reasons.push(makeReason(
            'CERT_' + rule.tabooId.toUpperCase(), 'certification', 'EXCLUDED',
            `未具备「${rule.nameZh}」所需的门店认证/标注。`,
            `Venue lacks required certification/labeling for “${rule.nameEn}”.`
          ))
        }
      } else if (rule.mode === 'forbid_any') {
        // e.g., Sikh no Kutha meat: exclude Halal/Kosher certified or signage-clue venues when dish contains meat
        if (statuses.some(st => st === 'certified' || st === 'signage_clue')) {
          worst = 'EXCLUDED'
          reasons.push(makeReason(
            'CERT_' + rule.tabooId.toUpperCase(), 'certification', 'EXCLUDED',
            `该店标注为清真/洁食肉源，与「${rule.nameZh}」冲突。`,
            `Venue is labeled Halal/Kosher ritual-slaughter meat, conflicting with “${rule.nameEn}”.`
          ))
        }
      }
    }
    return { status: worst, reasons }
  }

  venueRequirements(venue, criteria) {
    const certRules = criteria.religionCertRules
    const conflicts = []
    const pendingChecks = []
    const matchedRules = []
    const pa = venue.path_a_venue_identity || {}
    const certs = pa.certifications || {}

    // Path A: Certification checks
    for (const certId of criteria.requiredCertifications) {
      if (certId === 'halal') {
        const st = certs.halal_certified?.status || 'unknown'
        if (st === 'certified') {
          matchedRules.push(makeReason('HALAL_CERTIFICATION', 'certification', 'MATCHED', '该门店清真认证已核实。', 'Verified Halal certification.'))
        } else if (st === 'signage_clue') {
          pendingChecks.push(makeReason('HALAL_SIGNAGE_CLUE', 'certification', 'NEEDS_CONFIRMATION', '门头/品类标注为清真菜馆线索（L2），现场请核实有效清真证书。', 'Halal cuisine/signage clue (L2); verify official Halal certificate on site.'))
        } else if (st === 'not_certified') {
          conflicts.push(makeReason('HALAL_CERTIFICATION', 'certification', 'EXCLUDED', '该门店非清真认证餐厅。', 'Venue is not Halal-certified.'))
        } else {
          pendingChecks.push(makeReason('HALAL_CERTIFICATION', 'certification', 'NEEDS_CONFIRMATION', '该门店清真认证状态未知，需到店核实。', 'Halal certification status unknown; confirm on site.'))
        }
      } else if (certId === 'kosher') {
        const st = certs.kosher_certified?.status || 'unknown'
        if (st === 'certified') {
          matchedRules.push(makeReason('KOSHER_CERTIFICATION', 'certification', 'MATCHED', '该门店犹太洁食认证已核实。', 'Verified Kosher certification.'))
        } else if (st === 'not_certified') {
          conflicts.push(makeReason('KOSHER_CERTIFICATION', 'certification', 'EXCLUDED', '该门店无犹太洁食认证。', 'Venue is not Kosher-certified.'))
        } else {
          pendingChecks.push(makeReason('KOSHER_CERTIFICATION', 'certification', 'NEEDS_CONFIRMATION', '该门店犹太洁食认证状态未知，需到店核实。', 'Kosher certification status unknown; confirm on site.'))
        }
      }
    }

    // Path A: Pure Vegetarian / Vegan venue requirement (when explicitly requested)
    const isPureVeg = Boolean(pa.is_pure_vegetarian_venue)
    if (criteria.requiredVenueType === 'vegetarian') {
      if (isPureVeg) {
        matchedRules.push(makeReason('VEGETARIAN_VENUE', 'venue', 'MATCHED', '该门店标注为纯素/素食专营馆（L2）。', 'Listed as a dedicated vegetarian venue (L2).'))
      } else {
        conflicts.push(makeReason('VEGETARIAN_VENUE', 'venue', 'EXCLUDED', '该门店不是全素食专营餐厅。', 'Venue is not vegetarian-only.'))
      }
    } else if (criteria.requiredVenueType === 'vegan') {
      if (isPureVeg) {
        pendingChecks.push(makeReason('VEGAN_VENUE', 'venue', 'NEEDS_CONFIRMATION', '该门店为素食馆，请现场核实是否整店纯素（不含蛋奶）。', 'Vegetarian venue; confirm whether the entire kitchen is strictly vegan (egg & dairy free).'))
      } else {
        conflicts.push(makeReason('VEGAN_VENUE', 'venue', 'EXCLUDED', '该门店不是纯素专营餐厅。', 'Venue is not vegan-only.'))
      }
    }

    // Kitchen checks (e.g., meat_dairy_separation)
    for (const chk of criteria.requiredChecks) {
      pendingChecks.push(makeReason(chk.toUpperCase(), 'kitchen', 'NEEDS_CONFIRMATION', '需现场核实厨房操作规范（如肉奶分离）。', `Confirm kitchen practice on site (${chk.replaceAll('_', ' ')}).`))
    }

    // Religion certification_filter rules applying to whole venue (appliesWhenDishHasAnyTag: ["*"])
    for (const rule of certRules) {
      if (!rule.appliesWhenDishHasAnyTag.includes('*')) continue
      const statuses = rule.certifications.map(cid => certs[cid]?.status || 'unknown')
      if (rule.mode === 'require_any') {
        if (statuses.includes('certified')) {
          matchedRules.push(makeReason('CERT_' + rule.tabooId.toUpperCase(), 'certification', 'MATCHED', `已核实满足「${rule.nameZh}」。`, `Verified for “${rule.nameEn}”.`))
        } else if (statuses.includes('signage_clue')) {
          pendingChecks.push(makeReason('CERT_' + rule.tabooId.toUpperCase(), 'certification', 'NEEDS_CONFIRMATION', `${rule.nameZh}：该店具备门头/品类线索（L2），现场请核实。`, `${rule.nameEn}: signage clue (L2); confirm on site.`))
        } else {
          conflicts.push(makeReason('CERT_' + rule.tabooId.toUpperCase(), 'certification', 'EXCLUDED', `未具备「${rule.nameZh}」所需认证/无猪肉后厨标注。`, `Venue lacks required certification/pork-free kitchen label for “${rule.nameEn}”.`))
        }
      }
    }
    return { conflicts, pendingChecks, matchedRules, isPureVeg, certs }
  }

  // Apply venue evidence to each serving location without mutating the shared
  // recipe evaluation. A signage clue alone cannot verify a dish.
  atVenue(dish, recipe, venue, criteria, checks) {
    if (recipe.status === 'EXCLUDED' || criteria.mode !== 'restricted') return recipe
    const cert = this.evaluateDishCertOnVenue(dish, venue, criteria.religionCertRules)
    const conflicts = [...checks.conflicts, ...cert.reasons.filter(r => r.status === 'EXCLUDED')]
    const pendingChecks = [...checks.pendingChecks, ...cert.reasons.filter(r => r.status === 'NEEDS_CONFIRMATION')]
    if (!conflicts.length && !pendingChecks.length) return recipe
    return {
      ...recipe, status: conflicts.length ? 'EXCLUDED' : 'NEEDS_CONFIRMATION',
      conflicts: [...recipe.conflicts, ...conflicts],
      pendingChecks: [...recipe.pendingChecks, ...pendingChecks],
    }
  }

  evaluateVenue(venue, criteria, dishEvalCache, dishFilters = null) {
    const matchedDishIds = []
    const pendingDishIds = []
    const excludedDishIds = []
    const rawMatchedIds = venue.path_b_menu_derived?.matched_dish_ids || []
    const hasDishFilters = Boolean(
      dishFilters && (
        (dishFilters.menuCategories && dishFilters.menuCategories.size > 0) ||
        dishFilters.cookingMethods?.length ||
        dishFilters.intensity ||
        dishFilters.spiciness ||
        (dishFilters.flavorPreferences && dishFilters.flavorPreferences.length > 0)
      )
    )
    const certRules = criteria.religionCertRules || []
    const checks = this.venueRequirements(venue, criteria)
    const { conflicts, pendingChecks, matchedRules, isPureVeg, certs } = checks
    let tasteMatchedAny = false
    const certPendingMap = new Map()

    for (const did of rawMatchedIds) {
      const dish = this.dishesById.get(did)
      if (!dish) continue
      if (hasDishFilters && !this.matchesDishFilters(dish, dishFilters)) continue
      tasteMatchedAny = true

      let dec = dishEvalCache.get(did)
      if (!dec) {
        dec = this.evaluateDish(dish, criteria)
        dishEvalCache.set(did, dec)
      }
      const decision = this.atVenue(dish, dec, venue, criteria, checks)
      const finalStatus = decision.status
      for (const r of decision.pendingChecks) {
        if (r.ruleType === 'certification') certPendingMap.set(r.ruleId, r)
      }

      if (finalStatus === 'MATCHED') matchedDishIds.push(did)
      else if (finalStatus === 'NEEDS_CONFIRMATION') pendingDishIds.push(did)
      else excludedDishIds.push(did)
    }

    // If taste/category filters are active and zero dishes at this venue match them, exclude the venue.
    if (hasDishFilters && !tasteMatchedAny) {
      return {
        status: 'EXCLUDED',
        matchedRules: [],
        conflicts: [makeReason('TASTE_FILTER_MISMATCH', 'menu', 'EXCLUDED', '该门店已收录菜品暂无符合当前口味/分类筛选的菜品。', 'No recorded dishes at this venue match the selected taste/category filters.')],
        pendingChecks: [],
        matchedDishIds,
        pendingDishIds,
        excludedDishIds,
        signageBadge: this._venueSignageBadge(venue),
      }
    }

    if (criteria.mode === 'browse') {
      return {
        status: 'MATCHED',
        matchedRules: [],
        conflicts: [],
        pendingChecks: [makeReason('PROFILE_SKIPPED', 'profile', 'NEEDS_CONFIRMATION', '尚未填写饮食要求，仅供浏览。', 'Browsing only.')],
        matchedDishIds,
        pendingDishIds,
        excludedDishIds,
        signageBadge: this._venueSignageBadge(venue),
      }
    }

    if (criteria.mode === 'unrestricted') {
      return {
        status: 'MATCHED',
        matchedRules: [makeReason('MENU_MATCH', 'menu', 'MATCHED', `${matchedDishIds.length} 道标准菜品符合当前筛选。`, `${matchedDishIds.length} recorded dish(es) match your filters.`)],
        conflicts: [],
        pendingChecks: [],
        matchedDishIds,
        pendingDishIds,
        excludedDishIds,
        signageBadge: this._venueSignageBadge(venue),
      }
    }

    for (const r of certPendingMap.values()) {
      if (!pendingChecks.some(x => x.ruleId === r.ruleId)) pendingChecks.push(r)
    }

    // Path B: Menu dish summary
    if (matchedDishIds.length > 0) {
      matchedRules.push(makeReason('MENU_MATCH', 'menu', 'MATCHED', `${matchedDishIds.length} 道已收录菜品符合当前条件。`, `${matchedDishIds.length} recorded dish(es) match your requirements.`))
    } else if (pendingDishIds.length > 0) {
      pendingChecks.push(makeReason('MENU_PENDING_ONLY', 'menu', 'NEEDS_CONFIRMATION', `有 ${pendingDishIds.length} 道菜品含可调整/待确认项，点单前请向店员确认。`, `${pendingDishIds.length} dish(es) have modifiable or unconfirmed ingredients; confirm with staff.`))
    } else if (!isPureVeg && certs.halal_certified?.status !== 'signage_clue') {
      conflicts.push(makeReason('NO_MATCHING_DISHES', 'menu', 'EXCLUDED', '已收录菜单中暂无符合您饮食要求的菜品。', 'None of the recorded dishes match your dietary requirements.'))
    } else if (certRules.length > 0) {
      conflicts.push(makeReason('NO_MATCHING_DISHES', 'menu', 'EXCLUDED', '已收录菜单中暂无符合当前宗教禁忌筛选的菜品。', 'None of the recorded dishes match the active religion taboo filters.'))
    }

    let status = 'MATCHED'
    if (conflicts.length > 0) status = 'EXCLUDED'
    else if (pendingChecks.length > 0 || matchedDishIds.length === 0) status = 'NEEDS_CONFIRMATION'

    return {
      status,
      matchedRules,
      conflicts,
      pendingChecks,
      matchedDishIds,
      pendingDishIds,
      excludedDishIds,
      signageBadge: this._venueSignageBadge(venue),
    }
  }

  _venueSignageBadge(venue) {
    const pa = venue.path_a_venue_identity || {}
    const badges = []
    if (pa.certifications?.halal_certified?.status === 'signage_clue') {
      badges.push({ id: 'halal_signage', tier: 'L2', zh: '清真线索 · 待核证', en: 'Halal Signage · Confirm Cert' })
    }
    if (pa.is_pure_vegetarian_venue) {
      badges.push({ id: 'pure_veg', tier: 'L2', zh: '素食专营馆', en: 'Vegetarian Venue' })
    }
    return badges
  }

  formatVenueSummary(venue, evalResult, distanceMeters) {
    const cuisineId = venue.path_a_venue_identity?.cuisine_signage_primary || 'other_dining'
    const cm = CUISINE_META[cuisineId] || CUISINE_META.other_dining
    const tf = venue.self_contained_qualification_summary?.taste_and_cuisine_facets || {}
    const previewIds = evalResult.matchedDishIds.length > 0
      ? evalResult.matchedDishIds
      : evalResult.pendingDishIds.length > 0
        ? evalResult.pendingDishIds
        : (venue.path_b_menu_derived?.matched_dish_ids || [])
    const previewById = new Map((venue.path_b_menu_derived?.matched_dishes_preview || []).map(d => [d.dish_id, d]))
    const sampleDishes = previewIds.slice(0, 4).map(did => {
      const p = previewById.get(did)
      const d = this.dishesById.get(did)
      const zh = p?.zh || d?.names?.zh_canonical || did
      const en = (p?.en || d?.names?.en_canonical || '').trim() || zh
      return { dishId: did, zh, en }
    })

    return {
      venueId: venue.venue_id,
      inDemo60: Boolean(venue.in_demo_60),
      verificationTier: venue.verification_tier,
      nameZh: venue.names.zh,
      nameEn: venue.names.en || venue.names.zh,
      displayName: venue.names.display || venue.names.zh,
      cuisineId,
      cuisineZh: cm.zh,
      cuisineEn: cm.en,
      cuisineCountries: cm.countries,
      district: venue.location.district,
      businessArea: venue.location.business_area,
      address: venue.location.address,
      latWgs84: venue.location.lat_wgs84,
      lonWgs84: venue.location.lon_wgs84,
      latGcj02: venue.location.lat_gcj02,
      lonGcj02: venue.location.lon_gcj02,
      distanceMeters,
      rating: venue.business.rating,
      priceRmb: venue.business.price_rmb,
      priceLevel: priceLevelFromRmb(venue.business.price_rmb),
      openingHours: venue.business.opening_hours,
      phones: venue.business.phones || [],
      coverPhoto: venue.business.cover_photo,
      badges: venue.business.badges || [],
      signageBadges: evalResult.signageBadge,
      isPureVegetarianVenue: Boolean(venue.path_a_venue_identity?.is_pure_vegetarian_venue),
      halalStatus: venue.path_a_venue_identity?.certifications?.halal_certified?.status || 'unknown',
      status: evalResult.status,
      matchedDishCount: evalResult.matchedDishIds.length,
      pendingDishCount: evalResult.pendingDishIds.length,
      excludedDishCount: evalResult.excludedDishIds.length,
      totalDishCount: venue.path_b_menu_derived?.matched_dish_count || 0,
      sampleDishes,
      tasteFacets: {
        intensities: tf.available_intensities || [],
        flavors: tf.available_flavor_preferences || [],
        spiciness: tf.available_spiciness || [],
      },
      matchedRules: evalResult.matchedRules,
      conflicts: evalResult.conflicts,
      pendingChecks: evalResult.pendingChecks,
    }
  }

  formatDishCard(dish, evalResult, nearestVenue, nearestDist, nearbyVenueCount) {
    const tt = dish.derived_classifications?.taste_tags || {}
    return {
      dishId: dish.dish_id,
      nameZh: dish.names.zh_canonical,
      nameEn: (dish.names.en_canonical || '').trim() || dish.names.zh_canonical,
      dishImage: VERIFIED_DISH_IMAGES[dish.dish_id] || null,
      dishCategory: dish.dish_category,
      menuCategory: dish.menu_category,
      servingTemperature: dish.serving_temperature,
      tasteTags: {
        intensity: tt.intensity,
        intensityZh: tt.intensity_zh,
        intensityEn: tt.intensity_en,
        flavorPreferences: tt.flavor_preferences || [],
        flavorPreferencesZh: tt.flavor_preferences_zh || [],
        flavorPreferencesEn: tt.flavor_preferences_en || [],
        spiciness: tt.spiciness,
        spicinessZh: tt.spiciness_zh,
        spicinessEn: tt.spiciness_en,
        compositeScore: tt.intensity_factors?.composite_score ?? null,
      },
      cookingMethods: dish.sensory_profile?.cooking_methods || [],
      flavorBridgeNotes: dish.sensory_profile?.flavor_bridge_notes || '',
      flavorBridgeNotesZh: DISH_NOTES_BILINGUAL.notesZh?.[dish.dish_id] || '',
      taggingLayer: dish.audit_meta?.tagging_layer || 'C_title_and_kitchen_prior',
      confidenceGrade: dish.audit_meta?.confidence_grade || '',
      recipePriorN: dish.audit_meta?.recipe_prior_n || 0,
      status: evalResult.status,
      matchedRules: evalResult.matchedRules,
      conflicts: evalResult.conflicts,
      pendingChecks: evalResult.pendingChecks,
      nearbyVenueCount,
      nearestVenueDistanceMeters: nearestDist,
      nearestVenue: nearestVenue ? {
        venueId: nearestVenue.venue_id,
        nameZh: nearestVenue.names.zh,
        nameEn: nearestVenue.names.en || nearestVenue.names.zh,
        district: nearestVenue.location.district,
        priceRmb: nearestVenue.business.price_rmb,
        rating: nearestVenue.business.rating,
        coverPhoto: nearestVenue.business.cover_photo,
      } : null,
    }
  }

  formatDishDetail(dish, evalResult) {
    const tt = dish.derived_classifications?.taste_tags || {}
    const exp = dish.atomic_facts?.expanded_tags_by_status || {}
    const factEntries = (dish.atomic_facts?.fact_entries || []).map(fe => ({
      refId: fe.ref_id,
      labelZh: fe.label_zh,
      status: fe.status,
      sourceType: fe.source_type,
      tags: (fe.tags || []).map(t => ({ id: t, ...this.tagLabel(t) })),
    }))
    const algCore = dish.derived_classifications?.allergen_matrix?.core_14 || {}
    const allergens = {
      confirmed: [],
      likelyHidden: [],
      absent: [],
      unknown: [],
    }
    for (const [k, st] of Object.entries(algCore)) {
      const info = ALLERGEN_MAP[k] || { key: k, zh: k, en: k.replaceAll('_', ' ') }
      const item = { id: k, zh: info.zh, en: info.en }
      if (st === 'confirmed') allergens.confirmed.push(item)
      else if (st === 'likely_hidden') allergens.likelyHidden.push(item)
      else if (st === 'absent') allergens.absent.push(item)
      else allergens.unknown.push(item)
    }

    return {
      dishId: dish.dish_id,
      nameZh: dish.names.zh_canonical,
      nameEn: (dish.names.en_canonical || '').trim() || dish.names.zh_canonical,
      dishImage: VERIFIED_DISH_IMAGES[dish.dish_id] || null,
      aliases: dish.names.raw_menu_aliases || [],
      dishCategory: dish.dish_category,
      menuCategory: dish.menu_category,
      servingTemperature: dish.serving_temperature,
      tasteTags: {
        intensity: tt.intensity,
        intensityZh: tt.intensity_zh,
        intensityEn: tt.intensity_en,
        flavorPreferences: tt.flavor_preferences || [],
        flavorPreferencesZh: tt.flavor_preferences_zh || [],
        flavorPreferencesEn: tt.flavor_preferences_en || [],
        spiciness: tt.spiciness,
        spicinessZh: tt.spiciness_zh,
        spicinessEn: tt.spiciness_en,
        factors: tt.intensity_factors || null,
        taggingMethod: tt.tagging_method || '',
      },
      cookingMethods: dish.sensory_profile?.cooking_methods || [],
      textures: dish.sensory_profile?.textures || [],
      flavorBridgeNotes: dish.sensory_profile?.flavor_bridge_notes || '',
      flavorBridgeNotesZh: DISH_NOTES_BILINGUAL.notesZh?.[dish.dish_id] || '',
      factEntries,
      confirmedTags: (exp.confirmed || []).map(t => ({ id: t, ...this.tagLabel(t) })),
      likelyHiddenTags: (exp.likely_hidden || []).map(t => ({ id: t, ...this.tagLabel(t) })),
      allergens,
      vegetarianCompatibility: dish.derived_classifications?.vegetarian_compatibility || {},
      religionStatus: dish.derived_classifications?.religion_taboo_hits?.by_religion_default_status || {},
      actionableTipsZh: dish.derived_classifications?.actionable_dining_tips_zh || [],
      actionableTipsEn: DISH_NOTES_BILINGUAL.tipsEn?.[dish.dish_id] || [],
      taggingLayer: dish.audit_meta?.tagging_layer || '',
      confidenceGrade: dish.audit_meta?.confidence_grade || '',
      recipePriorN: dish.audit_meta?.recipe_prior_n || 0,
      status: evalResult.status,
      matchedRules: evalResult.matchedRules,
      conflicts: evalResult.conflicts,
      pendingChecks: evalResult.pendingChecks,
    }
  }

  async queryVenues(body = {}) {
    await this.ensureLoaded()
    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : CANTON_TOWER.latWgs84
    const lon = Number.isFinite(Number(body.lon)) ? Number(body.lon) : CANTON_TOWER.lonWgs84
    const radiusKm = body.radiusKm === null || body.radiusKm === undefined || body.radiusKm === '' ? null : Number(body.radiusKm)
    const radiusMeters = radiusKm && Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm * 1000 : null
    const cuisines = new Set(Array.isArray(body.cuisines) ? body.cuisines : [])
    const menuCategories = new Set(Array.isArray(body.menuCategories) ? body.menuCategories : [])
    const intensity = body.intensity || null
    const flavorPreferences = Array.isArray(body.flavorPreferences) ? body.flavorPreferences : []
    const spiciness = body.spiciness || null
    const homeCountry = body.homeCountryOnly && body.homeCountry ? String(body.homeCountry).toUpperCase() : ''
    const search = String(body.search || '').trim().toLowerCase()
    const statusTab = body.statusTab || 'matched' // matched | pending | all
    const offset = Math.max(0, Number(body.offset) || 0)
    const limit = Math.min(100, Math.max(1, Number(body.limit) || 24))

    const criteria = parseCriteria(body.profile, {
      pausedNeeds: body.pausedNeeds,
      extras: body.extras,
      religionTabooIds: body.religionTabooIds,
      overrideVeg: body.overrideVeg,
      overrideVegExtra: body.overrideVegExtra,
      overrideAllergens: body.overrideAllergens,
    }, this.religionTaboosById)
    const dishFilters = { cookingMethods: Array.isArray(body.cookingMethods) ? body.cookingMethods : [], menuCategories, intensity, flavorPreferences, spiciness }
    const dishEvalCache = new Map()

    const matched = []
    const pending = []
    let excludedCount = 0

    for (const v of this.venues) {
      const dist = haversineMeters(lat, lon, v.location.lat_wgs84, v.location.lon_wgs84)
      if (radiusMeters !== null && dist > radiusMeters) continue

      const cuisineId = v.path_a_venue_identity?.cuisine_signage_primary || 'other_dining'
      if (cuisines.size > 0 && !cuisines.has(cuisineId)) continue

      if (Array.isArray(body.districts) && body.districts.length && !body.districts.includes(v.location.district)) continue
      if (homeCountry) {
        const countries = CUISINE_META[cuisineId]?.countries || []
        if (!countries.includes(homeCountry)) continue
      }

      if (search) {
        const hay = `${CUISINE_META[cuisineId]?.zh} ${CUISINE_META[cuisineId]?.en} ${v.names.zh} ${v.names.en || ''} ${v.location.district} ${v.location.business_area || ''} ${v.location.address}`.toLowerCase()
        if (!hay.includes(search)) continue
      }

      const ev = this.evaluateVenue(v, criteria, dishEvalCache, dishFilters)
      if (ev.status === 'EXCLUDED') {
        excludedCount++
      } else if (ev.status === 'NEEDS_CONFIRMATION' && criteria.mode !== 'browse') {
        pending.push({ v, ev, dist })
      } else {
        matched.push({ v, ev, dist })
      }
    }

    // Sort within active distance radius: 'distance' (default) or 'dish_count' (most recorded dishes first)
    const sortBy = body.sortBy === 'dish_count' ? 'dish_count' : 'distance'
    const totalDishes = v => v.path_b_menu_derived?.matched_dish_count ?? 0
    const byDistance = (a, b) => a.dist - b.dist || a.v.venue_id.localeCompare(b.v.venue_id)
    const byDishCount = (a, b) =>
      totalDishes(b.v) - totalDishes(a.v) ||
      b.ev.matchedDishIds.length - a.ev.matchedDishIds.length ||
      a.dist - b.dist ||
      a.v.venue_id.localeCompare(b.v.venue_id)
    const comparator = sortBy === 'dish_count' ? byDishCount : byDistance
    matched.sort(comparator)
    pending.sort(comparator)

    let target
    if (criteria.mode === 'browse' || statusTab === 'all') {
      target = [...matched, ...pending].sort(comparator)
    } else if (statusTab === 'pending') {
      target = pending
    } else {
      target = matched
    }

    const page = target.slice(offset, offset + limit).map(({ v, ev, dist }) => this.formatVenueSummary(v, ev, dist))

    return {
      criteria: { mode: criteria.mode, requiredCertifications: criteria.requiredCertifications, requiredVenueType: criteria.requiredVenueType },
      location: { lat, lon, radiusKm },
      counts: {
        matched: matched.length,
        pending: pending.length,
        excluded: excludedCount,
        totalInRadius: matched.length + pending.length + excludedCount,
      },
      pagination: { offset, limit, total: target.length, hasMore: offset + limit < target.length },
      items: page,
    }
  }

  async getVenueDetail(venueId, body = {}) {
    await this.ensureLoaded()
    if (this.localMenu && venueId === merchantId) {
      const criteria = parseCriteria(body.profile, body, this.religionTaboosById, true)
      return merchantVenue(this, await this.localMenu.read(), criteria)
    }
    const v = this.venuesById.get(venueId)
    if (!v) return null

    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : CANTON_TOWER.latWgs84
    const lon = Number.isFinite(Number(body.lon)) ? Number(body.lon) : CANTON_TOWER.lonWgs84
    const dist = haversineMeters(lat, lon, v.location.lat_wgs84, v.location.lon_wgs84)
    const criteria = parseCriteria(body.profile, {
      pausedNeeds: body.pausedNeeds,
      extras: body.extras,
      religionTabooIds: body.religionTabooIds,
      overrideVeg: body.overrideVeg,
      overrideVegExtra: body.overrideVegExtra,
      overrideAllergens: body.overrideAllergens,
    }, this.religionTaboosById)
    const dishEvalCache = new Map()
    const ev = this.evaluateVenue(v, criteria, dishEvalCache)
    const checks = this.venueRequirements(v, criteria)
    const dishes = []
    for (const did of v.path_b_menu_derived?.matched_dish_ids || []) {
      const d = this.dishesById.get(did)
      if (!d) continue
      const recipe = dishEvalCache.get(did) || this.evaluateDish(d, criteria)
      dishes.push(this.formatDishDetail(d, this.atVenue(d, recipe, v, criteria, checks)))
    }

    const pa = v.path_a_venue_identity || {}
    const kitchenPriors = (pa.kitchen_environment_risks || []).map(item => ({
      id: item.risk_tag || 'kitchen_risk',
      status: item.status || 'likely_hidden',
      zh: item.note_zh || item.risk_tag,
      en: KITCHEN_RISK_EN[item.risk_tag] || (item.risk_tag || 'kitchen risk').replaceAll('_', ' '),
    }))

    return {
      criteria: {
        mode: criteria.mode,
        requiredCertifications: criteria.requiredCertifications,
        requiredVenueType: criteria.requiredVenueType,
        requiredChecks: criteria.requiredChecks,
        excludedTags: criteria.excludedTags,
        allergens: criteria.allergens.map(a => a.key),
        allergyUncertain: criteria.allergyUncertain,
      },
      venue: {
        ...this.formatVenueSummary(v, ev, dist),
        photoUrls: v.business.photo_urls || [],
        website: v.business.website || '',
        legalEntity: v.names.legal_entity || '',
        zoneName: v.location.zone_name || '',
        certifications: pa.certifications || {},
        kitchenRiskPriors: kitchenPriors,
        frontendTiers: v.frontend_filter_tiers || {},
      },
      dishes,
    }
  }

  async queryDishes(body = {}) {
    await this.ensureLoaded()
    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : CANTON_TOWER.latWgs84
    const lon = Number.isFinite(Number(body.lon)) ? Number(body.lon) : CANTON_TOWER.lonWgs84
    const radiusKm = body.radiusKm === null || body.radiusKm === undefined || body.radiusKm === '' ? null : Number(body.radiusKm)
    const radiusMeters = radiusKm && Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm * 1000 : null
    const cuisines = new Set(Array.isArray(body.cuisines) ? body.cuisines : [])
    const menuCategories = new Set(Array.isArray(body.menuCategories) ? body.menuCategories : [])
    const intensity = body.intensity || null // light | balanced | bold
    const flavorPreferences = Array.isArray(body.flavorPreferences) ? body.flavorPreferences : []
    const spiciness = body.spiciness || null // not_spicy | spicy
    const search = String(body.search || '').trim().toLowerCase()
    const onlyWithVerifiedImage = Boolean(body.onlyWithVerifiedImage)
    const statusTab = body.statusTab || 'matched' // matched | pending | all
    const offset = Math.max(0, Number(body.offset) || 0)
    const limit = Math.min(100, Math.max(1, Number(body.limit) || 24))

    const criteria = parseCriteria(body.profile, {
      pausedNeeds: body.pausedNeeds,
      extras: body.extras,
      religionTabooIds: body.religionTabooIds,
      overrideVeg: body.overrideVeg,
      overrideVegExtra: body.overrideVegExtra,
      overrideAllergens: body.overrideAllergens,
    }, this.religionTaboosById)
    const certRules = criteria.religionCertRules || []

    // Step 1: Precompute qualifying venues within radius & cuisine filter + their distance
    const venueDistMap = new Map()
    for (const v of this.venues) {
      const dist = haversineMeters(lat, lon, v.location.lat_wgs84, v.location.lon_wgs84)
      if (radiusMeters !== null && dist > radiusMeters) continue
      const cuisineId = v.path_a_venue_identity?.cuisine_signage_primary || 'other_dining'
      if (cuisines.size > 0 && !cuisines.has(cuisineId)) continue

      const checks = this.venueRequirements(v, criteria)
      if (!checks.conflicts.length) venueDistMap.set(v.venue_id, { v, dist, checks })
    }

    // Step 2: Filter canonical dishes by image availability, taste (3-axis), category, search, dietary & religion rules, and nearby availability
    const matched = []
    const pending = []
    let excludedCount = 0

    const dishFilters = { cookingMethods: Array.isArray(body.cookingMethods) ? body.cookingMethods : [], menuCategories, intensity, flavorPreferences, spiciness }
    for (const d of this.dishes) {
      if (onlyWithVerifiedImage && !VERIFIED_DISH_IMAGES[d.dish_id]) continue
      if (!this.matchesDishFilters(d, dishFilters)) continue

      if (search) {
        const hay = `${d.names.zh_canonical} ${d.names.en_canonical} ${(d.names.raw_menu_aliases || []).join(' ')}`.toLowerCase()
        if (!hay.includes(search)) continue
      }

      const ev = this.evaluateDish(d, criteria)
      if (ev.status === 'EXCLUDED') {
        excludedCount++
        continue
      }

      // Check nearby serving venues (respecting religion certification_filter rules per venue!)
      const vids = this.dishToVenueIds.get(d.dish_id) || []
      let nearbyCount = 0
      let nearest = null
      let nearestDist = Infinity
      let finalEv
      for (const vid of vids) {
        const hit = venueDistMap.get(vid)
        if (!hit) continue
        const decision = this.atVenue(d, ev, hit.v, criteria, hit.checks)
        if (decision.status === 'EXCLUDED') continue
        nearbyCount++
        if (hit.dist < nearestDist || (hit.dist === nearestDist && vid < nearest.venue_id)) {
          nearestDist = hit.dist
          nearest = hit.v
          finalEv = decision
        }
      }
      if (!nearest) {
        if (certRules.length > 0) excludedCount++
        continue
      }

      if (finalEv.status === 'NEEDS_CONFIRMATION' && criteria.mode !== 'browse') {
        pending.push({ d, ev: finalEv, nearest, nearestDist, nearbyCount })
      } else {
        matched.push({ d, ev: finalEv, nearest, nearestDist, nearbyCount })
      }
    }

    // Sort within active distance radius: 'distance' (default) or 'venue_count' (most serving venues in radius first)
    const sortBy = body.sortBy === 'venue_count' ? 'venue_count' : 'distance'
    const byNearestDist = (a, b) => a.nearestDist - b.nearestDist || a.d.dish_id.localeCompare(b.d.dish_id)
    const byVenueCount = (a, b) =>
      b.nearbyCount - a.nearbyCount ||
      a.nearestDist - b.nearestDist ||
      a.d.dish_id.localeCompare(b.d.dish_id)
    const comparator = sortBy === 'venue_count' ? byVenueCount : byNearestDist
    matched.sort(comparator)
    pending.sort(comparator)

    let target
    if (criteria.mode === 'browse' || statusTab === 'all') {
      target = [...matched, ...pending].sort(comparator)
    } else if (statusTab === 'pending') {
      target = pending
    } else {
      target = matched
    }

    const page = target.slice(offset, offset + limit).map(({ d, ev, nearest, nearestDist, nearbyCount }) =>
      this.formatDishCard(d, ev, nearest, nearestDist, nearbyCount)
    )

    return {
      criteria: { mode: criteria.mode, excludedTags: criteria.excludedTags, allergens: criteria.allergens.map(a => a.key) },
      location: { lat, lon, radiusKm },
      counts: {
        matched: matched.length,
        pending: pending.length,
        excluded: excludedCount,
      },
      pagination: { offset, limit, total: target.length, hasMore: offset + limit < target.length },
      items: page,
    }
  }

  async getDishDetail(dishId, body = {}) {
    await this.ensureLoaded()
    if (this.localMenu && dishId.startsWith(merchantDishPrefix)) {
      const detail = await this.getVenueDetail(merchantId, body)
      const dish = detail.dishes.find(d => d.dishId === dishId)
      return dish ? { dish, revision:detail.revision, nearbyVenues:[],
        servingCounts:{inRadius:0,cityWide:1,showingFallbackCityWide:false} } : null
    }
    const d = this.dishesById.get(dishId)
    if (!d) return null

    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : CANTON_TOWER.latWgs84
    const lon = Number.isFinite(Number(body.lon)) ? Number(body.lon) : CANTON_TOWER.lonWgs84
    const radiusKm = body.radiusKm === null || body.radiusKm === undefined || body.radiusKm === '' ? null : Number(body.radiusKm)
    const radiusMeters = radiusKm && Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm * 1000 : null
    // A desktop dish card can request every serving venue counted by queryDishes.
    const venueLimit = Math.min(this.venues.length, Math.max(1, Number(body.venueLimit) || 20))

    const criteria = parseCriteria(body.profile, {
      pausedNeeds: body.pausedNeeds,
      extras: body.extras,
      religionTabooIds: body.religionTabooIds,
      overrideVeg: body.overrideVeg,
      overrideVegExtra: body.overrideVegExtra,
      overrideAllergens: body.overrideAllergens,
    }, this.religionTaboosById)
    const dEv = this.evaluateDish(d, criteria)
    const dishEvalCache = new Map([[dishId, dEv]])

    const vids = this.dishToVenueIds.get(dishId) || []
    const servingInRadius = []
    const servingAll = []

    for (const vid of vids) {
      const v = this.venuesById.get(vid)
      if (!v) continue
      const pa = v.path_a_venue_identity || {}
      if (body.cuisines?.length && !body.cuisines.includes(pa.cuisine_signage_primary || 'other_dining')) continue
      const decision = this.atVenue(d, dEv, v, criteria, this.venueRequirements(v, criteria))
      if (decision.status === 'EXCLUDED') continue
      const dist = haversineMeters(lat, lon, v.location.lat_wgs84, v.location.lon_wgs84)
      servingAll.push({ v, dist, decision })
      if (radiusMeters === null || dist <= radiusMeters) {
        servingInRadius.push({ v, dist, decision })
      }
    }

    const byDist = (a, b) => a.dist - b.dist || a.v.venue_id.localeCompare(b.v.venue_id)
    servingInRadius.sort(byDist)
    servingAll.sort(byDist)

    const chosen = servingInRadius.length > 0 ? servingInRadius : servingAll
    const nearbyVenues = chosen.slice(0, venueLimit).map(({ v, dist }) => {
      const vEv = this.evaluateVenue(v, criteria, dishEvalCache)
      return this.formatVenueSummary(v, vEv, dist)
    })

    return {
      dish: this.formatDishDetail(d, chosen[0]?.decision ?? dEv),
      location: { lat, lon, radiusKm },
      servingCounts: {
        inRadius: servingInRadius.length,
        cityWide: servingAll.length,
        showingFallbackCityWide: servingInRadius.length === 0 && servingAll.length > 0,
      },
      nearbyVenues,
    }
  }
}

module.exports = { ALLERGEN_MAP, CatalogStore, CANTON_TOWER, CUISINE_META, haversineMeters, parseCriteria }
