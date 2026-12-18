import { describe, expect, it } from 'vitest'
import { CANTON_TOWER_LOCATION } from '../../location/LocationProvider'
import { buildProfile, fallbackInfo, normalizeAnswers } from '../../profile/document.js'
import { blank } from '../../profile/guide'
import {
  appliedFilters, bundledReligionSpec as spec, catalogParams, filterChoices, filtersFromProfile,
  hasPreferences, resetPreferences, toggleReligion, type Selection,
} from './model'

const profile = buildProfile(fallbackInfo, normalizeAnswers({
  avoid: ['餐厅须有清真认证', '不吃猪肉'], porkDetails: ['全部猪来源成分'],
  religionTaboos: ['islam_no_alcohol'], veg: '蛋奶素', vegExtra: ['避开葱蒜等五辛'],
  allergy: ['peanut', '花生', '大豆', 'Kiwi'], allergyUncertain: true,
  tasteIntensity: 'bold', tasteFlavors: ['sweet'], tasteSpiciness: 'spicy',
}))
const initial: Selection = { filters: filtersFromProfile(profile), cuisines: ['cantonese'], radiusKm: 5 }
const controls = (selection: Selection) => filterChoices(selection, profile, spec, ['cantonese'], false)

describe('Discover filter selections', () => {
  it('leaves the unfiltered toolbar empty at the default radius', () => {
    const guest = blank()
    const current: Selection = { filters: filtersFromProfile(guest), cuisines: [], radiusKm: 3 }
    expect(filterChoices(current, guest, spec, [], false).applied).toEqual([])
  })

  it.each(spec.religions)('counts only the editable default rules of $id', religion => {
    const guest = blank()
    const filters = toggleReligion(filtersFromProfile(guest), religion)
    const draft = { filters, cuisines: [], radiusKm: null }
    const choices = filterChoices(draft, guest, spec, [], false)
    const defaults = religion.taboos.filter(rule => rule.defaultChecked).map(rule => rule.id)
    expect(choices.applied.map(tag => tag.id)).toEqual(defaults)
    expect(choices.rules.map(rule => rule.id)).toEqual(religion.taboos.map(rule => rule.id))
    expect(choices.applied[0].next.filters.religionTabooIds).toEqual(defaults.slice(1))
    expect(toggleReligion(filters, religion).religionTabooIds).toEqual([])
    expect(appliedFilters({ ...filters, religionTabooIds: [] }).selectedReligionId).toBeNull()
  })

  it('prioritizes allergies, keeps custom needs, and deduplicates aliases and saved certifications', () => {
    const choices = controls(initial)
    expect(choices.applied.slice(0, 4).map(tag => tag.id)).toEqual(['花生', '大豆', 'Kiwi', 'allergyUncertain:'])
    expect(choices.applied.filter(tag => tag.id === 'diet:餐厅须有清真认证')).toHaveLength(1)
    const next = choices.applied[0].next
    expect(next.filters.allergens).toEqual(['大豆', 'Kiwi'])
    expect(controls(next).allergies.find(option => option.id === '花生')?.selected).toBe(false)
    expect(initial.filters.allergens).toEqual(['花生', '大豆', 'Kiwi'])
  })

  it('removes one vegetarian tag without dropping separate ingredient or venue restrictions', () => {
    const next = controls(initial).applied.find(opt => opt.id === '蛋奶素')!.next
    expect(next.filters).toEqual({ ...initial.filters, veg: '' })
  })

  it('keeps draft exclusions and profile data intact when clearing taste, category and cuisine', () => {
    const snapshot = structuredClone(profile)
    const extra = controls(initial).extras.find(option => option.id === 'offal')!.next
    const draft = controls(extra).category[0].next
    expect(hasPreferences(draft)).toBe(true)
    const reset = resetPreferences(draft)
    expect(hasPreferences(reset)).toBe(false)
    expect(reset.radiusKm).toBe(5)
    expect(reset.filters.extras).toEqual(['offal'])
    expect(controls(reset).applied.filter(t => t.section === 'allergies' || t.section === 'diet')).toHaveLength(10)
    expect(filtersFromProfile(profile)).toEqual(initial.filters)
    expect(profile).toEqual(snapshot)
  })

  it('clears temporary choices and restores every saved preference in the catalog request', () => {
    const snapshot = structuredClone(profile)
    const withExtras = controls(initial).extras[0].next
    const paused = controls(withExtras).saved.find(opt => opt.id === 'diet:不吃猪肉')!.next
    const removed = controls(paused).allergies.find(opt => opt.id === '花生')!.next
    const added = controls(removed).allergies.find(opt => opt.id === '鸡蛋')!.next
    const draft = controls(added).category[0].next
    const { cleared, canClear } = controls(resetPreferences(draft))
    expect(canClear).toBe(true)
    expect(controls(draft).cleared).toEqual(cleared)
    expect(cleared).toEqual({ ...initial, cuisines: [] })
    expect(controls(cleared).canClear).toBe(false)
    expect(catalogParams(profile, CANTON_TOWER_LOCATION, cleared)).toMatchObject({
      overrideAllergens: ['花生', '大豆', 'Kiwi'], pausedNeeds: [], extras: [],
      overrideVeg: '蛋奶素', overrideVegExtra: ['避开葱蒜等五辛'], religionTabooIds: ['islam_no_alcohol'],
      intensity: 'bold', flavorPreferences: ['sweet'], spiciness: 'spicy', radiusKm: 5,
    })
    expect(profile).toEqual(snapshot)
  })

  it('still clears all temporary filters for visitors without saved preferences', () => {
    const guest = blank()
    const original = { filters: filtersFromProfile(guest), cuisines: [], radiusKm: null }
    const draft = filterChoices(original, guest, spec, [], false).allergies[0].next
    const choices = filterChoices(draft, guest, spec, [], false)
    expect(choices.canClear).toBe(true)
    expect(choices.cleared).toEqual(original)
  })

  it('sends the same dietary overrides, location and classifier values used by the list and preview', () => {
    const paused = controls(initial).saved.find(opt => opt.id === 'diet:不吃猪肉')!.next
    const menu = controls(paused).category[0].next
    expect(catalogParams(profile, CANTON_TOWER_LOCATION, menu)).toMatchObject({
      pausedNeeds: ['diet:不吃猪肉'], religionTabooIds: ['islam_no_alcohol'],
      overrideAllergens: ['花生', '大豆', 'Kiwi'], overrideVeg: '蛋奶素', overrideVegExtra: ['避开葱蒜等五辛'],
      radiusKm: 5, cuisines: ['cantonese'], menuCategories: ['Meals'], lat: CANTON_TOWER_LOCATION.latWgs84,
      intensity: 'bold', flavorPreferences: ['sweet'], spiciness: 'spicy',
    })
    expect(controls(menu).saved.find(opt => opt.id === 'diet:不吃猪肉')?.next.filters.pausedNeeds).toEqual([])
  })
})
