import { useState } from 'react'
import { Navigate, Outlet } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { translate as t } from '../../lib/i18n'
import { useAuth } from '../auth/AuthProvider'
import { ProfileFields } from './ProfileFields'
import { useProfile } from './ProfileProvider'
import { isProfileComplete, readProfileForm } from './profileRules'
import { profileErrorMessage } from './profileService'

// 個人資料填齊前，只能停留在「完成個人資料」頁
export function RequireCompleteProfile() {
  const { profile } = useProfile()
  return isProfileComplete(profile) ? <Outlet /> : <Navigate to="/complete-profile" replace />
}

function SignOutButton({ disabled }) {
  const { signOut } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function handleSignOut() {
    setPending(true)
    setError('')
    try {
      const { error: authError } = (await signOut()) ?? {}
      if (authError) throw authError
    } catch {
      setError('暫時無法完成登出，請稍後再試。')
      setPending(false)
    }
  }

  return (
    <>
      <Feedback>{error}</Feedback>
      <button type="button" className="button button--secondary" onClick={handleSignOut} disabled={disabled || pending}>
        {t(pending ? '登出中…' : '登出')}
      </button>
    </>
  )
}

export function CompleteProfilePage() {
  const { profile, loading, error: loadError, saving, retry, save } = useProfile()
  const [error, setError] = useState('')

  if (loading) return <Loading>{t('讀取個人資料中…')}</Loading>
  if (!profile) {
    return (
      <div className="form-stack">
        <Feedback>{loadError}</Feedback>
        <button type="button" className="button button--primary" onClick={retry}>{t('重新讀取')}</button>
        <SignOutButton />
      </div>
    )
  }
  if (isProfileComplete(profile)) return <Navigate to="/roles" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    const fields = readProfileForm(event.currentTarget)
    if (!isProfileComplete(fields)) {
      setError('請填寫姓名、系所及年級。')
      return
    }
    setError('')
    try {
      await save(fields)
    } catch (cause) {
      setError(profileErrorMessage(cause, '儲存失敗。請檢查網路後再試一次。'))
    }
  }

  return (
    <>
      <h1>{t('完成個人資料')}</h1>
      <p className="page-lead">{t('第一次使用，請先填寫以下資料。之後可以在「帳號」頁修改。')}</p>
      <form className="form-stack" onSubmit={handleSubmit} aria-busy={saving} noValidate>
        <Feedback>{error}</Feedback>
        <ProfileFields profile={profile} disabled={saving} />
        <button type="submit" className="button button--primary" disabled={saving}>{t(saving ? '儲存中…' : '完成，開始使用')}</button>
        <SignOutButton disabled={saving} />
      </form>
    </>
  )
}
