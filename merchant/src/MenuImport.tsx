import {media} from './media'
import { useRef, useState } from 'react'
import { ArrowLeft, Check, ClipboardList, FileText, Info, ListPlus, Plus, Sparkles, Trash2, TriangleAlert, Utensils } from 'lucide-react'
import { Capture } from './Capture'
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
  function load(items: Dish[], source: Input) {
    onChange({input: source, rows: appendDishes(rows, items, dishes)})
    setUndo(undefined)
    requestAnimationFrame(() => {
      if (review.current && review.current.getBoundingClientRect().top > window.innerHeight / 2)
        review.current.scrollIntoView({block:'start'})
    })
  }
  function sample(source: Input) {
    const incoming = sampleDishes().filter(dish => !rows.some(row => row.dish.demo && row.dish.image === dish.image))
    load(incoming, source)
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
      <section className="panel mi-source">
        <h2><FileText size={21}/>{t('菜单原件','Menu source')}</h2>
        <Capture t={t} kind="menu" value={input} initialMode={initialMode}
          onChange={next => { setSplit(''); onChange({...batch, input:next}) }} onDemo={sample} />
        {!input.demo && input.text?.trim() && <div className="mi-split">
          <p className="muted">{t('每行一道菜，价格放在最后。例：蛋挞 | Egg Tart | 8','One dish per line, price last. Try 蛋挞 | Egg Tart | 8')}</p>
          <button type="button" className="secondary" disabled={split === input.text && !!rows.length}
            onClick={() => { load(typedDishes(input.text!), input); setSplit(input.text!) }}>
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
          <h3>{t('还没有待核对的菜品','No dishes to review yet')}</h3>
          <p className="muted">{t('试用菜单示例，或按自己的照片、录音手动添加。粘贴的文字也可以按行拆分。','Try the sample menu, add rows from your own photo or recording, or split pasted text into dishes.')}</p>
          <button className="secondary" onClick={add}><Plus size={18}/>{t('手动添加菜品','Add a dish manually')}</button>
        </div> : <>
          <div className="mi-select">
            <span aria-live="polite">{t('已选 ' + picked + ' 道菜', picked + ' selected')}</span>
            <button onClick={chooseAll}>{picked ? t('取消全选','Clear selection') : t('全选可导入项','Select valid rows')}</button>
          </div>
          {demo && <p className="mi-hint"><Sparkles size={16}/>{t('AI 建议来自模拟样例。请核对菜名、分类和价格。','AI suggestions use a sample. Check names, categories and prices.')}</p>}
          <ol>
            {rows.map(({dish,selected},i) => {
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
                    dish.demo ? <span className="mi-sample"><Sparkles size={14}/>{t('AI 建议','AI suggestion')}</span> :
                    <span className="muted">{t('手动录入','Manual entry')}</span>}
                  <button onClick={() => remove(i)} aria-label={label('删除','remove')}><Trash2 size={16}/></button>
                </div>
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
            <button className="primary" disabled={!saved.length} onClick={() => saved.length && onImport(saved, remaining)}>
              <Check size={18}/>{t('确认导入', 'Confirm import')} ({saved.length})
            </button>
          </div>
        </>}
      </section>
    </div>
  </div>
}
