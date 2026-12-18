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
export const storefrontPhoto = '/images/rong-ji-storefront.jpg'

export function isStorefrontSample(input:Input) {
  return input.photo === storefrontPhoto && !input.text && !input.audio
}

export function sampleStore(input: Input, t: T): Store {
  // Only the voice and text introductions mention the district and average spend.
  const storefront = isStorefrontSample(input)
  return {
    nameZh: '榕记点心', nameEn: 'Rong Ji Dim Sum',
    cuisine: t('广式早茶、点心、肠粉', 'Cantonese morning tea, dim sum and rice rolls'),
    address: storefront ? '' : t('广州市荔湾区', 'Liwan District, Guangzhou'),
    hours: '07:00–21:00', spend: storefront ? '' : '40',
    phone: '', kitchen: '', certification: '', evidence: '',
    step: 0, confirmed: false, input: { ...input, demo: true },
  }
}

// Previous demos saved the asset URL in IndexedDB. Upgrade only the fixture,
// keeping confirmed values, user edits and real uploads intact.
export function refreshStoreExample(store:Store):Store {
  if (!store.input.demo || store.input.photo !== '/images/canton-tower-dining.jpg') return store
  const input = {...store.input,photo:storefrontPhoto}
  const next = {...store,input}
  if (!store.confirmed && isStorefrontSample(input)) {
    for (const field of ['address','spend'] as const) {
      if (suggested(store,field)) next[field] = ''
    }
  }
  return next
}

// Switching the display language must never translate merchant-entered text.
export function suggested(store: Store, key: StoreField) {
  if (!store.input.demo || store.confirmed || !store[key]) return false
  return store[key] === sampleStore(store.input, zh => zh)[key] ||
    store[key] === sampleStore(store.input, (_, en) => en)[key]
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
