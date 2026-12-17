// @ts-check
// Shared by the browser and the Node file store. Only these fields can leave the guide.
export const sections = /** @type {const} */ (['diet', 'allergy', 'veg', 'taste'])
export const avatars = ['/images/user.svg', '/images/amir.webp', '/images/maya.webp', '/images/linh.webp', '/images/alex.webp']
export const fallbackInfo = { name: '', country: '', avatar: avatars[0], language: 'en' }

/** @param {unknown} value */
export function strings(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((v) => typeof v === 'string').map((v) => String(v).trim()).filter(Boolean))]
}

/** @param {unknown} value */
const text = (value) => typeof value === 'string' ? value.trim() : ''

const VALID_INTENSITIES = new Set(['light', 'balanced', 'bold'])
const VALID_FLAVORS = new Set(['umami', 'savory', 'tangy', 'sweet'])
const VALID_SPICINESS = new Set(['not_spicy', 'spicy'])

/**
 * Keep the team's Chinese option values even in the English UI. Never infer
 * restrictions from religion or country. Clear only answers on inactive paths.
 * @param {Record<string, unknown>} [input]
 */
export function normalizeAnswers(input = {}) {
  const avoid = strings(input.avoid)
  const taste = strings(input.taste)
  const veg = text(input.veg)
  const familiar = taste.includes('熟悉的菜')
  const religionTaboos = strings(input.religionTaboos)
  const rawIntensity = text(input.tasteIntensity)
  const tasteIntensity = VALID_INTENSITIES.has(rawIntensity) ? rawIntensity : ''
  const tasteFlavors = strings(input.tasteFlavors).filter(v => VALID_FLAVORS.has(v))
  const rawSpiciness = text(input.tasteSpiciness)
  const tasteSpiciness = VALID_SPICINESS.has(rawSpiciness) ? rawSpiciness : ''

  /** @type {{
   * completed: string[], avoid: string[], porkDetails: string[], seaDetails: string[],
   * other: string, allergy: string[], allergyUncertain: boolean, veg: string,
   * vegAvoid: string[], vegExtra: string[], taste: string[], familiar: string[],
   * customFamiliar: string, flavor: string[],
   * religionTaboos?: string[], tasteIntensity?: string, tasteFlavors?: string[], tasteSpiciness?: string
   * }} */
  const out = {
    completed: strings(input.completed).filter(key => sections.some(section => section === key)),
    avoid,
    porkDetails: avoid.includes('不吃猪肉') ? strings(input.porkDetails) : [],
    seaDetails: avoid.includes('不吃海鲜或部分水产') ? strings(input.seaDetails) : [],
    other: text(input.other),
    allergy: strings(input.allergy),
    allergyUncertain: input.allergyUncertain === true,
    veg,
    vegAvoid: veg === '自定义' ? strings(input.vegAvoid) : [],
    vegExtra: veg && veg !== '非素食' ? strings(input.vegExtra) : [],
    taste,
    familiar: familiar ? strings(input.familiar) : [],
    customFamiliar: familiar ? text(input.customFamiliar) : '',
    flavor: taste.includes('直接选口感/味道') ? strings(input.flavor) : [],
  }
  if (religionTaboos.length) out.religionTaboos = religionTaboos
  if (tasteIntensity) out.tasteIntensity = tasteIntensity
  if (tasteFlavors.length) out.tasteFlavors = tasteFlavors
  if (tasteSpiciness) out.tasteSpiciness = tasteSpiciness
  return out
}

/**
 * @param {typeof fallbackInfo} info
 * @param {ReturnType<typeof normalizeAnswers>} raw
 * @param {string} [updatedAt]
 */
export function buildProfile(info, raw, updatedAt = new Date().toISOString()) {
  const a = normalizeAnswers(raw)
  const { name, country, avatar, language } = info
  if (typeof name !== 'string' || name.length > 48 || typeof country !== 'string' ||
      !/^([A-Z]{2})?$/.test(country) || !['en', 'zh-CN'].includes(language) ||
      typeof avatar !== 'string' || (avatar !== '/bowl.svg' && !avatars.includes(avatar) &&
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar))) {
    throw new TypeError('Invalid basic info')
  }
  return {
    schemaVersion: '2.0.0',
    updatedAt,
    basicInfo: { name: name.trim(), country, avatar, language },
    restaurantMatching: {
      certifications: a.avoid.filter(x => x === '餐厅须有清真认证' || x === '餐厅须有犹太洁食认证'),
      restrictions: a.avoid,
      ...(a.religionTaboos?.length ? { religionTaboos: a.religionTaboos } : {}),
      porkDetails: a.porkDetails,
      seaDetails: a.seaDetails,
      allergens: a.allergy.map(name => ({ name, status: 'confirmed' })),
      allergensUnknown: a.allergyUncertain,
      vegetarian: a.veg,
      vegAvoid: a.vegAvoid,
      vegExtra: a.vegExtra,
      customRestrictions: a.other ? [a.other] : [],
    },
    crossCulturalRecommendation: {
      modes: a.taste,
      familiar: strings([...a.familiar, a.customFamiliar]),
      flavors: a.flavor,
      ...(a.tasteIntensity ? { tasteIntensity: a.tasteIntensity } : {}),
      ...(a.tasteFlavors?.length ? { tasteFlavors: a.tasteFlavors } : {}),
      ...(a.tasteSpiciness ? { tasteSpiciness: a.tasteSpiciness } : {}),
      explore: a.taste.includes('尝鲜'),
    },
    answers: a,
  }
}

/** Rebuild the derived fields instead of trusting a client-supplied match.
 * @param {unknown} value
 */
export function parseProfile(value) {
  if (!value || typeof value !== 'object') throw new TypeError('Invalid document')
  const p = /** @type {ReturnType<typeof buildProfile>} */ (value)
  const a = p.answers
  if (p.schemaVersion !== '2.0.0' || !p.basicInfo || !a || !p.restaurantMatching ||
      !p.crossCulturalRecommendation || typeof p.updatedAt !== 'string' || !Number.isFinite(Date.parse(p.updatedAt))) {
    throw new TypeError('Expected a v2 profile')
  }
  for (const [key, sample] of Object.entries(normalizeAnswers())) {
    const field = a[/** @type {keyof typeof a} */ (key)]
    if (Array.isArray(sample)
      ? !Array.isArray(field) || !field.every(x => typeof x === 'string')
      : typeof sample !== typeof field) throw new TypeError('Invalid answer: ' + key)
  }
  if (a.religionTaboos !== undefined && (!Array.isArray(a.religionTaboos) || !a.religionTaboos.every(x => typeof x === 'string'))) {
    throw new TypeError('Invalid answer: religionTaboos')
  }
  if (a.tasteIntensity !== undefined && typeof a.tasteIntensity !== 'string') {
    throw new TypeError('Invalid answer: tasteIntensity')
  }
  if (a.tasteFlavors !== undefined && (!Array.isArray(a.tasteFlavors) || !a.tasteFlavors.every(x => typeof x === 'string'))) {
    throw new TypeError('Invalid answer: tasteFlavors')
  }
  if (a.tasteSpiciness !== undefined && typeof a.tasteSpiciness !== 'string') {
    throw new TypeError('Invalid answer: tasteSpiciness')
  }
  return buildProfile(p.basicInfo, a, p.updatedAt)
}
