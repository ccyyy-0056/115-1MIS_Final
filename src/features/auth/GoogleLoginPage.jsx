import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { translate as t } from '../../lib/i18n'
import { SIGNED_OUT_REASON_KEY, useAuth } from './AuthProvider'
import { LoginHero } from './LoginHero'

const failedSignIn = '無法完成 Google 登入，請重新試一次。'
const studentRequired = '請使用已由 Google 驗證的政大 Google Workspace 帳號（@g.nccu.edu.tw）。'

function signInError(error) {
  const detail = `${error?.message ?? ''} ${error?.code ?? ''}`
  return detail.includes('STUDENT_GOOGLE_REQUIRED') ? studentRequired : failedSignIn
}

export function GoogleLoginPage() {
  const { signInWithGoogle, configError } = useAuth()
  const { state } = useLocation()
  const [error, setError] = useState(state?.googleError ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [replaced] = useState(() => {
    const reason = sessionStorage.getItem(SIGNED_OUT_REASON_KEY)
    sessionStorage.removeItem(SIGNED_OUT_REASON_KEY)
    return reason === 'SESSION_REPLACED'
  })

  async function startGoogleSignIn() {
    setError('')
    setSubmitting(true)
    try {
      const { data, error: authError } = await signInWithGoogle()
      if (authError || !data?.url) throw authError
      // Supabase has initiated a full-page redirect.
    } catch (cause) {
      setError(signInError(cause))
      setSubmitting(false)
    }
  }

  return (
    <>
      <h1>{t('登入 CampusBuy')}</h1>
      <p className="page-lead">{t('請使用政大 Google Workspace 帳號登入。')}</p>
      <LoginHero />
      <div className="form-stack" aria-busy={submitting}>
        <Feedback>{replaced && '此帳號已在其他裝置登入，這台裝置已自動登出。'}</Feedback>
        <Feedback>{configError || error}</Feedback>
        <button className="button button--primary" type="button" onClick={startGoogleSignIn}
          disabled={submitting || Boolean(configError)}>
          {t(submitting ? '登入中…' : '使用 Google 登入')}
        </button>
      </div>
    </>
  )
}

export function GoogleCallbackPage() {
  const { user, configError, completeGoogleSignIn } = useAuth()
  const { search, hash } = useLocation()
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.slice(1))
  const code = query.get('code')
  const errorCode = query.get('error_code') || fragment.get('error_code') || query.get('error') || fragment.get('error')
  const errorDescription = query.get('error_description') || fragment.get('error_description')
  const callbackError = errorCode || errorDescription ? signInError({ code: errorCode, message: errorDescription }) : ''
  const [completed, setCompleted] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code || callbackError || configError) return
    let active = true
    completeGoogleSignIn(code).then(({ error: authError }) => {
      if (!active) return
      if (authError) setError(signInError(authError))
      else setCompleted(true)
    })
    return () => { active = false }
  }, [callbackError, code, completeGoogleSignIn, configError])

  if (callbackError || configError || !code || error) {
    return <Navigate to="/login" replace state={{ googleError: callbackError || error || configError || failedSignIn }} />
  }
  if (completed && user) return <Navigate to="/roles" replace />
  return <Loading>{t('正在驗證政大 Google 帳號…')}</Loading>
}
