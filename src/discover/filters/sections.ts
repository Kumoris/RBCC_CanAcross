import { Flame, LayoutGrid, Leaf, MapPin, ShieldAlert, Utensils } from 'lucide-react'

export const sections = [
  { id: 'diet', en: 'Dietary needs', cn: '饮食需求', Icon: Leaf },
  { id: 'allergies', en: 'Allergies', cn: '过敏原', Icon: ShieldAlert },
  { id: 'taste', en: 'Taste', cn: '口味', Icon: Flame },
  { id: 'cuisine', en: 'Cuisine', cn: '菜系', Icon: Utensils },
  { id: 'category', en: 'Dish category', cn: '餐品分类', Icon: LayoutGrid },
  { id: 'distance', en: 'Distance', cn: '距离', Icon: MapPin },
] as const
