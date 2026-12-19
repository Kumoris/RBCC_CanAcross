import type { Catalog, Restaurant } from '../matching/types'
import { listingFor, type DiningListing } from './dining'
import { halalAdditions, halalBranches } from './halalDirectory'
import { branchPhoto } from './branchPhotos'
import { attachMenus } from './attachMenus'
import { directoryBranch } from './catalogBranches'

const chabad: Restaurant = {
  id: 'GZ_TOH_CHABAD',
  nameZh: '广州 Chabad 犹太洁食餐厅',
  nameEn: 'King Salomon · Chabad Guangzhou',
  district: 'Yuexiu', address: '广州市越秀区环市东路华侨新村和平路31号',
  openingHours: '09:00–10:00 · 18:00–22:00',
  addressVerified: true, cuisineTags: ['kosher'], venueDietType: 'regular',
  evidence: 'Chabad of Guangzhou',
}

const directory = new Map<string, DiningListing & { nameEn?: string }>([
  [chabad.id, {
    kind: 'kosher', namePart: 'Chabad', address: '华侨新村和平路31号',
    service: {
      zh: '广州 Chabad 官网列为 Glatt Kosher 肉类餐厅，供应早餐、三明治和晚餐。',
      en: 'Chabad lists a Glatt Kosher meat restaurant serving breakfast, sandwiches and dinner.',
    },
    sources: [
      { zh: '广州 Chabad 官网', en: 'Chabad Guangzhou', url: 'https://chabadgz.com/about-us/' },
      { zh: '地址与供餐', en: 'Address & meals', url: 'https://chabadgz.com/the-restaurant/' },
      { zh: 'KosherCN 名录', en: 'KosherCN directory', url: 'https://www.koshercn.com/Index/News/magdetail/id/135.html' },
    ],
  }],
])

for (const [id, namePart, nameEn, address, ...sources] of halalBranches) {
  directory.set(id, { kind: 'halal', namePart, nameEn, address, sources })
}

// A type listing alone never establishes what a branch serves.
const additions: Restaurant[] = [chabad]
for (const [key, nameZh, nameEn, district, street, ...sources] of halalAdditions) {
  const id = 'GZ_TOH_' + key
  const address = '广州市' + street
  directory.set(id, { kind: 'halal', namePart: nameZh, address, sources })
  additions.push({
    id, nameZh, nameEn, district, address, addressVerified: true,
    cuisineTags: ['halal_mideast_northwest'], cuisine: 'Halal',
    evidence: new URL(sources[0].url).hostname.replace(/^www\./, ''),
  })
}

function listedVenue(r: Restaurant) {
  const diningListing = directory.get(r.id)
  const venue = { ...r, diningListing }
  if (!diningListing || !listingFor(venue)) return venue
  if (diningListing.nameEn) venue.nameEn = diningListing.nameEn
  const photo = branchPhoto(r.id, r.address ?? '')
  if (photo && (!r.image || r.image === photo.src)) {
    venue.image = photo.src
    venue.diningListing = { ...diningListing, photo }
  }
  return venue
}

// Only live menu rows participate in matching, counts, examples and detail views.
// The separate public menu references have no dish photographs of their own.
export function photoCatalog(data: Catalog, unavailable = new Set<string>()): Catalog {
  const dishes = data.dishes.filter(d => d.image?.trim() && !unavailable.has(d.image))
  const visible = new Set(dishes.map(d => d.restaurantId))
  const restaurants = data.restaurants.filter(r => visible.has(r.id)).map(r => {
    const branch = directoryBranch(r)
    if (!branch) return listedVenue(r)
    const original = additions.find(entry => entry.id === branch.oldId)
    const record = original && listingFor(listedVenue(original))
    if (!record) return listedVenue(r)
    const diningListing = { ...record, namePart: branch.namePart, address: branch.address }
    const venue = { ...r, diningListing }
    if (!listingFor(venue)) return listedVenue(r)
    if (record.photo) venue.image = record.photo.src
    return venue
  })
  return { ...data, restaurants, dishes }
}

export function withDiningDirectory(data: Catalog): Catalog {
  const ids = new Set(data.restaurants.map(r => r.id))
  const venues = [...data.restaurants, ...additions.filter(r => !ids.has(r.id))]
  return attachMenus({
    ...data,
    // Attach only our reviewed branch links, never URLs from the incoming catalog.
    restaurants: venues.map(listedVenue),
  })
}
