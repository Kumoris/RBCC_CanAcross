import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Compass, Heart } from 'lucide-react'

type Props = {
  active: 'discover' | 'taste-of-home'
  zh: boolean
  userId: string
  children?: ReactNode
}

export function HomeTabs({ active, zh, userId, children }: Props) {
  const navigate = useNavigate()
  const select = (tab: Props['active']) => {
    if (active !== tab) navigate('/' + tab, { state: { tasteUser: userId } })
  }
  return <div className="toolbar flex items-center">
    <div className="tabs flex" role="group" aria-label={zh ? '推荐' : 'Recommendations'}>
      <button aria-pressed={active === 'discover'} onClick={() => select('discover')}>
        <Compass /> {zh ? '探索广州' : 'Discover Guangzhou'}
      </button>
      <button aria-pressed={active === 'taste-of-home'} onClick={() => select('taste-of-home')}>
        <Heart /> {zh ? '家乡味道' : 'Taste of Home'}
      </button>
    </div>
    {children}
  </div>
}
