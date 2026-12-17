import { normalizeRestaurant, cuisineName } from './catalog'
import { decide, reason } from './reasons'
import type { Certification, Decision, MatchingCriteria, MatchReason, Restaurant } from './types'

function isDay(value?: string): value is string {
  return !!value && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
}

// The caller supplies the inspection day. Reading the clock inside this
// function would make the same input non-reproducible.
export function certificationApplies(cert: Certification, id: string, asOf?: string) {
  if (cert.restaurantId !== undefined && cert.restaurantId !== id) return false
  const { validFrom, validUntil } = cert
  if (validFrom === undefined && validUntil === undefined) return true
  return isDay(asOf) &&
    (validFrom === undefined || isDay(validFrom) && validFrom <= asOf) &&
    (validUntil === undefined || isDay(validUntil) && validUntil >= asOf)
}

export function matchRestaurant(restaurant: Restaurant, criteria: MatchingCriteria, asOf?: string): Decision {
  return checkVenue(normalizeRestaurant(restaurant), criteria, asOf)
}

export function checkVenue(venue: ReturnType<typeof normalizeRestaurant>, c: MatchingCriteria, asOf?: string): Decision {
  const reasons: MatchReason[] = []
  const evidence = { evidenceSource: venue.evidence }

  if (c.mode === 'browse') reasons.push(reason('PROFILE_SKIPPED', 'profile', 'NEEDS_CONFIRMATION',
    '尚未填写饮食要求，仅供浏览。', 'Browsing only. No dietary requirements have been entered.'))
  if (c.uncertainAllergens) reasons.push(reason('ALLERGEN_UNKNOWN', 'profile', 'NEEDS_CONFIRMATION',
    '请先确认过敏原，再核对菜品。', 'Confirm your allergens before checking these dishes.'))
  for (const text of c.unresolvedRestrictions) reasons.push(reason('UNRESOLVED', 'profile', 'NEEDS_CONFIRMATION',
    '请确认这项要求「' + text + '」。', 'Please clarify this requirement “' + text + '”.'))

  for (const id of c.requiredCertifications) {
    const cert = venue.certifications[id]
    const state = certificationApplies(cert, venue.id, asOf) ? cert.status : 'unknown'
    const cn = id === 'halal' ? '清真' : '犹太洁食'
    const en = id === 'halal' ? 'halal' : 'kosher'
    const rule = id.toUpperCase() + '_CERTIFICATION'
    const source = { evidenceSource: cert.source ?? venue.evidence }
    if (state === 'verified') reasons.push(reason(rule, 'certification', 'MATCHED',
      '该门店的' + cn + '认证已核实。', 'This branch has verified ' + en + ' certification.', source))
    else if (state === 'not_certified') reasons.push(reason(rule, 'certification', 'EXCLUDED',
      '已确认该门店没有' + cn + '认证。', 'This branch has no ' + en + ' certification.', source))
    else reasons.push(reason(rule, 'certification', 'NEEDS_CONFIRMATION',
      '需核实该门店的' + cn + '认证及有效期。', 'Confirm current ' + en + ' certification for this branch.', source))
  }

  if (c.requiredVenueType) {
    const vegan = c.requiredVenueType === 'vegan'
    const type = venue.venueDietType
    const id = vegan ? 'VEGAN_VENUE' : 'VEGETARIAN_VENUE'
    const name = vegan ? '纯素' : '素食'
    const en = vegan ? 'vegan' : 'vegetarian'
    if (type === 'vegan' || !vegan && type === 'vegetarian') reasons.push(reason(id, 'venue', 'MATCHED',
      '该店符合整店' + name + '要求。', 'This venue meets your ' + en + '-only requirement.', evidence))
    else if (type === 'regular' || type === 'vegetarian') reasons.push(reason(id, 'venue', 'EXCLUDED',
      '该店未达到整店' + name + '要求。', 'This venue does not meet your ' + en + '-only requirement.', evidence))
    else reasons.push(reason(id, 'venue', 'NEEDS_CONFIRMATION',
      '需核实是否整店供应' + name + '。', 'Confirm whether the entire venue is ' + en + '.', evidence))
  }

  if (c.requiredCuisines.length) {
    const hit = c.requiredCuisines.find(id => venue.cuisineTags.includes(id))
    if (hit) reasons.push(reason(hit.toUpperCase() + '_CUISINE', 'cuisine', 'MATCHED',
      '该店提供' + cuisineName(hit, true) + '。', 'Offers a selected cuisine (' + cuisineName(hit, false) + ').', evidence))
    else if (venue.cuisineTags.length) reasons.push(reason('CUISINE', 'cuisine', 'EXCLUDED',
      '该店未提供所选菜系。', 'This venue does not serve any selected cuisine.', evidence))
    else reasons.push(reason('CUISINE', 'cuisine', 'NEEDS_CONFIRMATION',
      '该店菜系尚未核实。', 'The cuisine list is missing.', evidence))
  }

  for (const check of c.requiredChecks) {
    const value = venue.kitchenPractices?.checks?.[check]
    const cn = check === 'meat_dairy_separation' ? '肉奶分离' : check
    const en = check.replaceAll('_', ' ')
    const id = check.toUpperCase()
    if (value === 'verified') reasons.push(reason(id, 'kitchen', 'MATCHED',
      cn + '已核实。', 'Verified kitchen practice · ' + en, evidence))
    else if (value === 'not_met') reasons.push(reason(id, 'kitchen', 'EXCLUDED',
      '未满足厨房要求（' + cn + '）。', 'Kitchen requirement unmet · ' + en, evidence))
    else reasons.push(reason(id, 'kitchen', 'NEEDS_CONFIRMATION',
      '需核实厨房要求（' + cn + '）。', 'Confirm kitchen practice · ' + en, evidence))
  }
  return decide(reasons)
}
