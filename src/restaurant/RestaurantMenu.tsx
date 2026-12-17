import { useState } from 'react'
import { ChevronRight, ClipboardList } from 'lucide-react'
import type { DishResult, MatchStatus } from '../matching'
import { dishReason, Photo, reasonText, statusIcon, statusName } from './presentation'
import { ingredientList, MenuItemDetails, type MenuProps } from './MenuItemDetails'

export function RestaurantMenu(props: MenuProps) {
  const { venue, criteria, zh } = props
  const browse = criteria.mode === 'browse'
  const [group, choose] = useState<MatchStatus>(
    !venue.matchedDishCount && venue.pendingDishCount ? 'NEEDS_CONFIRMATION' : 'MATCHED')
  const [selected, select] = useState<DishResult>()
  const counts = {
    MATCHED: venue.matchedDishCount,
    NEEDS_CONFIRMATION: venue.pendingDishCount,
    EXCLUDED: venue.excludedDishCount,
  }
  const visible = browse ? venue.dishes : venue.dishes.filter(item => item.status === group)
  const empty = {
    MATCHED: zh ? '已收录的菜品中，暂无符合当前要求的选项。' : 'No recorded dishes match your current requirements.',
    NEEDS_CONFIRMATION: zh ? '暂无待核实的菜品。' : 'No dishes need confirmation.',
    EXCLUDED: zh ? '当前没有被排除的菜品。' : 'No dishes have been excluded.',
  }
  return <section className="rd-menu" aria-labelledby="rd-menu-title">
    <h2 id="rd-menu-title">{zh ? '餐厅菜单' : 'Menu'}</h2>
    {!venue.dishes.length ? <p className="rd-empty"><ClipboardList size={19} />
      {zh ? '这家店的菜单尚未收录。' : 'This restaurant’s menu is not yet available.'}</p> : <>
      {!browse && <div className="rd-groups" role="group" aria-label={zh ? '按匹配状态查看菜品' : 'Filter dishes by match'}>
        {(Object.keys(counts) as MatchStatus[]).map(status =>
          <button key={status} data-match={status} aria-pressed={group === status} onClick={() => choose(status)}>
            {statusName(status, zh)} <span>{counts[status]}</span>
          </button>)}
      </div>}
      <div aria-live="polite">
        {!visible.length && <p className="rd-empty">{empty[group]}</p>}
        {visible.map(item => {
          const { dish } = item
          const status = browse ? 'BROWSE' : item.status
          const Icon = statusIcon[status]
          const check = dishReason(item)
          return <button className="rd-item" key={item.dishId} data-match={status} data-item={item.dishId}
            aria-haspopup="dialog" onClick={() => select(item)}>
            <span className="rd-thumb"><Photo src={dish.image} food /></span>
            <span className="rd-item-description">
              <strong>{zh ? dish.nameZh : dish.nameEn}{dish.price && <span>{dish.price}</span>}</strong>
              <span lang={zh ? 'en' : 'zh-CN'}>{zh ? dish.nameEn : dish.nameZh}</span>
              {!!dish.ingredients?.length && <span>{ingredientList(dish.ingredients.slice(0, 3), zh)}</span>}
              {!browse && <span className="rd-item-reason"><Icon size={16} />
                <span><b>{statusName(status, zh)}</b>{check && ' · ' + reasonText(check, zh)}</span>
              </span>}
            </span>
            <ChevronRight size={18} />
          </button>
        })}
      </div>
      {selected && <MenuItemDetails {...props} item={selected} close={() => select(undefined)} />}
    </>}
  </section>
}
