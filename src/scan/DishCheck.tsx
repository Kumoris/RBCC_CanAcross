import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, CircleCheck, CircleHelp, Copy, Info, TriangleAlert } from 'lucide-react'
import { labels, pair } from '../dietary-card/bilingualDictionary'
import type { Pair } from '../dietary-card/types'
import { normalizeTag } from '../matching/ingredientRules'
import { normalizeProfile } from '../matching/normalizeProfile'
import type { MatchReason } from '../matching/types'
import type { Match, ScanProps } from './scanTypes'

const headings = {
  EXCLUDED: [CircleAlert, 'Dietary conflict detected', '发现饮食冲突'],
  NEEDS_CONFIRMATION: [TriangleAlert, 'Check with the restaurant', '请向餐厅确认'],
  MATCHED: [CircleCheck, 'No known conflicts', '未发现已知冲突'],
  UNRECOGNIZED: [CircleHelp, 'Insufficient information', '信息不足'],
} as const

function foodName(id: string, match: Match) {
  const tag = match.risks.find(t => t.id === id)
  const key = normalizeTag(id)
  // The catalog can use one allergen ID for different scopes (e.g. shellfish and crustaceans).
  if (key === 'egg') return pair('鸡蛋', 'egg')
  if (tag && tag.zh !== id) return pair(tag.zh.split('（')[0], tag.en.split(' (')[0].toLowerCase())
  return labels.get(key)
}

function question(id: string, food: Pair) {
  switch (normalizeTag(id)) {
    case 'egg':
      return pair('请问这道菜里有鸡蛋吗？', 'Does this dish contain egg?')
    case 'peanut':
    case 'peanut_oil':
      return pair('请问这道菜含有花生或花生油吗？', 'Does this dish contain peanuts or peanut oil?')
    case 'pork':
    case 'lard':
      return pair('请问这道菜含有猪肉或猪油吗？', 'Does this dish contain pork or lard?')
    case 'alcohol':
    case 'cooking_wine':
      return pair('请问这道菜烹饪时使用了料酒或其他酒类吗？', 'Is cooking wine or any other alcohol used in this dish?')
    default:
      return pair('请问这道菜含有' + food.textZh + '吗？', 'Does this dish contain ' + food.textEn + '?')
  }
}

function StaffQuestion({ textZh, textEn, zh }: Pair & { zh: boolean }) {
  const line = useRef<HTMLParagraphElement>(null)
  const [feedback, setFeedback] = useState<'copied' | 'manual'>()
  useEffect(() => {
    if (feedback !== 'copied') return
    const timer = window.setTimeout(() => setFeedback(undefined), 1800)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy() {
    try {
      await navigator.clipboard.writeText(textZh)
      setFeedback('copied')
    } catch {
      if (!line.current) return
      window.getSelection()?.selectAllChildren(line.current)
      setFeedback('manual')
    }
  }

  return <li>
    <div>
      <p lang="zh-CN" ref={line}>{textZh}</p>
      <p lang="en">{textEn}</p>
      <span role="status">{feedback === 'copied' ? zh ? '已复制！' : 'Copied!' :
        feedback === 'manual' && (zh ? '请选择中文问题并手动复制。' : 'Select and copy the Chinese question manually.')}</span>
    </div>
    <button onClick={copy} aria-label={(zh ? '复制中文问题 ' : 'Copy Chinese question ') + textZh}><Copy size={20} /></button>
  </li>
}

function Checks({ match, reasons, zh, pending = false }: {
  match: Match; reasons: MatchReason[]; zh: boolean; pending?: boolean
}) {
  const names = new Set<string>()
  const notes = new Set<string>()
  const prompts = new Map<string, Pair>()
  for (const reason of reasons) {
    const id = reason.ingredientId
    const food = id && foodName(id, match)
    if (food) {
      const en = food.textEn
      names.add(zh ? food.textZh : en.charAt(0).toUpperCase() + en.slice(1))
      if (pending) {
        const prompt = question(id, food)
        prompts.set(prompt.textZh, prompt)
        if (!reason.ruleId.startsWith('RELIGION_')) continue
      }
    }
    if (reason.ruleId === 'CROSS_CONTACT_CHECK') {
      notes.add(zh ? '请核实有无共用油锅、厨具或备餐区。' : 'Check for shared fryers, utensils or prep areas.')
    } else {
      notes.add(zh ? reason.messageZh : reason.messageEn)
    }
  }

  return <>
    {!!names.size && <ul className="lens-risks">{[...names].map(name => <li key={name}>{name}</li>)}</ul>}
    {pending && !!names.size && <p>{zh ? '根据你的饮食要求，需要核实以上食材。仅凭照片无法确认是否含有。' :
      names.size === 1 ? 'Your profile flags ' + [...names][0].toLowerCase() + '. We can’t tell from the photo whether this dish contains it.'
        : 'Your profile flags these ingredients. We can’t tell from the photo whether this dish contains them.'}</p>}
    {[...notes].map(note => <p key={note}>{note}</p>)}
    {!!prompts.size && <div className="lens-ask">
      <h3>{zh ? '询问店员' : 'Ask the staff'}</h3>
      <ul>{[...prompts.values()].map(prompt => <StaffQuestion key={prompt.textZh} {...prompt} zh={zh} />)}</ul>
    </div>}
  </>
}

export function DishCheck({ match, profile, zh }: Pick<ScanProps, 'profile' | 'zh'> & { match: Match }) {
  const { status, pending, conflicts, recipe } = match
  const skipped = pending.some(r => r.ruleId === 'PROFILE_SKIPPED')
  const checks = pending.filter(r => r.ruleId !== 'PROFILE_SKIPPED')
  // Evidence-only results can omit matchedRules, even for an unrestricted profile.
  const noRules = !conflicts.length && checks.every(r => r.ruleType === 'evidence') && (
    skipped || recipe?.matchedRules.some(r => r.ruleId === 'NO_INGREDIENT_RULES') ||
    (!recipe?.matchedRules.length && !profile.answers.religionTaboos?.length && normalizeProfile(profile).mode !== 'restricted')
  )
  const [Icon, en, cn] = headings[status]
  const separatePending = status !== 'NEEDS_CONFIRMATION' && checks.some(r => r.ruleType !== 'evidence')
  return <section className="lens-check" data-status={noRules ? undefined : status}>
    {noRules ? <>
      <h2><Info />{zh ? '尚未设置饮食限制' : 'No dietary restrictions set'}</h2>
      <Link to="/settings">{zh ? '设置饮食档案' : 'Set up your dietary profile'}</Link>
    </> : <>
      <h2><Icon />{zh ? cn : en}</h2>
      {status === 'MATCHED' && <p>{zh ? '基于目前可用的配料信息。' : 'Based on the available ingredient information.'}</p>}
      {!!conflicts.length && <Checks match={match} reasons={conflicts} zh={zh} />}
    </>}
    {status === 'UNRECOGNIZED' && !checks.some(r => r.ruleId === 'INCOMPLETE') &&
      <p>{zh ? '未匹配到菜谱，请向店员核实配料。' : 'No recipe match. Verify ingredients with staff.'}</p>}
    {!!checks.length && <div className="lens-pending">
      {separatePending && <h2><TriangleAlert />{zh ? headings.NEEDS_CONFIRMATION[2] : headings.NEEDS_CONFIRMATION[1]}</h2>}
      <Checks match={match} reasons={checks} zh={zh} pending />
    </div>}
  </section>
}
