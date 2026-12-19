import { buildProfile, fallbackInfo, normalizeAnswers, strings, standardAllergens } from './document.js'

export type Profile = ReturnType<typeof buildProfile>
export type Answers = Profile['answers']
export type Info = Profile['basicInfo']
export const guideKey = 'canacross.settings.v1'
export const blank = (info = fallbackInfo) => buildProfile(info, normalizeAnswers())

// Read the completed questionnaire, not the reduced recommendation payload.
export function fromGuide(value: unknown): Profile | null {
  if (!value || typeof value !== 'object') return null
  const data = value as { version: number; initialized: boolean; settings: Record<string, unknown> }
  const s = data.settings
  if (data.version !== 1 || data.initialized !== true || !s || typeof s !== 'object' || Array.isArray(s)) return null
  const familiar = strings(s.familiar)
  const avoid = strings(s.avoid)
  for (const item of strings(s.cert)) {
    if (item === '清真认证') avoid.push('餐厅须有清真认证')
    if (item === 'Kosher 认证') avoid.push('餐厅须有犹太洁食认证')
  }
  const allergy = Object.entries(s.allergy ?? {}).filter(([, status]) => status === 1).map(([name]) => name)
  const custom = typeof s.custom === 'string' ? s.custom : s.customAllergy
  // Legacy guides stored the text in the allergen array, with no independent source.
  const legacy = s.customAllergy === undefined && !s.allergyInterpretation && typeof custom === 'string'
  if (legacy) allergy.push(...custom.split('、'))
  return buildProfile(fallbackInfo, normalizeAnswers({
    ...s, avoid,
    customAllergy: legacy ? '' : custom,
    religionTaboos: strings(s.religionTaboos),
    tasteIntensity: typeof s.tasteIntensity === 'string' ? s.tasteIntensity : '',
    tasteFlavors: strings(s.tasteFlavors),
    tasteSpiciness: typeof s.tasteSpiciness === 'string' ? s.tasteSpiciness : '',
    completed: Object.entries(s.done ?? {}).filter(([, v]) => v === 'answered').map(([k]) => k),
    allergy,
    allergyUncertain: s.allergyUncertain === true || Object.values(s.allergy ?? {}).includes(2),
    familiar: familiar.filter(name => name !== '其他熟悉食物'),
    customFamiliar: familiar.includes('其他熟悉食物') ? s.customFamiliar : '',
  }))
}

// Keep legacy v2 documents identical on read. Split free text only when editing.
export function editableAllergies(a: Answers): Answers {
  if (a.customAllergy) return a
  const customAllergy = a.allergy.filter(name => !standardAllergens.includes(name)).join('、')
  return customAllergy
    ? { ...a, allergy: a.allergy.filter(name => standardAllergens.includes(name)), customAllergy }
    : a
}

// Mirror only the editable fields that CanAcross needs to reopen a saved draft.
export function toGuide({ answers: a }: Profile) {
  const { completed, allergy, familiar, ...rest } = editableAllergies(a)
  const custom = rest.customAllergy ?? ''
  return {
    version: 1,
    initialized: true,
    settings: {
      ...rest, customAllergy: a.customAllergy, branches: completed,
      done: Object.fromEntries(completed.map(key => [key, 'answered'])),
      allergy: Object.fromEntries(allergy.map(key => [key, 1])),
      custom, customSelected: !!custom, otherSelected: !!a.other,
      familiar: a.customFamiliar ? [...familiar, '其他熟悉食物'] : familiar,
    },
  }
}

export { standardAllergens } from './document.js'
