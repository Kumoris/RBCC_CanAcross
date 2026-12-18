import { useLayoutEffect, useRef, useState } from 'react'
import { Check, CircleHelp, LoaderCircle, Pencil, Sparkles, X } from 'lucide-react'
import { confirmDraft } from './contract.js'
import { analyzeDietaryText, type AnalysisFailure } from './dietaryClient'
import { categories, choicesFor, questionFor, reclassify, resolveAnswer, toggleAnswer, type Question } from './review'
import type { Confirmed, Draft, InputType, Requirement, RequirementType } from './types'
import { allowsId, vocabulary } from './vocabulary.js'
import './dietary-analysis.css'

type Props = {
  text: string
  inputType: InputType
  zh: boolean
  value?: Confirmed
  onConfirm: (value: Confirmed) => void
  onBusy: (busy: boolean) => void
}

const messages: Record<AnalysisFailure, [string, string]> = {
  sensitive_input: ['Remove personal details before sending. You can also continue manually.', '发送前请去掉个人身份信息，也可以继续手动填写。'],
  rate_limited: ['Too many requests. Try again later or continue manually.', '请求过于频繁，请稍后重试或手动填写。'],
  unavailable: ['AI analysis is temporarily unavailable. You can still enter your requirements manually.', '暂时无法完成智能识别，仍可手动填写并保存。'],
  invalid_input: ['Use up to 1,000 characters for analysis. You can still save your note.', '智能识别最多支持 1000 个字符，仍可手动保存原文。'],
}

// A change of source text invalidates the entire review, including any pending request.
export function DietaryAnalysis(props: Props) {
  return <Analysis key={props.inputType + ':' + props.text} {...props} />
}

function Analysis({ text, inputType, zh, value, onConfirm, onBusy }: Props) {
  const t = (en: string, cn: string) => zh ? cn : en
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState<AnalysisFailure>()
  const request = useRef<AbortController | null>(null)
  const saved = value?.originalText === text.trim() && value.inputType === inputType ? value : undefined
  const busy = loading || !!draft
  useLayoutEffect(() => {
    onBusy(busy)
    return () => onBusy(false)
  }, [busy, onBusy])
  useLayoutEffect(() => () => request.current?.abort(), [])

  async function analyze() {
    if (request.current || saved || !text.trim()) return
    const controller = new AbortController()
    request.current = controller
    setError(undefined)
    setLoading(true)
    const result = await analyzeDietaryText(text, inputType, zh, controller.signal)
    if (controller.signal.aborted) return
    request.current = null
    setLoading(false)
    if (typeof result === 'string') setError(result)
    else setDraft(result)
  }

  function cancel() {
    request.current?.abort()
    request.current = null
    setLoading(false)
    setDraft(undefined)
  }

  if (!text.trim()) return null
  const tooLong = [...text.trim()].length > 1000
  const failure = tooLong ? 'invalid_input' : error
  return <div className="diet-analysis">
    {draft ? <Review draft={draft} zh={zh} text={text} inputType={inputType} editing={!!saved}
      cancel={cancel} confirm={result => { onConfirm(result); setDraft(undefined) }} />
      : loading ? <div className="da-line">
        <span role="status"><LoaderCircle size={16} className="da-spin" />
          {t('Analyzing your dietary requirements…', '正在识别饮食要求…')}</span>
        <button type="button" data-ai="cancel" onClick={cancel}>{t('Cancel', '取消')}</button>
      </div> : saved ? <>
        <div className="da-line">
          <span role="status"><Check size={17} />{t('Confirmed', '已确认')} · {saved.requirements.length}</span>
          <button type="button" data-ai="edit" onClick={() => setDraft(saved)}><Pencil size={14} />{t('Review & edit', '查看与修改')}</button>
        </div>
        {saved.requirements.some(row => row.requiresClarification) &&
          <p className="da-note">{t('Some items still need a check with staff.', '部分要求仍需向商家核实。')}</p>}
      </> : <>
        <div className="da-line">
          <p>{t('Only this note goes to DeepSeek. Leave out personal details.', '仅将这段文字交给 DeepSeek 处理，请勿填写个人身份信息。')}</p>
          <button type="button" data-ai="analyze" disabled={tooLong} onClick={analyze}>
            <Sparkles size={16} />{error ? t('Retry', '重试') : t('Analyze with AI', 'AI 智能识别')}
          </button>
        </div>
        {failure && <p role="alert">{messages[failure][zh ? 1 : 0]}</p>}
      </>}
  </div>
}

type ReviewProps = Pick<Props, 'zh' | 'text' | 'inputType'> & {
  draft: Draft
  editing: boolean
  confirm: (result: Confirmed) => void
  cancel: () => void
}

type Row = { item: Requirement; question?: Question }

function Review({ draft, editing, text, inputType, zh, confirm, cancel }: ReviewProps) {
  const t = (en: string, cn: string) => zh ? cn : en
  const [rows, setRows] = useState<Row[]>(() => draft.requirements.map(item => ({
    item, question: editing ? undefined : questionFor(item, draft.requirements),
  })))
  const [open, setOpen] = useState<number>()
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const start = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    start.current?.focus({ preventScroll: true })
    start.current?.scrollIntoView({ block: 'start' })
  }, [])
  const allergy = rows.some(({ item }) => item.type === 'allergy')
  function replace(index: number, items: Requirement[], keepOpen = false) {
    setRows(prev => {
      const next = items.map(item => ({ item, question: keepOpen && item.edited ? prev[index].question : undefined }))
      return [...prev.slice(0, index), ...next, ...prev.slice(index + 1)]
    })
    if (!keepOpen) setOpen(undefined)
    setAgreed(false)
    setError('')
  }

  function submit() {
    if (!rows.length || (allergy && !agreed)) return
    const unanswered = rows.findIndex(row => !!row.question)
    if (unanswered !== -1) {
      setError(t('Apply your answers first. Choose “Not sure yet” if needed.', '请先应用选择，无法确定时可选“暂不确定”。'))
      return
    }
    try {
      confirm(confirmDraft({ ...draft, requirements: rows.map(row => row.item) }, text, inputType))
    } catch {
      setError(t('Check both translations. Use plain text and avoid safety claims.', '请核对中英文译文，使用纯文本，避免安全承诺。'))
    }
  }

  return <div className="da-review">
    <h3 tabIndex={-1} ref={start}>{t('Review your requirements', '核对饮食要求')}</h3>
    {rows.map(({ item, question }, index) => {
      const category = categories[item.type][zh ? 1 : 0]
      const target = vocabulary.find(v => v.id === item.canonicalId)
      const name = target?.[zh ? 'zh' : 'en']
      const title = name ? category + ' · ' + name : category
      return <div className="da-item" key={index} data-type={item.type}>
        <div className="da-label">
          <button type="button" data-ai="edit-item" aria-expanded={open === index}
            aria-label={t('Edit ', '修改') + title}
            onClick={() => setOpen(index === open ? undefined : index)}>
            <Pencil size={13} /><span>{title}</span>
          </button>
          <button type="button" data-ai="remove" aria-label={t('Remove ', '删除') + title}
            onClick={() => replace(index, [])}><X size={17} /></button>
        </div>
        {open === index ? <EditItem item={item} zh={zh} update={next => replace(index, [next], true)} />
          : <div className="da-pair"><p lang="zh-CN">{item.textZh}</p><p lang="en">{item.textEn}</p></div>}
        {question ? <FollowUp key={question + index + item.originalText} question={question} zh={zh}
          apply={selected => replace(index, resolveAnswer(item, question, selected))} />
          : item.requiresClarification && <p className="da-note"><CircleHelp size={15} />
            {t('Check with the restaurant before ordering.', '点餐前请向商家核实。')}</p>}
      </div>
    })}
    {!rows.length && <p role="alert">{t('No items left. Edit the note or use manual entry.', '未保留任何要求，请修改原文或返回手动填写。')}</p>}
    {allergy && <label className="da-agree">
      <input type="checkbox" data-ai="allergy" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
      {t('I confirm the food allergies listed above.', '我确认以上标为过敏的食材是我的过敏原。')}
    </label>}
    {error && <p role="alert">{error}</p>}
    <div className="da-actions">
      <button type="button" data-ai="manual" onClick={cancel}>{editing ? t('Cancel edits', '取消修改') : t('Use manual entry', '返回手动填写')}</button>
      <button type="button" data-ai="confirm" onClick={submit} disabled={!rows.length || (allergy && !agreed)}>
        <Check size={16} />{t('Confirm', '确认要求')}
      </button>
    </div>
  </div>
}

function FollowUp({ question, zh, apply }: { question: Question; zh: boolean; apply: (values: string[]) => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const { title, choices } = choicesFor(question, zh)
  return <fieldset className="da-follow">
    <legend>{title}</legend>
    <div>
      {choices.map(({ id, label }) => <button type="button" key={id} data-ai="answer" data-choice={id}
        aria-pressed={selected.includes(id)} onClick={() => setSelected(toggleAnswer(question, selected, id))}>
        {selected.includes(id) && <Check size={14} />}{label}
      </button>)}
    </div>
    <button type="button" data-ai="resolve" disabled={!selected.length} onClick={() => apply(selected)}>
      {zh ? '应用选择' : 'Apply selection'}
    </button>
  </fieldset>
}

function EditItem({ item, zh, update }: { item: Requirement; zh: boolean; update: (next: Requirement) => void }) {
  const t = (en: string, cn: string) => zh ? cn : en
  const available = vocabulary.filter(v => allowsId(item.type, v.id))
    .sort((a, b) => zh ? a.zh.localeCompare(b.zh, 'zh-CN') : a.en.localeCompare(b.en, 'en'))
  return <div className="da-edit">
    <p>{t('Original', '原文')} · {item.originalText}</p>
    <div>
      <label>{t('Category', '分类')}
        <select data-ai="category" value={item.type}
          onChange={e => update(reclassify(item, e.target.value as RequirementType, item.canonicalId))}>
          {Object.entries(categories).map(([key, value]) => <option key={key} value={key}>{value[zh ? 1 : 0]}</option>)}
        </select>
      </label>
      {!!available.length && <label>{t('Rule', '匹配条件')}
        <select data-ai="target" value={item.canonicalId ?? ''}
          onChange={e => update(reclassify(item, item.type, e.target.value || null))}>
          <option value="">{t('Custom note', '自定义文字')}</option>
          {available.map(v => <option key={v.id} value={v.id}>{zh ? v.zh : v.en}</option>)}
        </select>
      </label>}
    </div>
    <label>{t('Chinese', '中文')}<textarea data-ai="zh" rows={2} maxLength={1500} lang="zh-CN" value={item.textZh}
      onChange={e => update({ ...item, textZh: e.target.value, edited: true })} /></label>
    <label>{t('English', '英文')}<textarea data-ai="en" rows={2} maxLength={1500} lang="en" value={item.textEn}
      onChange={e => update({ ...item, textEn: e.target.value, edited: true })} /></label>
    <p>{t('Translation edits affect the card only. Change the category or rule to update matching.',
      '修改译文只影响饮食卡。请调整分类或匹配条件来更改筛选。')}</p>
  </div>
}
