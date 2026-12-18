import { Landmark, Leaf, MessageCircleQuestionMark, MessageSquareText, ShieldAlert, Store, TriangleAlert, Utensils } from 'lucide-react'
import type { DietaryCard, Pair } from './types'

const icons = {
  allergies: TriangleAlert, conflicts: ShieldAlert, religion: Landmark, restrictions: Utensils, vegetarian: Leaf,
  requests: MessageSquareText, questions: MessageCircleQuestionMark, context: Store, opening: null, closing: null,
}

function Bilingual({ pair }: { pair: Pair }) {
  return <>
    <span lang="zh-CN">{pair.textZh}</span>
    <span lang="en">{pair.textEn}</span>
  </>
}

export function CardContent({ card }: { card: DietaryCard }) {
  return <article className="dc-paper" aria-label="饮食沟通卡 · Dietary Card">
    {card.sections.map(({ title, category, lines }) => {
      const Icon = icons[category]
      return <section key={category} className={'dc-section dc-' + category}>
        {title && <h2>
          {Icon && <Icon data-card-icon={category} size={21} aria-hidden="true" />}
          <span className="dc-pair"><Bilingual pair={title} /></span>
        </h2>}
        {lines.map(line => <p className={'dc-pair' + (line.emphasis ? ' dc-emphasis' : '')} key={line.id}>
          <Bilingual pair={line} />
        </p>)}
      </section>
    })}
  </article>
}
