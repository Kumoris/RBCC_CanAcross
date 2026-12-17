import { describe, expect, it } from 'vitest'
import { blank } from '../profile/guide'
import { buildProfile } from '../profile/document.js'
import { myPersona } from '../profile/persona'
import { discoverUser } from './profile'
import { discover, users } from './guide'
import { defaultMode, profileNeeds } from './discoverFilters'

describe('DiningProfile input for Discover Guangzhou', () => {
  const p = blank()
  const profile = buildProfile({ ...p.basicInfo, country: 'MY' }, { ...p.answers,
    avoid: ['餐厅须有清真认证'], allergy: ['花生'], taste: ['尝鲜'], flavor: [],
  })
  it('runs from the dish catalog using personal answers and independent session needs', () => {
    const user = discoverUser(myPersona(profile), profile)
    expect(defaultMode(user)).toBe('surprise')
    expect(profileNeeds(user)).toMatchObject({ requireHalalMeat: true, allergens: ['peanut'], templates: [] })
    expect(discover(user).some(item => item.dish.id === 'chicken')).toBe(false)
    expect(discover({ ...user, allergens: [] }).some(item => item.dish.id === 'chicken')).toBe(true)
    expect(profile.restaurantMatching.allergens[0].name).toBe('花生')
  })
  it('uses demo needs independently of the current personal profile', () => {
    const demo = users.find(u => u.id === 'linh')!
    expect(discoverUser(demo, profile).allergens).toEqual([])
  })
})
