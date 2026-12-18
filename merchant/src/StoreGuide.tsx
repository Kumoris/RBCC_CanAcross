import { useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronLeft, CircleHelp, FilePenLine,
  Pencil, ShieldQuestion, Sparkles, Store as StoreIcon,
} from 'lucide-react'
import { Capture } from './Capture'
import type { Input, Store, StoreProps } from './model'
import {
  canLoadExample, confirmStore, hasName, isStorefrontSample, reviewStep, sampleStore, sections, suggested, validSpend,
  type StoreField,
} from './storeFlow'
import './guide.css'

export function StoreGuide({ t, store, initialMode, onChange, onSave, onClose }: StoreProps) {
  const [fromReview, setFromReview] = useState(false)
  const [replacement, setReplacement] = useState<Input>()
  const form = useRef<HTMLElement>(null)
  const step = store.step
  const isReview = step === reviewStep
  const demo = store.input.demo
  const storefront = demo && isStorefrontSample(store.input)
  const amountOk = validSpend(store.spend)
  const amountError = t('人均消费请填写非负金额，最多两位小数。', 'Use a non-negative amount with up to two decimal places.')
  const sample = sampleStore(store.input, t)
  const titles = [
    t('店名', 'Name'), t('地址', 'Location'), t('菜系', 'Cuisine'),
    t('营业', 'Hours'), t('厨房', 'Kitchen'), t('核对', 'Review'),
  ]
  const labels: Record<StoreField, string> = {
    nameZh: t('中文店名', 'Chinese name'),
    nameEn: t('英文店名', 'English name'),
    address: t('门店地址', 'Street address'),
    phone: t('联系电话', 'Phone number'),
    cuisine: t('菜系与招牌菜', 'Cuisine and specialties'),
    spend: t('人均消费（元）', 'Average spend per guest (CNY)'),
    hours: t('营业时间', 'Opening hours'),
    kitchen: t('后厨操作', 'Kitchen practices'),
    certification: t('饮食认证', 'Dietary certification'),
    evidence: t('认证凭据', 'Supporting evidence'),
  }
  const hints: Record<StoreField, string> = {
    nameZh: t('填写招牌上的中文店名', 'Chinese name on the sign'),
    nameEn: t('如有，请填写英文店名', 'English name, if available'),
    address: t('城市、区、街道及门牌号', 'City, district, street and number'),
    phone: t('区号及电话号码', 'Area code and number'),
    cuisine: t('例如 粤菜、广式早茶、虾饺', 'e.g. Cantonese, dim sum, shrimp dumplings'),
    spend: t('请填写人均消费', 'Enter the average per guest'),
    hours: t('工作日、周末的营业时间和休息日', 'Weekday and weekend hours, days closed'),
    kitchen: t('请说明是否共用备餐区、厨具和油锅', 'Describe shared prep areas, utensils and fryers'),
    certification: t('如有，请填写认证名称', 'Certification name, if applicable'),
    evidence: t('签发机构、证书编号、适用分店和有效期', 'Issuer, reference, branch and expiry date'),
  }
  const questions = [
    storefront ? t('招牌上的中英文店名对吗？', 'Do both names match the sign?') : t('客人怎么称呼您的餐厅？', 'What do guests call your restaurant?'),
    storefront ? t('这家分店的详细地址是什么？', 'What is the full address of this branch?') : t('客人如何找到这家分店？', 'How can guests find this branch?'),
    storefront ? t('客人平均每位消费多少元？', 'How much does a guest typically spend?') : t('您最想推荐哪些招牌菜？', 'Which dishes are you known for?'),
    t('周末也按这个时间营业吗？', 'Do you keep the same hours on weekends?'),
    t('后厨有哪些需要提醒客人的地方？', 'What should guests know about your kitchen?'),
    t('最后，请核对您的门店资料', 'Let’s review your store details'),
  ]
  const notes = [
    storefront
      ? t('根据门头招牌和营业时间牌，已预填店名、主营品类和营业时间。', 'The storefront signs show both names, specialties and opening hours. Check the suggested names below.')
      : demo
      ? t('已从示例整理出店名、所在区、菜系、营业时间和人均消费。请逐项核对。', 'The sample provided names, district, cuisine, hours and spend. Check each suggestion as you go.')
      : t('先填门头上的名称。英文店名可以稍后补充。', 'Start with your storefront name. You can add an English name later.'),
    storefront
      ? t('照片里没有地址和电话，请补充街道、门牌号和联系电话。', 'The photo shows no address or phone number. Add the street, building number and phone.')
      : suggested(store, 'address')
      ? t('示例只提到荔湾区。请补充街道、门牌号和联系电话。', 'The sample only mentions Liwan District. Please add a street, building number and phone.')
      : t('请使用本分店的地址和联系电话，方便客人核对。', 'Use the address and phone number for this branch.'),
    storefront
      ? t('招牌上写着「广式早茶 · 点心 · 肠粉」。请核对品类，再补充人均消费。', 'The sign lists Cantonese morning tea, dim sum and rice rolls. Check the specialties and add the average spend.')
      : t('介绍常做的菜式和人均消费，方便客人了解您的菜单。', 'Share a few specialties and a typical price per guest.'),
    storefront
      ? t('门口的营业时间牌写着 07:00–21:00。请确认营业日和休息日。', 'The hours sign reads 07:00–21:00. Please confirm which days you open.')
      : t('请说明营业日和时段。遇到午休、周末或假日调整也可以补充。', 'Include opening days, breaks and any weekend or holiday changes.'),
    t('不确定的项目请先留空，向后厨核实后再补充。菜品配方不能证明门店认证。', 'Leave uncertain details blank until you check with the kitchen. Recipes cannot verify a store certification.'),
    t('您可以修改任意一项。留空的项目和认证凭据会保留为待核实。', 'Edit any entry below. Missing information and certification claims stay unverified.'),
  ]
  const unknown = t('待核实', 'To confirm')
  const suggestion = t('AI 建议', 'AI suggestion')
  const currentText = (key: StoreField) => suggested(store, key) ? sample[key] : store[key]

  function update(patch: Partial<Store>) {
    onChange({ ...store, ...patch, confirmed: false })
  }
  function focusForm() {
    requestAnimationFrame(() => {
      const node = form.current
      if (!node) return
      node.focus({ preventScroll: true })
      if (node.getBoundingClientRect().top < 72 || window.innerWidth < 900) {
        node.scrollIntoView({ block: 'start' })
      }
    })
  }
  function go(target: number, edit = false) {
    setFromReview(edit)
    onChange({ ...store, step: target })
    focusForm()
  }
  function load(input: Input) {
    setReplacement(undefined)
    setFromReview(false)
    onChange(sampleStore(input, t))
    focusForm()
  }
  function capture(input: Input) {
    setReplacement(undefined)
    if (!demo || input.demo) {
      update({ input })
      return
    }
    // A real photo or recording cannot inherit suggestions from a different store.
    const next = { ...store, input, confirmed: false }
    for (const key of sections.flat()) {
      if (suggested(store, key)) next[key] = ''
    }
    onChange(next)
  }
  function field(key: StoreField) {
    const props = {
      id: 'sg-' + key,
      value: currentText(key),
      placeholder: hints[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update({ [key]: e.target.value }),
    }
    const isMultiline = ['hours', 'kitchen', 'evidence'].includes(key)
    return (
      <div key={key} className="field sg-field">
        <div className="sg-label">
          <label htmlFor={props.id}>{labels[key]}</label>
          {suggested(store, key) && <span className="sg-badge"><Sparkles size={12}/>{suggestion}</span>}
          {key === 'certification' && store.certification.trim() && <span className="sg-badge pending">{unknown}</span>}
        </div>
        {isMultiline ? <textarea rows={key === 'hours' ? 3 : 2} {...props}/> :
          <input type={key === 'phone' ? 'tel' : 'text'}
            {...(key === 'spend' ? { 'aria-invalid': !amountOk, inputMode: 'decimal' as const } : {})}
            {...props}/>}
        {key === 'spend' && !amountOk && <small role="alert">{amountError}</small>}
      </div>
    )
  }

  return (
    <div className="sg-page">
      <button className="back" onClick={onClose}><ArrowLeft size={17}/>{t('返回', 'Back')}</button>
      <div className="sg-title">
        <h1>{t('完善门店信息', 'Set up your store')}</h1>
        <button className="secondary" onClick={onClose}><FilePenLine size={16}/>{t('暂存并退出', 'Save & exit')}</button>
      </div>
      <div className="sg-grid">
        <aside className="panel sg-source">
          <h2><StoreIcon size={20}/>{t('门店素材', 'Store source')}</h2>
          <Capture t={t} kind="store" value={store.input} initialMode={initialMode} onChange={capture}
            onDemo={input => canLoadExample(store) ? load(input) : setReplacement(input)}/>
          {replacement && <div className="sg-warn" role="alert">
            <p>{t('载入示例将替换当前门店资料和素材，是否继续？', 'Replace your current store details and source with the example?')}</p>
            <div>
              <button className="secondary" onClick={() => setReplacement(undefined)}>{t('取消', 'Cancel')}</button>
              <button className="primary" onClick={() => load(replacement)}>{t('载入示例', 'Load example')}</button>
            </div>
          </div>}
          <div className="sg-tip">
            <CircleHelp size={17}/>
            <span>{demo
              ? t('正在使用模拟资料。切换到手动录入时，会清除示例建议并保留您的修改。', 'Demo data in use. Switching to manual input clears sample suggestions and keeps your edits.')
              : t('您可以直接填表，或参考自己上传的资料手动补录。', 'Fill out the form directly, or use your own materials as a reference.')}</span>
          </div>
        </aside>
        <section ref={form} tabIndex={-1} className="panel sg-form" aria-label={t('门店引导', 'Store setup')}>
          <nav className="sg-steps" aria-label={t('填写步骤', 'Setup steps')}>
            {titles.map((title, index) => {
              const ready = index < reviewStep && sections[index].every(k => store[k].trim())
              return <button key={index} onClick={() => go(index)} aria-current={step === index ? 'step' : undefined}
                className={ready && index < step ? 'done' : ''}>
                <span>{ready && index < step ? <Check size={15}/> : index + 1}</span>
                {title}
              </button>
            })}
          </nav>
          <div className="sg-question" aria-live="polite">
            <div className="sg-spark">{demo ? <Sparkles size={22}/> : <FilePenLine size={21}/>}</div>
            <div>
              <div className="sg-mode">{demo ? t('AI 模拟引导', 'Simulated AI guide') : t('手动录入', 'Manual entry')} · {step+1}/{titles.length}</div>
              <h2>{questions[step]}</h2>
              <p>{notes[step]}</p>
            </div>
          </div>
          {!isReview ? <div className="sg-fields">
            {sections[step].map(field)}
            {step === 3 && <div className="sg-options">
              <button onClick={() => update({hours:t('每天 07:00–21:00', 'Daily 07:00–21:00')})}>
                {t('每天 07:00–21:00', 'Daily 07:00–21:00')}
              </button>
              <button onClick={() => update({hours:t('周一至周五 07:00–21:00，周末休息', 'Mon–Fri 07:00–21:00, closed weekends')})}>
                {t('仅工作日 07:00–21:00', 'Weekdays only 07:00–21:00')}
              </button>
            </div>}
            {step === 4 && <div className="sg-tip">
              <ShieldQuestion size={18}/>
              <span>{store.certification.trim() && !store.evidence.trim()
                ? t('您填写了认证名称，请补充凭据供后续核实。', 'You entered a certification. Please add evidence for later review.')
                : t('这里只记录商家提供的资料。所有认证均需另行核实。', 'All certification claims require separate verification.')}</span>
            </div>}
          </div> : <div className="sg-review">
            {sections.map((keys, i) => <div key={i} className="sg-review-row">
              <dl>{keys.map(key => <div key={key}>
                <dt>{labels[key]}</dt>
                <dd>{currentText(key).trim() || <span className="muted">{unknown}</span>}
                  {store[key].trim() && (key === 'certification' || key === 'evidence') &&
                    <span className="sg-badge pending">{unknown}</span>}
                  {suggested(store,key) && <span className="sg-badge">{suggestion}</span>}
                </dd>
              </div>)}</dl>
              <button className="sg-edit" onClick={() => go(i, true)} aria-label={t('修改', 'Edit ') + titles[i]}>
                <Pencil size={16}/>
              </button>
            </div>)}
            {!hasName(store) && <p role="alert">{t('请先填写中文或英文店名。', 'Add a Chinese or English name before saving.')}</p>}
            {!amountOk && <p role="alert">{amountError}</p>}
          </div>}
          <div className="sg-actions">
            {step > 0 && <button className="ghost" onClick={() => go(step-1)}><ChevronLeft size={17}/>{t('上一步', 'Back')}</button>}
            {!isReview && !fromReview && <button className="sg-skip" onClick={() => go(step+1)}>{t('跳过', 'Skip')}</button>}
            {isReview
              ? <button className="primary" disabled={!hasName(store) || !amountOk} onClick={() => onSave(confirmStore(store))}>
                  <CheckCircle2 size={17}/>{t('确认保存', 'Confirm & save')}
                </button>
              : <button className="primary" onClick={() => go(fromReview ? reviewStep : step+1)}>
                  {fromReview ? t('返回核对', 'Review') : t('下一步', 'Next')}<ArrowRight size={17}/>
                </button>}
          </div>
        </section>
      </div>
    </div>
  )
}
