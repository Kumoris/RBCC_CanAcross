import { buildProfile, fallbackInfo, normalizeAnswers, strings } from './document.js'

export type Profile = ReturnType<typeof buildProfile>
export type Answers = Profile['answers']
export type Info = Profile['basicInfo']
export const guideKey = 'canacross.settings.v1'
export const blank = () => buildProfile(fallbackInfo, normalizeAnswers())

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
  return buildProfile(fallbackInfo, normalizeAnswers({
    ...s, avoid,
    religionTaboos: strings(s.religionTaboos),
    tasteIntensity: typeof s.tasteIntensity === 'string' ? s.tasteIntensity : '',
    tasteFlavors: strings(s.tasteFlavors),
    tasteSpiciness: typeof s.tasteSpiciness === 'string' ? s.tasteSpiciness : '',
    completed: Object.entries(s.done ?? {}).filter(([, v]) => v === 'answered').map(([k]) => k),
    allergy: Object.entries(s.allergy ?? {}).filter(([, status]) => status === 1).map(([name]) => name),
    allergyUncertain: s.allergyUncertain === true || Object.values(s.allergy ?? {}).includes(2),
    familiar: familiar.filter(name => name !== '其他熟悉食物'),
    customFamiliar: familiar.includes('其他熟悉食物') ? s.customFamiliar : '',
  }))
}

// Mirror only the editable fields that CanAcross needs to reopen a saved draft.
export function toGuide({ answers: a }: Profile) {
  const { completed, allergy, familiar, ...rest } = a
  const custom = allergy.filter(item => !standardAllergens.includes(item)).join('、')
  return {
    version: 1,
    initialized: true,
    settings: {
      ...rest, branches: completed,
      done: Object.fromEntries(completed.map(key => [key, 'answered'])),
      allergy: Object.fromEntries(allergy.map(key => [key, 1])),
      custom, customSelected: !!custom, otherSelected: !!a.other,
      familiar: a.customFamiliar ? [...familiar, '其他熟悉食物'] : familiar,
    },
  }
}

export const standardAllergens = ['花生','树坚果','牛奶','鸡蛋','鱼','虾蟹等甲壳类','贝类等软体动物','大豆','小麦 / 麸质','芝麻']
