import { useState } from 'react'
import { Link } from 'react-router'
import { Feedback } from '../../components/Feedback'
import { useAuth } from './AuthProvider'
import { loginErrorMessage } from './authMessages'
import { PasswordField } from './PasswordField'

export function LoginPage() {
  const { signIn, configError } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const email = values.get('email').trim()
    const password = values.get('password')

    if (!email || !password) {
      setError('請輸入 Email 和密碼。')
      return
    }
    if (form.elements.email.validity.typeMismatch) {
      setError('請輸入有效的 Email 格式。')
      return
    }

    setError('')
    setSubmitting(true)

    try {
      const { error: authError } = await signIn(email, password)
      if (authError) setError(loginErrorMessage(authError))
    } catch (cause) {
      setError(loginErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <h1>登入 CampusBuy</h1>
      <p className="page-lead">請使用專案管理者提供的測試帳號登入。</p>
      <form className="form-stack" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <Feedback>{configError || error}</Feedback>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" placeholder="name@example.com" required disabled={submitting} />
        </div>
        <PasswordField name="password" label="密碼" autoComplete="current-password" disabled={submitting} />
        <button className="button button--primary" type="submit" disabled={submitting || Boolean(configError)}>
          {submitting ? '登入中…' : '登入'}
        </button>
      </form>
      <p className="auth-secondary">想了解註冊流程？ <Link to="/register">體驗模擬註冊</Link></p>
    </>
  )
}
