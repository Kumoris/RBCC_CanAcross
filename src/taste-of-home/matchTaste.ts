import { checkEligibility } from '../eligibility/check'
import { normalizeRestaurant } from '../matching/catalog'
import { ingredientPaths, ingredientTags } from '../matching/ingredientRules'
import { decide, reason } from '../matching/reasons'
import { checkVenue } from '../matching/venueRules'
import type {
  Catalog, CertificationId, Dish, Ingredient, MatchingProfile, MatchReason, RestaurantResult,
} from '../matching/types'
import { taboos, tasteProfile } from './guangzhou'
import { recipePreview } from './recipePreview'
import { diningLabel, listingFor, type DiningScope, type TasteMatches } from './dining'

const legacy = new Map<string, CertificationId>([
  ['餐厅须有清真认证', 'halal'], ['清真认证', 'halal'], ['halal', 'halal'],
  ['餐厅须有犹太洁食认证', 'kosher'], ['kosher 认证', 'kosher'], ['kosher', 'kosher'],
])

// Project only a copy for this worker. Old profiles and explicitly confirmed
// structured inputs can also request a venue type. Keep other constraints intact.
function project(profile: MatchingProfile) {
  const r = profile.restaurantMatching
  const required = new Set<CertificationId>()
  const preferred = new Set<CertificationId>()
  const pairs: string[][] = []
  const meat: { kind: CertificationId | 'non_ritual'; tags: string[] }[] = []
  let separateWok = false
  const religionTaboos = r.religionTaboos?.filter(id => {
    const rule = taboos.get(id)
    if (!rule) return true
    if (id.startsWith('judaism_')) preferred.add('kosher')
    if (id.startsWith('islam_')) preferred.add('halal')
    if (rule.ruleType === 'ingredient_pair_forbid' && rule.forbidPairs) {
      pairs.push(...rule.forbidPairs)
    } else if ((id === 'judaism_kosher_certified' || id === 'islam_zabiha_certified') && rule.certificationRule) {
      meat.push({ kind: id === 'judaism_kosher_certified' ? 'kosher' : 'halal',
        tags: rule.certificationRule.appliesWhenDishHasAnyTag })
    } else if (id === 'sikh_no_kutha_meat' && rule.certificationRule) {
      meat.push({ kind: 'non_ritual', tags: rule.certificationRule.appliesWhenDishHasAnyTag })
    } else if (id === 'islam_no_pork_shared_wok') {
      separateWok = true
    } else return true
    return false
  })
  function keep(value: string) {
    const kind = legacy.get(value.trim().toLowerCase())
    if (!kind) return true
    required.add(kind)
    return false
  }
  const projected = {
    ...r, religionTaboos, certifications: r.certifications.filter(keep), restrictions: r.restrictions.filter(keep),
    interpreted: r.interpreted?.filter(row => {
      if (row.type !== 'certification' || row.requiresClarification ||
        (row.canonicalId !== 'halal' && row.canonicalId !== 'kosher')) return true
      required.add(row.canonicalId)
      return false
    }),
  }
  const dining: DiningScope = { preferred: [...new Set([...preferred, ...required])], required: [...required] }
  // Answers composed entirely of local rules are still an answered diet.
  const answers = (dining.preferred.length || meat.length) && !profile.answers.completed.includes('diet')
    ? { ...profile.answers, completed: [...profile.answers.completed, 'diet'] } : profile.answers
  return { dining, pairs, meat, separateWok, profile: tasteProfile({ ...profile, restaurantMatching: projected, answers }) }
}

type Plan = ReturnType<typeof project>

function venueChecks(row: RestaurantResult, plan: Plan) {
  const listing = listingFor(row.restaurant)
  const checks: MatchReason[] = []
  for (const kind of plan.dining.preferred) {
    const zh = diningLabel(kind, true), en = diningLabel(kind, false)
    if (listing?.kind === kind) {
      checks.push(reason('LISTED_' + kind.toUpperCase(), 'venue', 'MATCHED',
        '公开资料将该门店列为' + zh + '餐厅。', 'Listed as a ' + en + ' restaurant.',
        { evidenceSource: listing.sources[0].url }))
    } else if (plan.dining.required.includes(kind)) {
      checks.push(reason('RELIGION_' + kind.toUpperCase() + '_VENUE', 'venue', 'NEEDS_CONFIRMATION',
        '请确认这家门店是否提供' + zh + '餐饮。', 'Does this branch serve ' + en + ' food?'))
    }
  }
  if (plan.separateWok) {
    const state = row.restaurant.kitchenPractices?.checks?.pork_free_kitchen
    if (state !== 'verified') checks.push(reason('RELIGION_SEPARATE_WOK', 'kitchen',
      state === 'not_met' ? 'EXCLUDED' : 'NEEDS_CONFIRMATION',
      state === 'not_met' ? '厨房未满足猪肉隔离要求。' : '请确认是否与猪肉共锅或共油。',
      state === 'not_met' ? 'The kitchen does not meet the pork separation requirement.' : 'Are woks or oil shared with pork?'))
  }
  return checks
}

// Match ingredient pairs within one recipe, including nested sauces and oils.
// A possible pair stays pending. One meat dish and a separate dessert never mix.
function dishChecks(dish: Dish, plan: Plan, dictionary: Map<string, Ingredient>, kind?: CertificationId) {
  const checks: MatchReason[] = []
  if (!plan.pairs.length && !plan.meat.length) return checks
  const known = new Set<string>()
  const all = new Set<string>()
  for (const { item, id, possible } of ingredientPaths(dish, dictionary)) {
    for (const tag of item ? ingredientTags(item) : [id]) {
      all.add(tag)
      if (!possible) known.add(tag)
    }
  }
  const containsPair = (tags: Set<string>) => plan.pairs.some(pair => pair.every(tag => tags.has(tag)))
  if (containsPair(all)) {
    const conflict = containsPair(known)
    checks.push(reason('RELIGION_MEAT_DAIRY_DISH', 'ingredient', conflict ? 'EXCLUDED' : 'NEEDS_CONFIRMATION',
      conflict ? '这道菜的肉类、动物油脂或肉汤与乳制品同用。' : '请确认这道菜是否将肉类、动物油脂或肉汤与乳制品同用。',
      conflict ? 'This dish combines meat, animal fat or stock with dairy.' : 'Does this dish combine meat, animal fat or stock with dairy?',
      { evidenceSource: dish.ingredientEvidence, possible: !conflict }))
  }
  for (const rule of plan.meat) {
    if (kind === rule.kind || !rule.tags.some(tag => all.has(tag))) continue
    if (rule.kind === 'non_ritual') {
      // A restaurant listing cannot establish how a particular cut was slaughtered.
      checks.push(reason('RELIGION_NON_RITUAL_MEAT', 'ingredient', 'NEEDS_CONFIRMATION',
        '请确认肉类及其制品是否来自非仪式屠宰。', 'Is the meat, fat or stock from non-ritual slaughter?'))
      continue
    }
    checks.push(reason('RELIGION_' + rule.kind.toUpperCase() + '_MEAT', 'ingredient', 'NEEDS_CONFIRMATION',
      '请确认肉类及其制品是否符合' + diningLabel(rule.kind, true) + '要求。',
      'Does the meat, fat or stock meet ' + diningLabel(rule.kind, false) + ' requirements?'))
  }
  return checks
}

export function matchTaste(profile: MatchingProfile, data: Catalog, day: string): TasteMatches {
  const plan = project(profile)
  const base = checkEligibility(plan.profile, { data, asOf: day })
  if (!plan.dining.preferred.length && !plan.meat.length) return recipePreview(base)
  const criteria = { ...base.criteria, mode: 'restricted' as const }
  const dictionary = new Map(data.ingredients.map(item => [item.id, item]))
  const matchedRestaurants: RestaurantResult[] = []
  const pendingRestaurants: RestaurantResult[] = []
  const excludedRestaurants = [...base.excludedRestaurants]
  for (const row of [...base.matchedRestaurants, ...base.pendingRestaurants]) {
    const kind = listingFor(row.restaurant)?.kind
    const extra = venueChecks(row, plan)
    const dishes = row.dishes.map(item => {
      const local = dishChecks(item.dish, plan, dictionary, kind)
      if (!local.length && !extra.length) return item
      return { ...item, ...decide([...item.conflicts, ...item.pendingChecks, ...item.matchedRules, ...extra, ...local]) }
    })
    // Rebuild the menu aggregate only for affected branches. Do not carry a
    // pending ingredient from a now-excluded dish into an unrelated recipe.
    let next = row
    if (extra.length || dishes.some((item, i) => item !== row.dishes[i])) {
      const venue = checkVenue(normalizeRestaurant(row.restaurant), criteria, day)
      const checks = [...venue.conflicts, ...venue.pendingChecks, ...venue.matchedRules, ...extra]
      const matchedDishIds: string[] = [], pendingDishIds: string[] = [], excludedDishIds: string[] = []
      const missing = new Map<string, MatchReason>()
      for (const dish of dishes) {
        if (dish.status === 'MATCHED') matchedDishIds.push(dish.dishId)
        else if (dish.status === 'EXCLUDED') excludedDishIds.push(dish.dishId)
        else {
          pendingDishIds.push(dish.dishId)
          for (const check of dish.pendingChecks) missing.set(check.messageEn, check)
        }
      }
      if (!dishes.length) checks.push(...row.pendingChecks.filter(r => r.ruleId === 'MENU_MISSING'))
      else if (matchedDishIds.length) checks.push(reason('MENU_MATCH', 'menu', 'MATCHED',
        matchedDishIds.length + ' 道菜符合条件。', matchedDishIds.length + ' matching dishes.'))
      else if (!pendingDishIds.length) checks.push(reason('MENU_CONFLICT', 'menu', 'EXCLUDED',
        '已收录的菜品均有冲突。', 'Every recorded dish conflicts with a requirement.'))
      else if (!checks.some(c => c.status === 'NEEDS_CONFIRMATION')) checks.push(...missing.values())
      next = { ...row, ...decide(checks), dishes, matchedDishIds, pendingDishIds, excludedDishIds,
        matchedDishCount: matchedDishIds.length, pendingDishCount: pendingDishIds.length, excludedDishCount: excludedDishIds.length }
    }
    if (next.status === 'MATCHED') matchedRestaurants.push(next)
    else if (next.status === 'EXCLUDED') excludedRestaurants.push(next)
    else pendingRestaurants.push(next)
  }
  const summary = { total: base.summary.total, matched: matchedRestaurants.length,
    pending: pendingRestaurants.length, excluded: excludedRestaurants.length }
  const result = recipePreview({ criteria, summary, matchedRestaurants, pendingRestaurants, excludedRestaurants })
  return plan.dining.preferred.length ? { ...result, dining: plan.dining } : result
}
