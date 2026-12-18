import { useRef, useState } from 'react'
import { ChevronRight, Pencil, ZoomIn, ZoomOut } from 'lucide-react'
import { Analysis, reason, ScanDishSheet, Status } from './ScanDishSheet'
import { dishTitle, localized, type Match, type ScanData, type ScanProps } from './scanTypes'

type Props = ScanProps & { sample: boolean; url: string; data: ScanData; matches: Match[]; correct: (name: string) => void }

export function ScanResults({ url, data, matches, correct, sample, ...props }: Props) {
  const { zh } = props
  const menu = data.imageType === 'menu'
  const [view, setView] = useState('you')
  const [selected, setSelected] = useState<number>()
  const [focus, setFocus] = useState<number>()
  const [zoom, setZoom] = useState(false)
  const [edit, setEdit] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const items = data.dishes.map((dish, i) => ({ dish, match: matches[i], zh, sample }))
  const first = items[0]

  function locate(index: number) {
    if (view === 'original') setView('you')
    setFocus(index)
    requestAnimationFrame(() => {
      const row = list.current?.querySelector<HTMLButtonElement>('[data-index="' + index + '"]')
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  return <>
    {menu && <div className="lens-tabs">{[
      ['original', zh ? '原图' : 'Original'], ['translated', zh ? '翻译' : 'Translated'], ['you', zh ? '为你分析' : 'For You'],
    ].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>}
    <div className={'lens-layout' + (menu && view === 'original' ? ' original' : '')}>
      <div className="lens-photo">
        <div className="lens-scroll">
          <div style={{ width: zoom ? '200%' : '100%' }}>
            <img src={url} alt={zh ? '原始图片' : 'Original image'} />
            {menu && items.map(({ dish }, i) => {
              if (!dish.bbox) return null
              const [x, y, r, b] = dish.bbox
              return <button key={i} className="lens-box" data-focused={i === focus}
                aria-label={dish.nameZh || dish.nameEn || ''} onClick={() => locate(i)}
                style={{ left: x / 10 + '%', top: y / 10 + '%', width: (r - x) / 10 + '%', height: (b - y) / 10 + '%' }} />
            })}
          </div>
        </div>
        <button className="lens-zoom" onClick={() => setZoom(!zoom)} aria-label={zoom ? zh ? '缩小' : 'Zoom out' : zh ? '放大' : 'Zoom in'}>
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </button>
      </div>
      {menu ? view !== 'original' && <div ref={list} className="lens-list">
        {items.map(({ dish, match }, i) => <div key={i}>
          {dish.category && items[i - 1]?.dish.category !== dish.category && <h3>{localized(dish.category, zh)}</h3>}
          <button className="lens-row" data-index={i} data-focused={focus === i}
            onFocus={() => setFocus(i)} onClick={() => setSelected(i)}>
            <span><strong>{dish.nameEn || match.recipe?.nameEn || dish.nameZh}</strong>
              <b>{dish.priceOptions || (dish.price != null ? (dish.currency === 'CNY' ? '¥' : (dish.currency ?? '') + ' ') + dish.price : '—')}</b></span>
            <span>{dish.nameZh}<ChevronRight size={18} /></span>
            {view === 'you' && <>
              <Status match={match} zh={zh} />
              {match.status !== 'MATCHED' && <small>{reason(match, zh)}</small>}
            </>}
            {view === 'translated' && dish.description && <small>{localized(dish.description, zh)}</small>}
            {dish.needsReview && <small>{zh ? '请核对原文' : 'Check against original'}</small>}
          </button>
        </div>)}
      </div> : <article className="lens-food">
        <h2><button onClick={() => setSelected(0)}>{dishTitle(first)}</button></h2>
        {edit ? <form onSubmit={e => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name')).trim()
          if (name) correct(name)
        }}>
          <input name="name" autoFocus required maxLength={120} aria-label={zh ? '菜名' : 'Dish name'} defaultValue={first.dish.nameZh || first.dish.nameEn || ''} />
          <button>{zh ? '保存' : 'Save'}</button>
          <button type="button" onClick={() => setEdit(false)}>{zh ? '取消' : 'Cancel'}</button>
        </form> : <button className="lens-edit" onClick={() => setEdit(true)}><Pencil size={14} />{zh ? '修正菜名' : 'Correct dish name'}</button>}
        <Analysis {...first} />
        <div className="lens-actions"><button className="lens-primary" onClick={() => setSelected(0)}>
          {zh ? '详情与店员沟通' : 'Details & Staff Card'}<ChevronRight /></button></div>
      </article>}
    </div>
    {selected !== undefined && <ScanDishSheet key={selected} {...props} {...items[selected]} close={() => setSelected(undefined)}
      alternatives={items.filter(({ match }, i) => i !== selected && ['MATCHED', 'NEEDS_CONFIRMATION'].includes(match.status))}
      select={item => setSelected(items.indexOf(item))} />}
  </>
}
