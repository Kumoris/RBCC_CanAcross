import type { ReactNode } from 'react'
import { Utensils, X } from 'lucide-react'
import { SaveButton } from '../saved/useSavedDishes'
import './dish-header.css'

type Props = {
  dishId?: string
  venueId?: string
  zh: boolean
  close: () => void
}

export function DishActions({ dishId, venueId, zh, close }: Props) {
  return <div className="dish-actions">
    {dishId && <SaveButton dishId={dishId} venueId={venueId} />}
    <button type="button" className="dish-close" autoFocus aria-label={zh ? '关闭' : 'Close'} onClick={close}>
      <X size={21} aria-hidden="true" />
    </button>
  </div>
}

export function DishHeader({ children, ...props }: Props & { children?: ReactNode }) {
  return <div className="dish-top">
    {children ?? <div className="dish-kicker">
      <Utensils size={17} aria-hidden="true" />{props.zh ? '菜品详情' : 'Dish details'}
    </div>}
    <DishActions {...props} />
  </div>
}
