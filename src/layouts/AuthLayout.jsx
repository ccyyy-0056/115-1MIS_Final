import { Outlet, useLocation } from 'react-router'
import { Brand } from '../components/Brand'
import { MobileStatus } from '../components/MobileStatus'
import { languages, translate, useLanguage } from '../lib/i18n'

export function AuthLayout() {
  const { pathname } = useLocation()
  const { language, setLanguage } = useLanguage()

  return (
    <div className="auth-shell">
      <MobileStatus />
      <div className="auth-content">
        <header>
          <Brand />
          {pathname === '/login' && (
            <label className="language-picker">
              <span className="sr-only">{translate('語言')}</span>
              <select aria-label={translate('語言')} value={language} onChange={(event) => setLanguage(event.target.value)}>
                {languages.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
          )}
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
