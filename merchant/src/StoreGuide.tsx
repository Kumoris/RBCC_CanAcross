import { aiEnabled } from './ai/enabled'
import { useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronLeft, CircleHelp, FilePenLine,
  Pencil, ShieldQuestion, Sparkles, Store as StoreIcon,
} from 'lucide-react'
import { Capture } from './Capture'
import type { Input, StoreProps } from './model'
import { AnalysisButton, useAnalysis } from './ai/Analysis'
import { parseStore, storePath } from './ai/importAnalysis'
import { GuideChat } from './ai/GuideChat'
import {
  agentContext, agentPath, agentPlan, applyMaterial, applyTurn, parseAgentReply, session, skipQuestion, storeKeys,
} from './ai/storeAgent'
import {
  canLoadExample, captureStore, confirmStore, hasName, isStorefrontSample, mergeStore, missingFields, nextGuideStep,
  reviewStep, sampleStore, sections, setStoreField, suggested, validSpend,
  type StoreField,
} from './storeFlow'
import './guide.css'

export function StoreGuide({ t, store, initialMode, onChange, onSave, onClose }: StoreProps) {
  const [fromReview, setFromReview] = useState(false)
  const [replacement, setReplacement] = useState<Input>()
  const [answering, setAnswering] = useState<StoreField>()
  const form = useRef<HTMLElement>(null)
  const conversation = useRef<HTMLDivElement>(null)
  const step = store.step
  const isReview = step === reviewStep
  const demo = store.input.demo
  const storefront = demo && isStorefrontSample(store.input)
  const guide = store.guide
  const agent = session(store)
  const guided = aiEnabled && !demo &&
    (store.agent?.active ?? ((!initialMode || initialMode==='photo') && !isReview && (step===0 || !!guide)))
  const live = guided && !isReview
  const plan = agentPlan(store)
  const chat = useAnalysis(t,agentPath,parseAgentReply,(result,source)=>{
    if (!live || source.text!==agent.draft) return
    setFromReview(false)
    setReplacement(undefined)
    onChange(applyTurn(store,result))
  })
  const ai = useAnalysis(t,storePath,parseStore,(result,source)=>{
    if (demo || (source.photo && source.photo !== store.input.photo) || (source.text && source.text !== store.input.text)) return
    setReplacement(undefined)
    setFromReview(false)
    setAnswering(undefined)
    if (guided) {
      onChange(applyMaterial(store,result,source.photo?'photo':'text'))
      showConversation()
    } else {
      onChange(mergeStore(store,result))
      focusForm()
    }
  })
  const busy = chat.loading || ai.loading
  function stop() {
    ai.cancel()
    chat.cancel()
  }
  const conflicts = sections.flat().filter(key=>guide?.conflicts[key])
  const suggestions = sections.flat().filter(key=>guide?.fields[key])
  const needs = missingFields(store,step)
  const currentSection:readonly StoreField[] = isReview ? [] : sections[step]
  const inConflict = currentSection.find(key=>guide?.conflicts[key])
  const target = answering && currentSection.includes(answering) ? answering : needs[0]
  const prompt = guide?.questions.find(q=>q.field===target)
  const nextStep = guide ? nextGuideStep(store,step+1) : step+1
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
  const isSuggestion = (key: StoreField) => suggested(store,key) || Boolean(guide?.fields[key])
  function question() {
    if (!guide || isReview) return questions[step]
    if (inConflict) return t('请核对两份不同的'+labels[inConflict], 'Check the conflicting '+labels[inConflict].toLowerCase())
    if (prompt) return t(prompt.questionZh,prompt.questionEn)
    if (target) return t('请补充'+labels[target], 'Please add '+labels[target].toLowerCase())
    return t('请核对'+titles[step]+'信息','Check your '+titles[step].toLowerCase()+' details')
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
    stop()
    setFromReview(edit)
    setAnswering(undefined)
    onChange({ ...store, step: target })
    focusForm()
  }
  function showConversation() {
    requestAnimationFrame(()=>{
      const el = conversation.current?.querySelector('.sa-chat')
      if (el && el.getBoundingClientRect().top<0) el.scrollIntoView({block:'start'})
    })
  }
  function locate(key:StoreField) {
    const id = sections.findIndex(keys=>keys.some(k=>k===key))
    if (isReview) go(id,true)
    requestAnimationFrame(()=>{
      const node=document.getElementById('sg-'+key)
      node?.focus({preventScroll:true})
      node?.scrollIntoView({block:'center',behavior:'smooth'})
    })
  }
  function switchMode(active:boolean) {
    if (active && demo && !window.confirm(t(
      '切换到 AI 对话将移除示例素材和未确认的示例建议，保留您填写的内容。继续吗？',
      'Switch to AI chat and remove the sample material and unconfirmed suggestions? Your edits will stay.'
    ))) return
    stop()
    setFromReview(false)
    setAnswering(undefined)
    setReplacement(undefined)
    const base = demo ? captureStore(store,{}) : store
    const next = {...base,agent:{...agent,active}}
    const planned = agentPlan(next).step
    onChange({...next, step:active ? (planned===reviewStep?0:planned) : step})
    if (active) showConversation()
  }
  function changeField(key:StoreField, value:string) {
    if (busy) stop()
    const next = setStoreField(store,key,value)
    if (live) {
      next.agent = next.agent ?? agent
      const planned = agentPlan(next).step
      if (planned!==reviewStep) next.step=planned
    }
    onChange(next)
  }
  function load(input: Input) {
    stop()
    setReplacement(undefined)
    setFromReview(false)
    onChange(sampleStore(input, t))
    focusForm()
  }
  function capture(input: Input) {
    stop()
    setReplacement(undefined)
    onChange(captureStore(store,input))
  }
  function field(key: StoreField) {
    const alternative = guide?.conflicts[key]
    const props = {
      id: 'sg-' + key,
      value: currentText(key),
      placeholder: hints[key],
      onFocus: () => { if (!guided && guide && !store[key]) setAnswering(key) },
      onBlur: () => setAnswering(undefined),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => changeField(key,e.target.value),
    }
    const isMultiline = ['hours', 'kitchen', 'evidence'].includes(key)
    return (
      <div key={key} className="field sg-field" data-field={key}
        data-current={live && (plan.conflict ?? plan.question?.field)===key || undefined}
        data-updated={live && isSuggestion(key) && agent.turns.at(-1)?.updated.includes(key) || undefined}>
        <div className="sg-label">
          <label htmlFor={props.id}>{labels[key]}</label>
          {alternative ? <span className="sg-badge pending">{t('信息冲突','Conflict')}</span>
            : (key==='certification'||key==='evidence') && store[key].trim() ? <span className="sg-badge pending">{unknown}</span>
            : isSuggestion(key) ? <span className="sg-badge"><Sparkles size={12}/>{suggestion}</span>
            : live && agent.skipped.includes(key) ? <span className="sg-badge pending">{t('稍后补充','Deferred')}</span>
            : live && store[key].trim() && <span className="sa-manual"><Check size={13}/>{t('已填写','Entered')}</span>}
        </div>
        {isMultiline ? <textarea rows={live ? 2 : key === 'hours' ? 3 : 2} {...props}/> :
          <input type={key === 'phone' ? 'tel' : 'text'}
            {...(key === 'spend' ? { 'aria-invalid': !amountOk, inputMode: 'decimal' as const } : {})}
            {...props}/>}
        {key === 'spend' && !amountOk && <small role="alert">{amountError}</small>}
        {alternative && <div className="sg-warn sg-conflict">
          <p>{t('AI 识别到不同的内容','Different AI reading')} · {alternative}</p>
          <div>
            <button type="button" className="secondary" onClick={()=>changeField(key,store[key])}>{t('保留原值','Keep current')}</button>
            <button type="button" className="primary" onClick={()=>changeField(key,alternative)}>{t('采用建议','Use suggestion')}</button>
          </div>
        </div>}
      </div>
    )
  }

  return (
    <div className="sg-page">
      <button className="back" onClick={onClose}><ArrowLeft size={17}/>{t('返回', 'Back')}</button>
      <div className="sg-title">
        <h1>{t('完善门店信息', 'Set up your store')}</h1>
        {aiEnabled && <div className="sa-toggle" role="group" aria-label={t('录入方式','Entry mode')}>
          <button type="button" aria-pressed={guided} onClick={()=>{if(!guided)switchMode(true)}}>
            <Sparkles size={16}/>{t('AI 对话引导','AI chat')}</button>
          <button type="button" aria-pressed={!guided} onClick={()=>{if(guided)switchMode(false)}}>
            <FilePenLine size={16}/>{t('分步填写','Step-by-step form')}</button>
        </div>}
        <button className="secondary" onClick={onClose}><FilePenLine size={16}/>{t('暂存并退出', 'Save & exit')}</button>
      </div>
      <div className={'sg-grid'+(guided?' sa-grid':'')}>
        <div className="sa-side" ref={conversation}>
          {guided && <GuideChat {...{store,t,labels}} loading={chat.loading} reading={ai.loading} error={chat.error}
            onDraft={draft=>{
              if (chat.error) chat.cancel()
              onChange({...store,agent:{...agent,draft}})
            }}
            onSend={()=>{
              if (!busy && !plan.conflict && !isReview) {
                setReplacement(undefined)
                chat.run({text:agent.draft,context:agentContext(store,t)})
              }
            }}
            onSkip={()=>{stop();onChange(skipQuestion(store))}} onStop={stop}
            onResume={()=>switchMode(true)} onLocate={locate}/>}
        {(!guided || !isReview) && <aside className="panel sg-source">
          <h2><StoreIcon size={20}/>{t('门店素材', 'Store source')}</h2>
          <fieldset disabled={guided && (!!plan.conflict || chat.loading)}>
          <Capture t={t} kind="store" value={store.input} initialMode={initialMode} onChange={capture}
            onModeChange={stop}
            photoAction={aiEnabled && (!guided || store.input.photo) && <AnalysisButton t={t} ai={ai} source={{photo:store.input.photo}}
              label={t('AI 识别门店资料','Read store details')} working={t('AI 正在整理门店资料…','Reading store details…')}
              help={t('可上传门头、营业时间告示或名片。点击识别后只发送本图至云端 AI。','Use a storefront, hours sign or business card. Only this photo is sent to cloud AI when you click Read.')}/>}
            textAction={aiEnabled && <AnalysisButton t={t} ai={ai} source={{text:store.input.text}}
              label={t('AI 提取门店资料','Extract store details')} working={t('AI 正在整理门店资料…','Reading store details…')}
              help={t('点击提取后，仅将本段文字发送至云端 AI。','Only this text is sent to cloud AI when you click Extract.')}/>}
            onDemo={input => {stop(); canLoadExample(store) ? load(input) : setReplacement(input)}}/>
          </fieldset>
          {replacement && <div className="sg-warn" role="alert">
            <p>{t('载入示例将替换当前门店资料和素材，是否继续？', 'Replace your current store details and source with the example?')}</p>
            <div>
              <button className="secondary" onClick={() => setReplacement(undefined)}>{t('取消', 'Cancel')}</button>
              <button className="primary" onClick={() => load(replacement)}>{t('载入示例', 'Load example')}</button>
            </div>
          </div>}
          {!guided && <div className="sg-tip">
            <CircleHelp size={17}/>
            <span>{demo
              ? t('正在使用模拟资料。切换到手动录入时，会清除示例建议并保留您的修改。', 'Demo data in use. Switching to manual input clears sample suggestions and keeps your edits.')
              : aiEnabled ? t('AI 帮您填写草稿。已有内容与新建议不同时，由您选择保留哪一项。','AI fills in a draft. You decide which value to keep if a suggestion differs.')
              : t('您可以直接填表，或参考自己上传的资料手动补录。', 'Fill out the form directly, or use your own materials as a reference.')}</span>
          </div>}
        </aside>}
        </div>
        <section ref={form} tabIndex={-1} className="panel sg-form" aria-label={t('门店引导', 'Store setup')}>
          {live && <div className={'sa-draft-title'+(guide?' sg-summary':'')}>
            <div><h2>{t('门店草稿','Store draft')}</h2>
              <span aria-live="polite">{t('已填 ','Filled ')}{storeKeys.filter(k=>store[k].trim()).length}/{storeKeys.length}</span>
            </div>
            <button type="button" disabled={busy} onClick={()=>go(reviewStep)}>{t('核对全部','Review all')}<ArrowRight size={15}/></button>
          </div>}
          <nav className="sg-steps" aria-label={t('填写步骤', 'Setup steps')}>
            {titles.map((title, index) => {
              const ready = index < reviewStep && (guide || guided ? !missingFields(store,index).length && !sections[index].some(k=>guide?.conflicts[k]) : sections[index].every(k => store[k].trim()))
              const done = ready && (live || index < step)
              return <button key={index} disabled={busy} onClick={() => live && index<reviewStep ? locate(sections[index][0]) : go(index)}
                aria-current={(live?plan.step:step) === index ? 'step' : undefined} className={done ? 'done' : ''}>
                <span>{done ? <Check size={15}/> : index + 1}</span>
                {title}
              </button>
            })}
          </nav>
          {live ? <>
            <div className="sa-fields">{storeKeys.map(field)}</div>
            <div className="sg-tip sa-tip"><ShieldQuestion size={16}/>
              <span>{t('您可以直接修改草稿。饮食认证和凭据需另行核实。','Edit any field here. Certifications and evidence need separate verification.')}</span>
            </div>
            <div className="sg-actions">
              <button className="primary" disabled={busy} onClick={()=>go(reviewStep)}>
                {t('核对门店资料','Review store details')}<ArrowRight size={17}/>
              </button>
            </div>
          </> : <>
          {guide && !isReview && <div className="sg-summary">
            <div><strong><Sparkles size={16}/>{t('AI 整理结果','AI suggestions')}</strong>
              <button type="button" onClick={()=>go(reviewStep)}>{t('核对全部','Review all')} <ArrowRight size={15}/></button>
            </div>
            {suggestions.length > 0 && <dl>{suggestions.map(key=><div key={key}>
              <dt>{labels[key]}</dt><dd>{store[key]}</dd>
            </div>)}</dl>}
            {conflicts.length > 0 && <p>{t('有 '+conflicts.length+' 项与现有内容不同，请核对。',conflicts.length+' entries differ from existing details. Please review.')}</p>}
          </div>}
          {!guided && <div className="sg-question" aria-live="polite">
            <div className="sg-spark">{demo || guide ? <Sparkles size={22}/> : <FilePenLine size={21}/>}</div>
            <div>
              <div className="sg-mode">{demo ? t('AI 模拟引导', 'Simulated AI guide') : guide ? t('AI 商户引导','AI store guide') : t('手动录入', 'Manual entry')} · {step+1}/{titles.length}</div>
              <h2>{question()}</h2>
              <p>{notes[step]}</p>
            </div>
          </div>}
          {guided && isReview && <h2 className="sa-review-title">{t('核对门店资料','Review store details')}</h2>}
          {!isReview ? <div className="sg-fields">
            {sections[step].map(field)}
            {step === 3 && <div className="sg-options">
              <button onClick={() => onChange(setStoreField(store,'hours',t('每天 07:00–21:00', 'Daily 07:00–21:00')))}>
                {t('每天 07:00–21:00', 'Daily 07:00–21:00')}
              </button>
              <button onClick={() => onChange(setStoreField(store,'hours',t('周一至周五 07:00–21:00，周末休息', 'Mon–Fri 07:00–21:00, closed weekends')))}>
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
                  {isSuggestion(key) && <span className="sg-badge">{suggestion}</span>}
                  {guide?.conflicts[key] && <button className="sg-badge pending" onClick={()=>go(i,true)}>{t('信息冲突 · 去核对','Resolve conflict')}</button>}
                </dd>
              </div>)}</dl>
              <button className="sg-edit" onClick={() => guided ? locate(keys[0]) : go(i, true)} aria-label={t('修改', 'Edit ') + titles[i]}>
                <Pencil size={16}/>
              </button>
            </div>)}
            {!hasName(store) && <p role="alert">{t('请先填写中文或英文店名。', 'Add a Chinese or English name before saving.')}</p>}
            {!amountOk && <p role="alert">{amountError}</p>}
            {!!conflicts.length && <p role="alert">{t('请先处理标记为信息冲突的字段。','Resolve the highlighted conflicts before saving.')}</p>}
          </div>}
          <div className="sg-actions">
            {step > 0 && <button className="ghost" onClick={() => go(step-1)}><ChevronLeft size={17}/>{t('上一步', 'Back')}</button>}
            {!isReview && !fromReview && <button className="sg-skip" onClick={() => go(nextStep)}>{t('跳过', 'Skip')}</button>}
            {isReview
              ? <button className="primary" disabled={busy || !hasName(store) || !amountOk || !!conflicts.length} onClick={() => {
                  if (agent.draft.trim() && !window.confirm(t('还有未发送的回答。放弃这段文字并保存当前资料？','Discard the unsent reply and save the current details?'))) return
                  onSave(confirmStore(store))
                }}>
                  <CheckCircle2 size={17}/>{t('确认保存', 'Confirm & save')}
                </button>
              : <button className="primary" onClick={() => go(fromReview ? reviewStep : nextStep)}>
                  {fromReview ? t('返回核对', 'Review') : guide && nextStep===reviewStep ? t('核对资料','Review details') : t('下一步', 'Next')}<ArrowRight size={17}/>
                </button>}
          </div>
          </>}
        </section>
      </div>
    </div>
  )
}
