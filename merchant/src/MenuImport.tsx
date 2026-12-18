import { aiEnabled } from './ai/enabled'
import {media} from './media'
import { useRef, useState } from 'react'
import { ArrowLeft, Check, ClipboardList, FileText, Info, ListPlus, Plus, Sparkles, Trash2, TriangleAlert, Utensils } from 'lucide-react'
import { Capture } from './Capture'
import { AnalysisButton, useAnalysis } from './ai/Analysis'
import { addMenuAnalysis, menuPath, parseMenu } from './ai/importAnalysis'
import { blankDish, categories, category } from './model'
import type { Category, Dish, ImportProps, ImportRow, Input } from './model'
import { appendDishes, reviewBatch, sampleDishes, selectValid, typedDishes } from './menuRows'
import './import.css'

export function MenuImport({ t, batch, dishes, onChange, onImport, onClose, initialMode }: ImportProps) {
  const { rows, input } = batch
  const { issues, blocked, saved, remaining } = reviewBatch(batch, dishes)
  const picked = rows.filter(row => row.selected).length
  const demo = rows.some(row => row.dish.demo)
  const review = useRef<HTMLElement>(null)
  const [undo, setUndo] = useState<{index: number; row: ImportRow}>()
  const [split, setSplit] = useState('')
  const ai = useAnalysis(t,menuPath,parseMenu,(result,source)=>{
    if (input.photo !== source.photo || input.demo || batch.parsed) return
    onChange(addMenuAnalysis(batch,result,dishes))
    showReview()
  })
  const fromPhoto = rows.filter(row=>row.fromPhoto).length
  const needsReview = issues.filter(Boolean).length
  const warning = {
    existing: t('信息冲突 · 菜单或草稿中已有同名菜品', 'Conflict · Already on your menu or in drafts'),
    repeated: t('信息冲突 · 与选中菜品重名', 'Conflict · Duplicate of a selected dish'),
    name: t('请填写至少一个菜名', 'Enter at least one name'),
    price: t('待核实 · 请填写有效价格', 'To verify · Enter a valid price'),
  }
  const changeRows = (next: ImportRow[]) => onChange({ ...batch, rows: next })
  const edit = (i: number, patch: Partial<ImportRow>) =>
    changeRows(rows.map((row, index) => i === index ? {...row, ...patch} : row))
  const update = (i: number, patch: Partial<Dish>) => edit(i, { dish: { ...rows[i].dish, ...patch } })
  function remove(i: number) {
    setUndo({index: i, row: rows[i]})
    changeRows(rows.filter((_,index) => i !== index))
  }
  function restore() {
    if (!undo) return
    const next = [...rows]
    next.splice(undo.index, 0, undo.row)
    changeRows(next)
    setUndo(undefined)
  }
  function add() {
    const dish = blankDish()
    changeRows([...rows, { dish, selected: true }])
    requestAnimationFrame(() => document.getElementById('name-' + dish.id)?.focus())
  }
  function showReview() {
    setUndo(undefined)
    requestAnimationFrame(() => {
      if (review.current && review.current.getBoundingClientRect().top > window.innerHeight / 2)
        review.current.scrollIntoView({block:'start'})
    })
  }
  function capture(next:Input, analyze = false) {
    const changed = next.photo !== input.photo
    const replacesRows = demo || (changed && batch.parsed)
    if (replacesRows && rows.length && !window.confirm(t(
      '更换原件会清空本批待核对的菜品。已入库菜品不受影响，继续吗？',
      'Changing the source clears the current review list. Saved dishes are kept. Continue?'))) return
    ai.cancel()
    setSplit('')
    setUndo(undefined)
    onChange({input:next,rows:replacesRows?[]:rows,parsed:changed?false:batch.parsed})
    if (analyze && next.photo && !next.demo && (changed || !batch.parsed)) ai.run({photo:next.photo})
  }
  function sample(source: Input) {
    if (!demo && (rows.length || input.photo || input.audio || input.text?.trim()) && !window.confirm(t(
      '载入样例会替换当前素材和待核对列表。已入库菜品不受影响，继续吗？',
      'Replace your source and review list with the sample? Saved dishes are kept.'))) return
    ai.cancel()
    const keep = demo ? rows : []
    const incoming = sampleDishes().filter(dish => !keep.some(row => row.dish.demo && row.dish.image === dish.image))
    onChange({input:source,rows:appendDishes(keep,incoming,dishes)})
    showReview()
  }
  function chooseAll() {
    if (picked) changeRows(rows.map(row => ({...row, selected:false})))
    else changeRows(selectValid(rows,dishes))
  }
  return <div className="mi">
    <button className="back" onClick={onClose}><ArrowLeft size={17}/>{t('返回','Back')}</button>
    <h1>{t('导入菜单','Import menu')}</h1>
    <p className="muted mi-intro">{t('对照原菜单核对菜名和价格，确认后再加入本店菜单。', 'Check each name and price against the original before adding dishes to your menu.')}</p>
    <div className="mi-layout">
      <section className={'panel mi-source'+(fromPhoto?' mi-with-photo':'')}>
        <h2><FileText size={21}/>{t('菜单原件','Menu source')}</h2>
        <Capture t={t} kind="menu" value={input} initialMode={initialMode}
          onChange={capture} onModeChange={ai.cancel} onDemo={sample}
          photoAction={aiEnabled && (batch.parsed ?
            <p role="status" className="ai-done"><Check size={16}/>{t('识别完成，可放大原图逐项核对。','Menu scanned. Zoom in to check the original.')}</p>
            : input.photo ?
              <AnalysisButton ai={ai} source={{photo:input.photo}} t={t}
                label={t('AI 解析菜单','Read menu with AI')} working={t('AI 正在识别菜名和价格…','Reading names and prices…')}
                help={ai.loading ? t('菜单较长时可能需要一些时间。','Large menus can take a moment.') :
                  t('点击解析会将这张菜单照片发送至云端 AI。','Click to send this photo to cloud AI for menu recognition.')}/>
              : <p className="cap-help">{t('只想手动录入？选择「仅本机选图」，照片不会上传。','For manual entry, choose Local photo only. The image stays on this device.')}</p>)}/>
        {!input.demo && input.text?.trim() && <div className="mi-split">
          <p className="muted">{t('每行一道菜，价格放在最后。例：蛋挞 | Egg Tart | 8','One dish per line, price last. Try 蛋挞 | Egg Tart | 8')}</p>
          <button type="button" className="secondary" disabled={split === input.text && !!rows.length}
            onClick={() => { onChange({...batch,rows:appendDishes(rows,typedDishes(input.text!),dishes)}); showReview(); setSplit(input.text!) }}>
            <ListPlus size={17}/>{split === input.text && rows.length ? t('已按行拆分','Lines added') : t('按行拆分文字','Split text into dishes')}
          </button>
        </div>}
      </section>
      <section ref={review} className="panel mi-review">
        <div className="mi-toolbar">
          <h2><ClipboardList size={21}/>{t('核对菜品','Review dishes')}{!!rows.length && <span>{rows.length}</span>}</h2>
          <button className="ghost" onClick={add}><Plus size={17}/>{t('添加一行','Add row')}</button>
        </div>
        {undo && <div className="mi-undo" role="status">{t('已移除一行','Row removed')}<button onClick={restore}>{t('撤销','Undo')}</button></div>}
        {!rows.length ? <div className="mi-empty">
          <div className="mi-empty-icon"><ClipboardList size={36} strokeWidth={1.5}/><Sparkles size={22} /></div>
          <h3 aria-live="polite">{ai.loading ? t('正在整理菜单…','Reading your menu…') : t('还没有待核对的菜品','No dishes to review yet')}</h3>
          <p className="muted">{ai.loading ? t('识别结果会显示在这里，确认后才会入库。','Review results here before importing.') :
            aiEnabled ? t('上传一张清晰的餐牌照片，AI 会列出菜名和价格。也可以试用样例或手动添加。','Upload a clear menu photo to extract dish names and prices, try a sample, or add dishes manually.') :
            t('试用菜单示例，或按自己的照片、录音手动添加。粘贴的文字也可以按行拆分。','Try the sample menu, add rows from your own photo or recording, or split pasted text into dishes.')}</p>
          <button className="secondary" onClick={add}><Plus size={18}/>{t('手动添加菜品','Add a dish manually')}</button>
        </div> : <>
          <div className="mi-select">
            <span aria-live="polite">{t('已选 ' + picked + ' 道菜', picked + ' selected')}</span>
            <button onClick={chooseAll}>{picked ? t('取消全选','Clear selection') : t('全选可导入项','Select valid rows')}</button>
          </div>
          {demo && <p className="mi-hint"><Sparkles size={16}/>{t('AI 建议来自模拟样例。请核对菜名、分类和价格。','AI suggestions use a sample. Check names, categories and prices.')}</p>}
          {!!fromPhoto && <p className="mi-hint" role="status"><Sparkles size={16}/>{t(
            'AI 识别 ' + fromPhoto + ' 道 · ' + (needsReview ? '列表中有 ' + needsReview + ' 项待处理。' : '') + '请对照原图核对后再导入。',
            fromPhoto + ' dishes from AI · ' + (needsReview ? needsReview + ' rows need attention. ' : '') + 'Check against the photo before importing.')}</p>}
          <ol>
            {rows.map(({dish,selected,fromPhoto,fromAssistant,priceNote},i) => {
              const issue = issues[i]
              const conflict = issue === 'repeated' || issue === 'existing'
              const label = (zh:string,en:string) => t('第 ' + (i+1) + ' 行' + zh, 'Row ' + (i+1) + ' ' + en)
              return <li key={dish.id} className="mi-row">
                <div className="mi-row-head">
                  <label>
                    <input type="checkbox" checked={selected} aria-label={label('勾选','select')}
                      onChange={e => edit(i, {selected:e.target.checked})}/>
                    <span>{String(i+1).padStart(2,'0')}</span>
                  </label>
                  {issue ? <span className={conflict ? 'mi-conflict' : 'mi-fix'}><TriangleAlert size={14}/>{warning[issue]}</span> :
                    dish.demo || fromPhoto || fromAssistant ? <span className="mi-sample"><Sparkles size={14}/>{t('AI 建议','AI suggestion')}</span> :
                    <span className="muted">{t('手动录入','Manual entry')}</span>}
                  <button onClick={() => remove(i)} aria-label={label('删除','remove')}><Trash2 size={16}/></button>
                </div>
                {issue === 'price' && priceNote && <p className="mi-note">{t('识别到的标价','Price as read')}「{priceNote}」</p>}
                <div className="mi-edit">
                  {dish.image ? <img src={media(dish.image)} alt="" /> : <div className="mi-no-img"><Utensils size={22}/></div>}
                  <div className="mi-names">
                    <input id={'name-' + dish.id} placeholder={t('中文菜名','Chinese name')} value={dish.nameZh}
                      aria-label={label('中文菜名','Chinese name')} aria-invalid={conflict || issue === 'name'}
                      onChange={e => update(i, {nameZh:e.target.value})} />
                    <input placeholder={t('英文菜名','English name')} value={dish.nameEn} aria-invalid={conflict || issue === 'name'}
                      aria-label={label('英文菜名','English name')} onChange={e => update(i, {nameEn:e.target.value})}/>
                  </div>
                  <select value={dish.category} aria-label={label('分类','category')}
                    onChange={e => update(i, {category:e.target.value as Category})}>
                    {categories.map(c => <option value={c} key={c}>{category(c,t)}</option>)}
                  </select>
                  <label className="mi-price">
                    <span>¥</span>
                    <input inputMode="decimal" placeholder="—" aria-label={label('价格','price')} value={dish.price}
                      aria-invalid={issue === 'price'} onChange={e => update(i, {price:e.target.value})}/>
                  </label>
                </div>
              </li>
            })}
          </ol>
          <div className="mi-footer">
            <p role="status" className={blocked ? 'mi-conflict' : 'muted'}><Info size={16}/>{blocked ?
              t('请修改或取消勾选有问题的行。', 'Fix or uncheck the highlighted selections.') :
              t('未勾选的行保留在草稿中。导入后请逐道核实配料。', 'Unselected rows stay in drafts. Check ingredients after import.')}</p>
            <button className="primary" disabled={!saved.length || ai.loading} onClick={() => saved.length && onImport(saved, remaining)}>
              <Check size={18}/>{t('确认导入', 'Confirm import')} ({saved.length})
            </button>
          </div>
        </>}
      </section>
    </div>
  </div>
}
