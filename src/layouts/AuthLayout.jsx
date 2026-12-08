import { Outlet } from 'react-router'
import { Brand } from '../components/Brand'

export function AuthLayout() {
  return (
    <div className="auth-shell">
      <div className="auth-content">
        <header><Brand /></header>
        <main className="auth-main" id="main-content"><Outlet /></main>
      </div>
      <aside className="auth-visual">
        <div className="auth-visual-copy">
          <p className="campus eyebrow">國立政治大學</p>
          <p className="visual-heading">同學搭把手，<br />午餐少排隊。</p>
        </div>
      </aside>
    </div>
  )
}
