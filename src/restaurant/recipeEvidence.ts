import type { Ingredient, IngredientRef, MatchReason } from '../matching'
import { ingredientTags } from '../matching/ingredientRules'

// The Guangzhou export lists families alongside their members. Keep the full
// evidence for the engine, but avoid presenting "shrimp, crustacean, seafood"
// as three separate ingredients. Never merge confirmed and possible foods.
export function recipeLabels(refs: IngredientRef[], dictionary?: ReadonlyMap<string, Ingredient>) {
  if (!dictionary) return refs
  const covered = new Set<string>()
  for (const ref of refs) {
    const row = typeof ref === 'string' && dictionary.get(ref)
    if (!row) continue
    const tags = ingredientTags(row)
    for (const tag of tags) if (tag !== row.id) covered.add(tag)
    if (row.id !== 'animal_derived' && tags.has('animal_product')) covered.add('animal_derived')
    if (tags.has('meat') || tags.has('poultry')) covered.add('land_animal')
    if (row.id !== 'five_pungent' && tags.has('allium')) covered.add('five_pungent')
  }
  return refs.filter(id => typeof id !== 'string' || !covered.has(id))
}

// A single ingredient can trigger both a parent rule and a more specific
// rule. Retain allergy wording first and otherwise prefer the exact rule.
export function displayConflicts(conflicts: MatchReason[]) {
  const distinct = new Map<string | MatchReason, MatchReason>()
  for (const reason of conflicts) {
    const id = reason.ingredientId
    if (!id || reason.evidenceSource !== 'gz_standard_recipe') {
      distinct.set(reason, reason)
      continue
    }
    const key = id + '/' + reason.possible
    const previous = distinct.get(key)
    if (!previous || (previous.ruleType !== 'allergen' && reason.ruleType === 'allergen') ||
      (previous.ruleType === reason.ruleType && reason.ruleId.endsWith('_' + id.toUpperCase()))) {
      distinct.set(key, reason)
    }
  }
  return [...distinct.values()]
}
