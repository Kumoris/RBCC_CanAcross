import type { MatchingProfile } from '../matching/types'
import { label } from '../profile/options'

export type SavedNeed = { id: string; label: string; checked: boolean }

// Use the original requirements for the controls, including paused ones.
// Keep details with their parent so disabling a rule cannot leave it active
// through a second field (e.g. certifications or pork derivatives).
export function sessionNeeds(profile: MatchingProfile, paused: string[], zh: boolean) {
  const saved = profile.restaurantMatching
  const needs: SavedNeed[] = []
  function enabled(field: string, value: string, text: string) {
    const id = field + ':' + value
    const checked = !paused.includes(id)
    needs.push({ id, label: text, checked })
    return checked
  }
  const describe = (values: string[]) => values.map(value => label(value, zh)).join(' · ')
  const rules = new Set([...saved.restrictions, ...saved.certifications])
  const active = new Set([...rules].filter(value => {
    const details = value === '不吃猪肉' ? saved.porkDetails : value === '不吃海鲜或部分水产' ? saved.seaDetails : []
    return enabled('diet', value, describe([value, ...details]))
  }))
  const veg = saved.vegetarian
  const keepVeg = !veg || veg === '非素食' || enabled('veg', veg, describe([veg, ...saved.vegAvoid, ...saved.vegExtra]))
  const customRestrictions = saved.customRestrictions.filter(value => enabled('custom', value, value))
  const allergens = saved.allergens.filter(({ name }) =>
    enabled('allergy', name, (zh ? '过敏原 · ' : 'Allergy · ') + label(name, zh)))
  const allergensUnknown = saved.allergensUnknown &&
    enabled('allergyUncertain', '', zh ? '过敏原待确认' : 'Allergens uncertain')

  if (!paused.length) return { needs, effective: profile }
  const restaurantMatching = {
    ...saved,
    restrictions: saved.restrictions.filter(value => active.has(value)),
    certifications: saved.certifications.filter(value => active.has(value)),
    porkDetails: active.has('不吃猪肉') ? saved.porkDetails : [],
    seaDetails: active.has('不吃海鲜或部分水产') ? saved.seaDetails : [],
    vegetarian: keepVeg ? veg : '',
    vegAvoid: keepVeg ? saved.vegAvoid : [],
    vegExtra: keepVeg ? saved.vegExtra : [],
    customRestrictions, allergens, allergensUnknown,
  }
  return { needs, effective: { ...profile, restaurantMatching } }
}
