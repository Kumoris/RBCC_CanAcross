import type { Input, Store, T } from './model'

export const sections = [
  ['nameZh', 'nameEn'],
  ['address', 'phone'],
  ['cuisine', 'spend'],
  ['hours'],
  ['kitchen', 'certification', 'evidence'],
] as const
export type StoreField = (typeof sections)[number][number]
export const reviewStep = sections.length

export function sampleStore(input: Input, t: T): Store {
  return {
    nameZh: '榕记点心', nameEn: 'Rong Ji Dim Sum',
    cuisine: t('广式早茶、点心、肠粉', 'Cantonese morning tea, dim sum and rice rolls'),
    address: t('广州市荔湾区', 'Liwan District, Guangzhou'),
    hours: '07:00–21:00', spend: '40',
    phone: '', kitchen: '', certification: '', evidence: '',
    step: 0, confirmed: false, input: { ...input, demo: true },
  }
}

// Switching the display language must never translate merchant-entered text.
export function suggested(store: Store, key: StoreField) {
  if (!store.input.demo || store.confirmed || !store[key]) return false
  return store[key] === sampleStore({}, zh => zh)[key] ||
    store[key] === sampleStore({}, (_, en) => en)[key]
}

export function canLoadExample(store: Store) {
  return !store.confirmed &&
    !store.input.photo && !store.input.audio && !store.input.text?.trim() &&
    sections.flat().every(key => !store[key].trim() ||
      (['nameZh', 'nameEn', 'spend'].includes(key) &&
       store[key] === sampleStore({}, zh => zh)[key]))
}

export function hasName(store: Store) {
  return Boolean(store.nameZh.trim() || store.nameEn.trim())
}

export function validSpend(spend: string) {
  return !spend.trim() || /^\d+(\.\d{1,2})?$/.test(spend.trim())
}

// Partial records can be kept. Neither a claim nor supporting text verifies certification.
export function confirmStore(store: Store): Store {
  const next = { ...store, confirmed: true, step: 0 }
  for (const key of sections.flat()) next[key] = next[key].trim()
  return next
}
