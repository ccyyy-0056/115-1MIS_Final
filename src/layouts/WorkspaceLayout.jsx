import { BriefcaseBusiness, ShoppingBag, UserRound } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Brand } from '../components/Brand'
import { isDemoMode } from '../services/api'

const navigation = [
  { to: '/helper', label: 'Helper', icon: BriefcaseBusiness },
  { to: '/buyer', label: 'Buyer', icon: ShoppingBag },
  { to: '/account', label: '帳號', icon: UserRound },
]

export function WorkspaceLayout() {
  return (
    <>
      <a className="skip-link" href="#main-content">前往主要內容</a>
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <Brand />
          <span className="campus">{isDemoMode ? <span className="demo-tag">本機 Demo</span> : '政大午餐代買'}</span>
        </div>
      </header>
      <main className="workspace-main content-width" id="main-content" tabIndex={-1}><Outlet /></main>
      <nav className="bottom-nav" aria-label="主要導覽">
        <div className="bottom-nav-inner">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => isActive ? 'tab tab--active' : 'tab'}>
              <Icon size={22} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  )
}
