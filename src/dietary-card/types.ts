export type Category = 'opening' | 'allergies' | 'religion' | 'restrictions' | 'vegetarian' | 'requests' | 'questions' | 'context' | 'conflicts' | 'closing'
export type Pair = { textZh: string; textEn: string }
export type CardLine = Pair & {
  id: string
  category: Category
  priority: number
  source: string
  emphasis?: boolean
}
export type CardSection = { category: Category; title?: Pair; lines: CardLine[] }
export type DietaryCard = {
  sections: CardSection[]
  notices: Pair[]
  state: 'empty' | 'unrestricted' | 'ready' | 'review'
}
