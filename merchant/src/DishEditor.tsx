import { aiEnabled } from './ai/enabled'
import {media} from './media'
import { useState } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, Check, CircleHelp, ClipboardCheck,
  FileImage, Mic, NotebookPen, Sparkles, Soup,
} from 'lucide-react'
import { Capture } from './Capture'
import { AnalyzeDishText, AnalyzePhoto, PhotoQuestion } from './ai/DishAssistant'
import { categories, category, facts } from './model'
import type { Category, Dish, DishProps, Fact, Input, Status, T } from './model'
import { applyDishSample, applyOilReply, displayValue, fixtureLabel, reviewDish, supportsDishSample, replaceDishSource } from './dishReview'
import type { ReviewDetail } from './dishReview'
import './dish.css'

const fields: Record<Fact, [string, string]> = {
  ingredients: ['主要食材', 'Ingredients'], cookingOil: ['烹调用油', 'Cooking oil'],
  broth: ['汤底', 'Broth'], sauces: ['酱料', 'Sauces'], allergens: ['过敏原', 'Allergens'],
  method: ['烹饪方式', 'Cooking method'], crossContact: ['厨房交叉接触', 'Kitchen cross-contact'],
}
const questions: Record<Fact, [string, string]> = {
  cookingOil: ['备料或烹饪时用了什么油？', 'What oils do you use for preparation and cooking?'],
  crossContact: ['是否与其他菜品共用厨具、油锅或备餐区？', 'Are utensils, fryers or prep areas shared with other dishes?'],
  ingredients: ['请核对主料、配菜和馅料，有遗漏吗？', 'Have you included garnishes and fillings with the main ingredients?'],
  method: ['这道菜具体是怎么做的？', 'How do you prepare this dish?'],
  broth: ['用到汤底了吗？如果有，汤底用什么熬制？', 'Does the dish use a broth? If so, what goes into it?'],
  sauces: ['酱汁和腌料里都有哪些配料？', 'What goes into the sauces and marinades?'],
  allergens: ['请和后厨核对食材、用油和调料中的过敏原。', 'Check the ingredients, oils and seasonings for allergens with your kitchen.'],
}
const statusText: Record<Status, [string, string]> = {
  confirmed: ['商家已确认', 'Confirmed'], unknown: ['待核实', 'To verify'],
  suggested: ['AI 建议', 'AI suggestion'], conflict: ['信息冲突', 'Conflict'],
}
const statusIcons = { confirmed: BadgeCheck, unknown: CircleHelp, suggested: Sparkles, conflict: AlertTriangle }

function DishFact({ field, detail, t, set }: {
  field: Fact; detail: ReviewDetail; t: T; set: (next: ReviewDetail) => void
}) {
  const label = t(...fields[field])
  const current = displayValue(detail, t)
  const Icon = statusIcons[detail.status]
  const candidate = detail.alternative
  const conflicting = detail.status === 'conflict'
  const alternatives = conflicting && !candidate && current.includes(' ? ') ? current.split(' ? ') : []
  const accept = () => {
    const { alternative: _, ...keep } = detail
    set({ ...keep, value: current.trim(), status: 'confirmed' })
  }
  return <div className="de-fact">
    <div className="de-line">
      <label htmlFor={'fact-' + field}>{label}</label>
      <span className={'de-tag ' + detail.status}><Icon size={14} />{t(...statusText[detail.status])}</span>
    </div>
    <div className="de-value">
      <input id={'fact-' + field} value={current} placeholder={t('留空表示未知', 'Leave blank if unknown')}
        onChange={e => set(conflicting
          ? { value: e.target.value, status: 'conflict', alternative: candidate }
          : { value: e.target.value, status: 'unknown' })} />
      {detail.status === 'confirmed'
        ? <button type="button" className="de-undo" onClick={() => set({ ...detail, status: 'unknown' })}>
            {t('撤销确认', 'Undo')}
          </button>
        : <button type="button" className="de-check" disabled={!current.trim() || !!alternatives.length} aria-label={t('确认', 'Confirm ') + label} onClick={accept}>
            <Check size={15}/>{t('确认', 'Confirm')}
          </button>}
    </div>
    {conflicting && <div className="de-compare">
      {candidate ? <>
        <span>{t('新建议为「', 'New suggestion “')}{fixtureLabel(candidate, t)}{t('」', '”')}</span>
        <button type="button" onClick={() => set({
          value: fixtureLabel(candidate, t), fixtureKey: candidate, status:'suggested',
        })}>{t('采用建议', 'Use suggestion')}</button>
      </> : alternatives.length ? alternatives.map(text => <button type="button" key={text}
        onClick={() => set({ value: text, status: 'unknown' })}>{text}</button>)
        : <span>{t('请核对并修改以上信息','Review and edit the value above')}</span>}
      <button type="button" onClick={() => set({ value: '', status: 'unknown' })}>{t('清空并待核实', 'Clear for review')}</button>
    </div>}
  </div>
}

function focusEditor(id: string) {
  const field = document.getElementById(id)
  field?.focus({ preventScroll: true })
  field?.scrollIntoView({ block: 'center' })
}

export function DishEditor({ t, dish, dishes, initialMode, onChange, onSave, onClose }: DishProps) {
  const [attempted, setAttempted] = useState(false)
  const [skipped, setSkipped] = useState<Fact[]>([])
  const [wrongSample, setWrongSample] = useState(false)
  const [voice, setVoice] = useState(false)
  const [applied, setApplied] = useState(false)
  const [existing] = useState(() => dishes.some(item => item.id === dish.id))
  const update = (patch: Partial<Dish>) => onChange({ ...dish, ...patch, status:'draft' })
  const { duplicate, invalidName, invalidPrice, conflicts, pending, verified } = reviewDish(dish, dishes)
  const followUp = dish.textReview?.question
  const suggestedQuestion = pending.find(key => key===followUp?.field && !dish.details[key]?.value.trim() && !skipped.includes(key))
  const current = conflicts[0] ?? suggestedQuestion ?? pending.find(key => !skipped.includes(key))
  const missingBasic = !conflicts.length && followUp &&
    ((followUp.field==='price' && invalidPrice) || (followUp.field==='name' && invalidName)) ? followUp : undefined
  const simulated = dish.input.demo && dish.input.photo === '/images/rolls.webp'
  const hasDescription = !dish.input.demo && !!dish.input.text?.trim()
  const replaceSample = (input: Input) => {
    if (dish.photoReview || dish.textReview || !supportsDishSample(dish)) return setWrongSample(true)
    setWrongSample(false)
    setSkipped([])
    setVoice(false)
    setApplied(false)
    onChange(applyDishSample(dish, input, t))
    requestAnimationFrame(() => {
      const guide = document.querySelector('.de-guide')
      if (!guide || guide.getBoundingClientRect().bottom <= innerHeight - 76) return
      const target = innerWidth < 900 ? document.querySelector('.de-basic') : guide
      target?.scrollIntoView({block: innerWidth < 900 ? 'start' : 'center'})
    })
  }
  const save = () => {
    setAttempted(true)
    if (invalidName || duplicate) return focusEditor(duplicate && !dish.nameZh ? 'de-en' : 'de-zh')
    if (invalidPrice) return focusEditor('de-price')
    if (conflicts.length) return focusEditor('fact-' + conflicts[0])
    const {textReview:_,...reviewed}=dish
    onSave({ ...reviewed, nameZh:dish.nameZh.trim(), nameEn:dish.nameEn.trim(), price:dish.price.trim(), status:'saved' })
  }
  return <section className="de-shell">
    <button type="button" className="back" onClick={onClose}><ArrowLeft size={17}/>{t('返回','Back')}</button>
    <div className="de-title">
      <h1>{existing ? t('编辑菜品','Edit dish') : t('添加菜品','Add a dish')}</h1>
      {dish.demo && <span className="de-tag suggested"><Sparkles size={14}/>{t('模拟演示','Demo')}</span>}
      {dish.photoReview && <span className="de-tag suggested"><Sparkles size={14}/>{t('AI 照片分析','AI photo analysis')}</span>}
      {dish.textReview && <span className="de-tag suggested"><Sparkles size={14}/>{t('AI 文字分析','AI text analysis')}</span>}
    </div>
    <div className="de-grid">
      <div className="de-stack">
        <section className="panel de-card de-source">
          <h2><FileImage size={20}/>{t('菜品素材','Dish source')}</h2>
          <Capture t={t} initialMode={initialMode} kind="dish" value={{ ...dish.input, photo: dish.input.photo || dish.image, demo: dish.input.demo ?? dish.demo }}
            photoAction={aiEnabled ? <AnalyzePhoto {...{dish,t,onChange}}/> : undefined}
            textAction={aiEnabled ? <AnalyzeDishText {...{dish,t,onChange}}/> : undefined}
            hideSample={Boolean(dish.photoReview || dish.textReview)}
            onChange={input => {
              setWrongSample(false)
              setVoice(false)
              setApplied(false)
              onChange(replaceDishSource(dish, input))
            }}
            onDemo={replaceSample} />
          {wrongSample && <p role="alert" className="de-error">
            {t('此样例仅演示鲜虾肠粉。请新建菜品后试用，以免混入当前配方。',
              'This example is for shrimp rice rolls. Try it in a new dish to keep this recipe separate.')}
          </p>}
        </section>
        <section className="panel de-card de-guide">
          <div className="de-line">
            <h2><Sparkles size={20} />{t('核对助手','Review assistant')}</h2>
            <span className="de-count">{verified.length} / {facts.length}</span>
          </div>
          <div className="de-track" aria-hidden><span style={{width: (verified.length / facts.length * 100) + '%'}}/></div>
          {missingBasic ? <div className="ai-question" aria-live="polite">
            <p className="de-question">{t(missingBasic.zh,missingBasic.en)}</p>
            <button type="button" className="de-link" onClick={()=>focusEditor(missingBasic.field==='price'?'de-price':'de-zh')}>
              {missingBasic.field==='price' ? t('填写价格','Add price') : t('填写菜名','Add dish name')} →
            </button>
          </div> : dish.photoReview ? <PhotoQuestion {...{dish,t,onChange}} label={t(...fields[dish.photoReview.question.field])}
            focus={()=>focusEditor('fact-' + dish.photoReview!.question.field)} /> : <>
          <div aria-live="polite">
            {applied && <p className="de-notice">{t('已更新用油、酱料和过敏原建议，请逐项核对。','Review the updated suggestions for oil, sauces and allergens.')}</p>}
            <p className="de-question">{current
              ? conflicts.length ? t('新建议与原记录有差异，请核对', 'Resolve the conflicting entry for ') + t(...fields[current]) + t('。', '.')
                : suggestedQuestion && followUp ? t(followUp.zh,followUp.en) : t(...questions[current])
              : pending.length ? t('其余项目已留待核实。', 'The remaining items are set aside for review.')
                : t('本次配料与厨房信息已核对完毕。','You’ve reviewed the ingredient and kitchen information.')}</p>
          </div>
          {current && <div className="de-guide-actions">
            <button type="button" onClick={() => focusEditor('fact-' + current)}>
              {t('核对', 'Review ')}{t(...fields[current])}<ArrowRight size={15} />
            </button>
            {!conflicts.length && <button type="button" onClick={() => {
              setVoice(false)
              setSkipped([...skipped, current])
            }}>{t('稍后核实', 'Skip for now')}</button>}
          </div>}
          {!current && pending.length > 0 && <button type="button" className="de-link" onClick={() => setSkipped([])}>{t('继续核对','Continue review')}</button>}
          {current === 'cookingOil' && simulated && !applied && !conflicts.length && <>
            <button type="button" className="de-voice" aria-expanded={voice} onClick={() => setVoice(!voice)}>
              <Mic size={16}/>{voice ? t('收起语音示例','Hide voice reply') : t('试用语音回答','Try voice reply')}
            </button>
            {voice && <div className="de-transcript">
              <audio controls autoPlay src={media('/audio/oil-' + t('zh','en') + '.wav')} aria-label={t('示例回答','Sample reply')}/>
              <p>{t('“我们用花生油，酱汁里还有一点芝麻油。”','“We use peanut oil and a little sesame oil in the sauce.”')}</p>
              <button type="button" className="primary" onClick={() => {
                onChange(applyOilReply(dish, t))
                setVoice(false)
                setApplied(true)
                setSkipped([...skipped, 'cookingOil'])
              }}>{t('应用回答', 'Apply reply')}<ArrowRight size={15}/></button>
            </div>}
          </>}
          </>}
        </section>
      </div>
      <div className="de-stack">
        <section className="panel de-card de-basic">
          <h2><NotebookPen size={20}/>{t('菜品信息', 'Dish details')}</h2>
          {dish.textReview ? <p className="ai-summary">{t('请核对菜品信息和配料，已有内容已保留。','Review the dish and ingredients. Existing entries were preserved.')}</p>
            : dish.photoReview && <p className="ai-summary">{t('AI 建议可直接修改，请按本店售价填写价格。','Edit the AI suggestions and enter your own price.')}</p>}
          <div className="de-basics">
            <label className="field">{t('中文菜名', 'Chinese name')}
              <input id="de-zh" value={dish.nameZh} placeholder={hasDescription ? t('填写中文菜名','Chinese dish name') : '鲜虾肠粉'} onChange={e => update({nameZh:e.target.value})}/>
            </label>
            <label className="field">{t('英文菜名', 'English name')}
              <input id="de-en" value={dish.nameEn} placeholder={hasDescription ? t('如有，请填写英文菜名','English name, if available') : 'Shrimp Rice Rolls'} onChange={e => update({nameEn:e.target.value})}/>
            </label>
            <label className="field">{t('价格（元）', 'Price (CNY)')}
              <input id="de-price" inputMode="decimal" value={dish.price} placeholder={dish.photoReview || hasDescription ? t('请填写售价','Enter price') : '15.00'} onChange={e => update({price:e.target.value.normalize('NFKC').replace(/^¥\s*/, '').replace(/\s*元$/, '')})} />
            </label>
            <label className="field">{t('分类', 'Category')}
              <select value={dish.category} onChange={e => update({category:e.target.value as Category})}>
                {categories.map(c => <option key={c} value={c}>{category(c,t)}</option>)}
              </select>
            </label>
          </div>
          {duplicate && <p className="de-error" role="alert">{t('已有同名菜品，请修改名称或返回编辑原菜品。','This name is taken. Rename it or go back to edit the existing dish.')}</p>}
          {attempted && invalidName && <p className="de-error" role="alert">{t('至少填写一个菜名。','Enter at least one name.')}</p>}
          {attempted && invalidPrice && <p className="de-error" role="alert">{t('请填写非负价格，最多两位小数。','Enter a price of zero or more with up to two decimal places.')}</p>}
        </section>
        <section className="panel de-card de-details">
          <h2><Soup size={21}/>{t('成分与制作', 'Ingredients & preparation')}</h2>
          <p className="muted">{t('请向后厨核对每项信息。未确认的内容会保留原状态。', 'Check each entry with the kitchen. Saving keeps unverified details under review.')}</p>
          {facts.map(key => <DishFact key={key} field={key} t={t} detail={dish.details[key] ?? { value:'', status:'unknown' }}
            set={next => update({ details: { ...dish.details, [key]: next } })}/>)}
        </section>
        <footer className="de-save">
          {conflicts.length > 0 && <p className="de-error">{t('请解决冲突后再入库，或先保存草稿。','Resolve conflicts before saving to the menu, or keep a draft.')}</p>}
          <div>
            <button type="button" className="secondary" onClick={() => {
              if (!existing || dish.status === 'draft') update({})
              onClose()
            }}>{existing && dish.status === 'saved' ? t('返回','Back') : t('保存草稿','Save draft')}</button>
            <button type="button" className="primary" onClick={save}><ClipboardCheck size={18} />{t('确认入库','Save to menu')}</button>
          </div>
        </footer>
      </div>
    </div>
  </section>
}
