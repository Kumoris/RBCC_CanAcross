import type { User } from '../lib/matching'
import { buildProfile, fallbackInfo, normalizeAnswers } from './document.js'
import { countryName, profileTags } from './options'
import type { Profile } from './guide'

export type Persona = User & { country: string; profile: string; avatar: string; familiar?: string[] }

export function effectiveProfile(user: Persona, personal: Profile, editedDemo?: Profile): Profile {
  return user.id === 'mine' ? personal : editedDemo ?? demoProfile(user)
}

// A display identity only. Personal matching always uses the full v2 document.
export function myPersona(profile: Profile): Persona {
  const { basicInfo: info, answers } = profile
  const zh = info.language === 'zh-CN'
  return {
    id: 'mine', name: info.name || (zh ? '我的画像' : 'My profile'), homeCountry: info.country,
    country: countryName(info.country, zh), avatar: info.avatar, language: info.language,
    profile: profileTags(answers, zh)[0] ?? (zh ? '饮食设置' : 'Dietary preferences'),
    templates: [], allergens: [], customExclusions: [],
  }
}

// The four demo fixtures have explicit diets. Never copy the personal
// answers or infer anything from their region when switching personas.
export function demoProfile(user: Persona): Profile {
  const halal = user.templates.includes('halal')
  const vegetarian = user.templates.includes('vegetarian')
  const familiar = user.familiar ?? []
  return buildProfile({ ...fallbackInfo, country: user.homeCountry, name: user.name, avatar: user.avatar }, normalizeAnswers({
    completed: ['diet', 'veg', 'allergy', 'taste'],
    avoid: halal ? ['餐厅须有清真认证', '不吃猪肉', '不含酒精或料酒'] : [],
    porkDetails: halal ? ['全部猪来源成分'] : [],
    allergy: user.allergens.map(v => v === 'peanut' ? '花生' : v),
    veg: vegetarian ? '蛋奶素' : '非素食',
    other: user.customExclusions.join(','),
    taste: [...(user.likes?.length ? ['直接选口感/味道'] : []), ...(familiar.length ? ['熟悉的菜'] : [])],
    flavor: user.likes, familiar,
  }), '2026-12-17T00:00:00.000Z')
}
