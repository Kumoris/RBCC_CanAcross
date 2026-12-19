import { SaveButton } from '../saved/useSavedDishes'
import { useRef, useState } from 'react'
import { ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import { DishResult } from './DishResult'
import { reason, ScanDishSheet, Status } from './ScanDishSheet'
import { localized, type Match, type ScanData, type ScanProps } from './scanTypes'

type Props = ScanProps & { sample: boolean; url: string; data: ScanData; matches: Match[]; correct: (name: string) => void }

export function ScanResults({ url, data, matches, correct, sample, ...props }: Props) {
  const { zh } = props
  const menu = data.imageType === 'menu'
  const [view, setView] = useState('you')
  const [selected, setSelected] = useState<number>()
  const [focus, setFocus] = useState<number>()
  const [zoom, setZoom] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const items = data.dishes.map((dish, i) => ({ dish, match: matches[i], zh, sample }))

  function locate(index: number) {
    if (view === 'original') setView('you')
    setFocus(index)
    requestAnimationFrame(() => {
      const row = list.current?.querySelector<HTMLButtonElement>('[data-index="' + index + '"]')
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  const photo = <div className="lens-photo">
    <div className="lens-scroll" data-zoom={zoom}>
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
    {!menu && matches[0]?.recipe && <SaveButton dishId={matches[0].recipe.dishId} name={matches[0].recipe.nameEn} />}
    <button className="lens-zoom" onClick={() => setZoom(!zoom)} aria-label={zoom ? zh ? '缩小' : 'Zoom out' : zh ? '放大' : 'Zoom in'}>
      {zoom ? <ZoomOut /> : <ZoomIn />}
    </button>
  </div>

  return <>
    {menu && <div className="lens-tabs">{[
      ['original', zh ? '原图' : 'Original'], ['translated', zh ? '翻译' : 'Translated'], ['you', zh ? '为你分析' : 'For You'],
    ].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>}
    {!menu ? <DishResult {...items[0]} profile={props.profile} photo={photo} correct={correct} details={() => setSelected(0)} /> :
    <div className={'lens-layout' + (view === 'original' ? ' original' : '')}>
      {photo}
      {view !== 'original' && <div ref={list} className="lens-list">
        {items.map(({ dish, match }, i) => <div key={i}>
          {dish.category && items[i - 1]?.dish.category !== dish.category && <h3>{localized(dish.category, zh)}</h3>}
          <div className="scan-save-row">
            {match.recipe && <SaveButton dishId={match.recipe.dishId} name={match.recipe.nameEn || match.recipe.nameZh} />}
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
          </div>
        </div>)}
      </div>}
    </div>}
    {selected !== undefined && <ScanDishSheet key={selected} menu={menu} {...props} {...items[selected]} close={() => setSelected(undefined)}
      alternatives={items.filter(({ match }, i) => i !== selected && ['MATCHED', 'NEEDS_CONFIRMATION'].includes(match.status))}
      select={item => setSelected(items.indexOf(item))} />}
  </>
}
