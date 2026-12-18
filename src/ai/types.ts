export type InputType = 'dietary_requirements' | 'allergens'
export type RequirementType = 'allergy' | 'restriction' | 'preference' | 'certification' | 'vegetarian' | 'conditional' | 'unresolved'

export type Requirement = {
  type: RequirementType
  canonicalId: string | null
  originalText: string
  textZh: string
  textEn: string
  requiresClarification: boolean
  /** Set by the local editor only. Never accepted in model output. */
  edited?: boolean
}

export type Draft = {
  schemaVersion: '1.0'
  detectedLanguage: 'zh' | 'en' | 'mixed' | 'other'
  requirements: Requirement[]
  translation: { zh: string; en: string }
  clarifications: string[]
  unresolvedRequirements: string[]
}

export type Confirmed = Draft & {
  confirmed: true
  confirmedAt: string
  originalText: string
  inputType: InputType
}
