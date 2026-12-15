import { useState } from 'react'
import { Link } from 'react-router'
import { Feedback } from '../../components/Feedback'
import { isDemoMode } from '../../services/api'
import { DEMO_PASSWORD, demoAccounts } from '../../services/api/demoBackend'
import { translate as t } from '../../lib/i18n'
import { SIGNED_OUT_REASON_KEY, useAuth } from './AuthProvider'
import { loginErrorMessage } from './authMessages'
import { PasswordField } from './PasswordField'

export function LoginPage() {
  const { signIn, configError } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [replaced] = useState(() => {
    const reason = sessionStorage.getItem(SIGNED_OUT_REASON_KEY)
    sessionStorage.removeItem(SIGNED_OUT_REASON_KEY)
    return reason === 'SESSION_REPLACED'
  })

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    await login(values.get('email').trim(), values.get('password'), form)
  }

  async function login(email, password, form) {

    if (!email || !password) {
      setError(t('請輸入 Email 和密碼。'))
      return
    }
    if (form?.elements.email.validity.typeMismatch) {
      setError(t('請輸入有效的 Email 格式。'))
      return
    }

    setError('')
    setSubmitting(true)

    try {
      const { error: authError } = await signIn(email, password)
      if (authError) setError(t(loginErrorMessage(authError)))
    } catch (cause) {
      setError(t(loginErrorMessage(cause)))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <h1>{t('登入 CampusBuy')}</h1>
      <p className="page-lead">{t('請使用專案管理者提供的測試帳號登入。')}</p>
      <Feedback>{replaced && '此帳號已在其他裝置登入，這台裝置已自動登出。'}</Feedback>
      {isDemoMode && (
        <div className="demo-login">
          <p><strong>{t('本機 Demo 模式')}</strong>{t('：資料只存在這個瀏覽器。開兩個視窗各登入一個帳號，就能模擬兩台手機。')}</p>
          <div className="demo-accounts">
            {demoAccounts.map((account) => (
              <button key={account.id} type="button" className="button button--secondary" disabled={submitting}
                onClick={() => login(account.email, DEMO_PASSWORD)}>
                {account.full_name}<small>{account.email}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      <form className="form-stack" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <Feedback>{t(configError || error)}</Feedback>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" placeholder="name@example.com" required disabled={submitting} />
        </div>
        <PasswordField name="password" label="密碼" autoComplete="current-password" disabled={submitting} />
        <button className="button button--primary" type="submit" disabled={submitting || Boolean(configError)}>
          {submitting ? t('登入中…') : t('登入')}
        </button>
      </form>
      <p className="auth-secondary">{t('想了解註冊流程？')} <Link to="/register">{t('體驗模擬註冊')}</Link></p>
    </>
  )
}
