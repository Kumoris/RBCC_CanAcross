import { users } from '../lib/guide'
import type { Persona } from './persona'

export type SwitchProps = { user: Persona; mine: Persona; change: (id: string) => void; zh: boolean }

export function UserPicker({ user, mine, change, zh }: SwitchProps) {
  return <select className="absolute inset-0 w-full cursor-pointer opacity-0"
    aria-label={zh ? '切换用户' : 'Demo persona'} value={user.id} onChange={e => change(e.target.value)}>
    <option value="mine">{zh ? '我的画像' : 'My profile'}{mine.name !== 'My profile' && mine.name !== '我的画像' ? ' · ' + mine.name : ''}</option>
    {users.map(u => <option key={u.id} value={u.id}>{u.name} · {u.profile}</option>)}
  </select>
}
