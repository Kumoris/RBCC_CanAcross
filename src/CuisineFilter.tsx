import { useRef } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { cuisineName } from './matching/catalog'

export type Filters = { cuisines: string[]; setCuisines: (next: string[]) => void }
export function CuisineFilter({ cuisines, setCuisines, zh, page, options }: Filters & {
  zh: boolean; page: 'taste' | 'discover'; options: string[]
}) {
  const scope = page === 'taste' ? zh ? '家乡味道' : 'Taste of Home' : zh ? '探索广州' : 'Discover Guangzhou'
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button className="filters ml-auto" aria-label={zh ? '筛选菜系' : 'Filter cuisines'}
      onClick={() => dialog.current?.showModal()}>
      <SlidersHorizontal size={17} /><span className="hidden sm:inline">{zh ? '菜系' : 'Cuisines'}</span>
      {!!cuisines.length && <strong>{cuisines.length}</strong>}
    </button>
    <dialog className="profile-modal" ref={dialog} aria-labelledby="filter-heading"
      onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
      <form method="dialog">
        <div className="edit-top">
          <h2 id="filter-heading">{zh ? '本次浏览的菜系' : 'Cuisines for this visit'}</h2>
          <button aria-label={zh ? '关闭' : 'Close'}><X size={20} /></button>
        </div>
        <div className="edit-body">
          <div className="pick-list">
            {options.map(id => <button type="button" key={id} aria-pressed={cuisines.includes(id)}
              onClick={() => setCuisines(cuisines.includes(id) ? cuisines.filter(v => v !== id) : [...cuisines, id])}>
              {cuisineName(id, zh)}
            </button>)}
          </div>
          <p>{zh ? '选中任一菜系即可。仅筛选「' + scope + '」中的结果。' :
            'Any selected cuisine can match. This filter only applies to ' + scope + '.'}</p>
        </div>
        <div className="edit-actions">
          <button type="button" onClick={() => setCuisines([])}>{zh ? '不限菜系' : 'All cuisines'}</button>
          <button type="submit">{zh ? '查看结果' : 'Show results'}</button>
        </div>
      </form>
    </dialog>
  </>
}
