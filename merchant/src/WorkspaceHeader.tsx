import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, BookOpen, ChevronDown, Globe2, House, Settings, Store, SquarePen } from 'lucide-react'
import { nameOf, pendingCount, type Data } from './data'
import { media } from './media'
import { storefrontPhoto } from './storeFlow'
import type { T } from './model'

export function Dropdown({ label, trigger, children }: { label: string; trigger?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const menu = ref.current!
    function dismiss(event: Event) {
      if (!menu.contains(event.target as Node)) menu.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [])
  return <details ref={ref} className="workspace-dropdown" onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    }
  }}>
    <summary aria-label={label}>{trigger}<ChevronDown size={16}/></summary>
    <div onClick={() => { ref.current!.open = false }}>{children}</div>
  </details>
}

type Props = { data: Data; t: T; switchLanguage: () => void }

export function WorkspaceHeader({data, t, switchLanguage}: Props) {
  const {pathname} = useLocation()
  const {store} = data
  const name = nameOf(store, t)
  const pending = pendingCount(data)
  const merchant = t('商家版', 'Merchant')
  const settings = t('设置', 'Settings')
  const storeLabel = t('门店资料', 'Store details')
  const review = t('待确认', 'Needs review')
  const current = pathname === '/setup' ? '/store'
    : pathname.startsWith('/dish/') || pathname === '/import' || pathname === '/review' ? '/menu' : pathname
  const links = [
    ['/', House, t('首页', 'Home')],
    ['/menu', BookOpen, t('菜单', 'Menu')],
    ['/store', Store, t('我的门店', 'My store')],
  ] as const
  const avatar = store.input.photo || (store.initialExample ? storefrontPhoto : '/images/jade.webp')
  return <header className="site-head"><div className="shell head-inner">
    <Link className="brand" to="/">
      <img src={media('/canacross-map.svg')} alt=""/>CanAcross<span>{merchant}</span>
    </Link>
    <nav aria-label={t('主导航','Navigation')}>
      {links.map(([url, Icon, label]) => <Link key={url} to={url} aria-current={current === url ? 'page' : undefined}>
        <Icon size={20}/>{label}
      </Link>)}
    </nav>
    <div className="top-right">
      <button className="lang" aria-label={t('切换至英文','Switch to Chinese')} onClick={switchLanguage}>
        <Globe2 size={18}/>{t('EN','中文')}
      </button>
      <Link to="/review" className="notify" aria-label={review+' '+pending}><Bell size={21}/>{pending>0&&<i/>}</Link>
      <Dropdown label={t('账户菜单','Account menu')+' · '+name} trigger={<img src={media(avatar)} alt=""/>}>
        <Link to="/store"><Store size={18}/>{storeLabel}</Link>
        <Link to="/setup"><SquarePen size={18}/>{t('编辑门店资料', 'Edit store details')}</Link>
        <Link to="/settings" aria-current={current === '/settings' ? 'page' : undefined}>
          <Settings size={18}/>{settings}
        </Link>
      </Dropdown>
    </div>
  </div></header>
}
