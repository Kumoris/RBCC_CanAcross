import { useRef, useState, type ReactNode } from 'react'
import { Check, Minus, Plus, type LucideIcon } from 'lucide-react'

type Choice = {
  text: string
  selected: boolean
  toggle: () => void
  tip?: string
}

export function Chip({ text, selected, toggle, tip }: Choice) {
  return (
    <button type="button" className="onb-chip" aria-pressed={selected} onClick={toggle} title={tip}>
      <Check size={14} strokeWidth={2.5} aria-hidden="true" />
      <span data-label={text}>{text}</span>
    </button>
  )
}

type Props = {
  id: 'diet' | 'allergy' | 'veg' | 'taste'
  title: string
  icon: LucideIcon
  zh: boolean
  choices: (Choice & { id: string })[]
  limit: number
  children: ReactNode
  detail?: ReactNode
  summary?: string
}

export function PreferenceSection({ id, title, icon: Icon, zh, choices, limit, children, detail, summary }: Props) {
  const [expanded, setExpanded] = useState(false)
  const section = useRef<HTMLElement>(null)
  const action = expanded ? (zh ? '收起' : 'Show less') : (zh ? '更多' : 'More')
  const ActionIcon = expanded ? Minus : Plus

  function toggle(keyboard: boolean) {
    const node = section.current!
    const visible = () => Array.from(node.querySelectorAll<HTMLButtonElement>('.onb-chip')).filter(chip => chip.offsetWidth)
    const previous = keyboard ? visible() : []

    setExpanded(!expanded)
    // Bring newly revealed options above the fixed footer, including on small screens.
    if (!expanded) requestAnimationFrame(() => {
      node.scrollIntoView({ block: 'nearest' })
      // Additional chips precede Show less in tab order.
      if (keyboard) visible().find(chip => !previous.includes(chip))?.focus()
    })
  }

  return (
    <section className="onb-section" ref={section} aria-labelledby={`onb-${id}`}>
      <h2 id={`onb-${id}`}><Icon size={19} strokeWidth={1.8} aria-hidden="true" />{title}</h2>
      <div className={expanded ? 'onb-chips' : 'onb-chips onb-compact'}>
        {choices.map(({ id, ...choice }, index) =>
          (index < limit || expanded || choice.selected) && <Chip key={id} {...choice} />
        )}
        <button type="button" className="onb-more" onClick={event => toggle(event.detail === 0)}
          aria-expanded={expanded} aria-label={action + ' · ' + title}>
          <ActionIcon size={15} aria-hidden="true" />{action}
        </button>
      </div>
      {!expanded && summary && <p className="onb-summary">{summary}</p>}
      {detail}
      {expanded && <div className="onb-extra">{children}</div>}
    </section>
  )
}
