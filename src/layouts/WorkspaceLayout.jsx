import { BriefcaseBusiness, Heart, ShoppingBag, UserRound } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Brand } from '../components/Brand'
import { LanguagePicker } from '../components/LanguagePicker'
import { MobileStatus } from '../components/MobileStatus'
import { useMyStatus } from '../features/status/StatusProvider'
import { translate as t } from '../lib/i18n'
import { isDemoMode } from '../services/api'

const navigation = [
  { to: '/helper', label: 'Helper', icon: BriefcaseBusiness },
  { to: '/buyer', label: 'Buyer', icon: ShoppingBag },
  { to: '/account', label: '帳號', icon: UserRound },
]

export function WorkspaceLayout() {
  const { pathname } = useLocation()
  const { status } = useMyStatus()
  const isHelperHome = pathname.replace(/\/$/, '') === '/helper'
  const isRoleHome = isHelperHome || pathname.replace(/\/$/, '') === '/buyer'
  const isAccountHome = pathname.replace(/\/$/, '') === '/account'
  const hearts = status?.wallet?.hearts ?? status?.wallet?.available
  const helperProgress = status?.wallet?.helper_progress ?? 0

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#main-content">{t('前往主要內容')}</a>
      <MobileStatus />
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <Brand />
          <div className={`workspace-header-meta${isHelperHome ? ' workspace-header-meta--helper' : ''}`}>
            {isRoleHome
              ? hearts !== undefined && (
                <>
                  {isHelperHome && <p className="helper-progress" role="img" aria-label={t('再完成 {count} 筆 +1 ♥', { count: 3 - helperProgress })} title={t('再完成 {count} 筆 +1 ♥', { count: 3 - helperProgress })}><strong>{helperProgress}/3</strong><span aria-hidden="true">♥</span></p>}
                  <span className="header-balance" aria-label={t('目前餘額 {hearts}', { hearts })}><Heart size={21} fill="currentColor" aria-hidden="true" /><strong>{hearts}</strong></span>
                </>
              )
              : isAccountHome ? <LanguagePicker />
              : isDemoMode ? <span className="campus"><span className="demo-tag">{t('本機 Demo')}</span></span> : <span className="campus">{t('政大午餐代買')}</span>}
          </div>
        </div>
      </header>
      <main className="workspace-main content-width" id="main-content" tabIndex={-1}><Outlet /></main>
      <nav className="bottom-nav" aria-label={t('主要導覽')}>
        <div className="bottom-nav-inner">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => isActive ? 'tab tab--active' : 'tab'}>
              <Icon size={22} aria-hidden="true" />
              <span>{t(label)}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
