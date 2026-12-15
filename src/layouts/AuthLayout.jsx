import { Outlet, useLocation } from 'react-router'
import { Brand } from '../components/Brand'
import { MobileStatus } from '../components/MobileStatus'
import { LanguagePicker } from '../components/LanguagePicker'
import { translate } from '../lib/i18n'

export function AuthLayout() {
  const { pathname } = useLocation()

  return (
    <div className="auth-shell">
      <MobileStatus />
      <div className="auth-content">
        <header>
          <Brand />
          {pathname === '/login' && <LanguagePicker />}
        </header>
        <main className="auth-main" id="main-content"><Outlet /></main>
      </div>
      <aside className="auth-visual">
        <div className="auth-visual-copy">
          <p className="campus eyebrow">{translate('國立政治大學')}</p>
          <p className="visual-heading">{translate('同學搭把手，')}<br />{translate('午餐少排隊。')}</p>
        </div>
      </aside>
    </div>
  )
}
