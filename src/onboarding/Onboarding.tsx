import { useEffect, useRef } from 'react'
import { openSettings, type Preferences } from './settings.js'
import type { users } from '../lib/guide'
import './modal.css'

type Persona = typeof users[number]
export const defaultUser: Persona = {
  id: 'user', name: 'User', country: 'Unknown', homeCountry: 'Unknown',
  profile: 'Personal preferences', avatar: '/images/user.svg', language: 'en',
  templates: [], allergens: [], customExclusions: [], likes: [],
}

const profileKey = 'beyond-menu.user.profile.v1'
const tags: Record<string,string[]> = {
  '不吃猪肉':['pork'], '不吃牛肉':['beef'], '不含酒精或料酒':['alcohol'],
  '不吃畜肉和禽肉':['meat','poultry'], '不吃蛋':['egg'], '不吃葱蒜等五辛':['onion','garlic'],
  '不吃根茎类蔬菜':['root_vegetable'], '花生':['peanut'], '树坚果':['tree_nut'],
  '牛奶':['dairy'], '鸡蛋':['egg'], '鱼':['fish'], '鱼类':['fish'], '大豆':['soy'],
  '芝麻':['sesame'], '小麦 / 麸质':['wheat','gluten'], '虾蟹等甲壳类':['shellfish','crustacean'],
  '贝类等软体动物':['shellfish','mollusc'], '所有水产及其制品':['seafood'],
  '畜肉与禽肉':['meat','poultry'], '奶制品':['dairy'], '蜂蜜':['honey'], '肉汤':['animal_stock'],
  '动物油脂':['animal_fat'], '软滑':['silky','soft'], '酥脆':['crispy'], '香辣':['spicy'],
}
const toTags = (values: string[]) => [...new Set(values.flatMap(value => tags[value] ?? []))]

function toPersona(p: Preferences): Persona {
  const templates: Persona['templates'] = []
  if (p.certifications.includes('餐厅须有清真认证')) templates.push('halal')
  if (p.vegetarian === '纯素') templates.push('vegan')
  else if (p.restrictions.includes('吃素') || ['蛋奶素','蛋素','奶素'].includes(p.vegetarian)) templates.push('vegetarian')
  const exclusions = [...p.restrictions, ...p.seaDetails]
  if (p.vegetarian === '自定义') exclusions.push(...p.vegAvoid)
  if (p.vegetarian === '蛋素') exclusions.push('奶制品')
  if (p.vegetarian === '奶素') exclusions.push('鸡蛋')
  return {...defaultUser, templates, customExclusions: toTags(exclusions),
    allergens: toTags(p.allergens.map(item => item.name)), likes: toTags(p.taste.flavors)}
}

export function savedUser(): Persona | null {
  try {
    const answers = localStorage.getItem(profileKey)
    return answers ? toPersona(JSON.parse(answers)) : null
  } catch { return null }
}

export function Onboarding({onComplete}: {onComplete: (user: Persona) => void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    openSettings(body.current!, answers => {
      try { localStorage.setItem(profileKey, JSON.stringify(answers)) } catch { /* session only */ }
      onComplete(toPersona(answers))
    })
    return () => modal.close()
  }, [onComplete])
  return <dialog className="user-onboarding" ref={dialog} aria-labelledby="step-title" onCancel={e => e.preventDefault()}>
    <div ref={body} lang="en" />
  </dialog>
}
