import { useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { IdCard, Pencil } from 'lucide-react'
import type { Profile } from '../profile/guide'
import type { CommunicationData } from '../restaurant/communication'
import { CardActions } from './CardActions'
import { CardContent } from './CardContent'
import { CardViewer, useCardViewer } from './CardViewer'
import { generateDietaryCard } from './generateDietaryCard'
import './dietary-card.css'

type Props = { zh: boolean; profile: Profile; userId: string }
const edit = { to: '/me', state: { fromDietaryCard: true }, onClick: () => window.scrollTo(0, 0) }

function CardBody({ profile, zh, userId, context, scope }: Props & { context?: CommunicationData; scope: string }) {
  const card = useMemo(() => generateDietaryCard(profile, context), [profile, context])
  if (card.state !== 'ready') return <div className="dc-empty">
    <IdCard size={46} strokeWidth={1.5} />
    {card.state === 'unrestricted'
      ? <h2>{zh ? '目前没有需要展示的特殊饮食要求。' : 'No special dietary requirements have been specified.'}</h2>
      : <h2>{zh ? '创建你的饮食沟通卡' : 'Create your dietary card'}</h2>}
    {card.notices.map(({ textZh, textEn }, i) => <p key={i}>{zh ? textZh : textEn}</p>)}
    <Link className="dc-primary" {...edit} replace={!!context} state={context ? { fromRestaurant: true } : edit.state}>
      {zh ? '查看饮食档案' : 'View dietary profile'}
    </Link>
  </div>
  return <>
    <CardContent card={card} />
    <CardActions key={userId + profile.updatedAt} scope={scope} card={card} zh={zh} />
  </>
}

export function DietaryCardPage(props: Props) {
  const title = props.zh ? '我的饮食沟通卡' : 'My Dietary Card'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const previous = document.title
    document.title = title + ' · Beyond the Menu'
    return () => { document.title = previous }
  }, [title])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [props.userId])
  return <div className="dc-page">
    <div className="dc-title">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <Link {...edit}><Pencil size={16} />{props.zh ? '编辑' : 'Edit'}</Link>
    </div>
    <CardBody {...props} scope="general" />
  </div>
}

// The restaurant and dish slots keep their original sheet, selection and scroll
// mounted. A new generic visit never reads the restaurant context.
export function ContextCard({ context, ...props }: Props & { context: CommunicationData }) {
  // Back/forward may restore a state object after the originating sheet closed.
  // Only a live instance may reopen its own card.
  const scope = performance.timeOrigin + useId()
  const { open, layer, close } = useCardViewer(scope)
  const { zh } = props
  const personalOnly = context.pendingChecks.some(r=>r.ruleId==='PORK_SCOPE') &&
    !context.questions.length && !context.conflicts?.length
  const title = context.dish && !personalOnly ? zh ? '询问这道菜' : 'Ask About This Dish' : zh ? '出示饮食卡' : 'Show Dietary Card'
  return <>
    <button type="button" className="dc-launch" aria-haspopup="dialog" onClick={() => open('context')}>
      <IdCard size={19} />{title}
    </button>
    {layer && <CardViewer mode="context" close={close} zh={zh}>
      <div className="dc-page">
        <CardBody {...props} scope={scope} context={context} />
      </div>
    </CardViewer>}
  </>
}
