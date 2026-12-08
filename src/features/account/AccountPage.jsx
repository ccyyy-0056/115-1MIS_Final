import { useState } from 'react'
import { LogOut, Pencil, UserRound } from 'lucide-react'
import { FeatureLink } from '../../components/FeatureLink'
import { Feedback, Loading } from '../../components/Feedback'
import { useAuth } from '../auth/AuthProvider'
import { accountFeatures } from './accountFeatures'
import { useProfile } from './ProfileProvider'
import { profileErrorMessage } from './profileService'

const profileFields = [
  { name: 'full_name', label: '姓名', maxLength: 60 },
  { name: 'department', label: '系所', maxLength: 80 },
  { name: 'grade', label: '年級', maxLength: 30 },
]

function ProfileForm({ profile, email, pending, onSave, onCancel }) {
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const fields = Object.fromEntries(profileFields.map(({ name }) => [name, values.get(name).trim()]))
    if (Object.values(fields).some((value) => !value)) {
      setError('請填寫姓名、系所及年級。')
      return
    }

    setError('')
    try {
      await onSave(fields)
    } catch (cause) {
      setError(profileErrorMessage(cause, '儲存失敗。請檢查網路後再試一次。'))
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} aria-busy={pending} noValidate>
      <Feedback>{error}</Feedback>
      {profileFields.map(({ name, label, maxLength }) => (
        <div key={name} className="field">
          <label htmlFor={name}>{label}</label>
          <input id={name} name={name} defaultValue={profile[name]} maxLength={maxLength} required disabled={pending} />
        </div>
      ))}
      <div className="field">
        <label htmlFor="profile-email">Email（唯讀）</label>
        <input id="profile-email" value={email} readOnly />
      </div>
      <div className="button-row">
        <button type="button" className="button button--secondary" onClick={onCancel} disabled={pending}>取消</button>
        <button type="submit" className="button button--primary" disabled={pending}>{pending ? '儲存中…' : '儲存'}</button>
      </div>
    </form>
  )
}

export default function AccountPage() {
  const { user, signOut } = useAuth()
  const { profile, loading, error, saving, retry, save } = useProfile()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const email = user.email ?? '未設定'
  const name = profile?.full_name || '尚未設定姓名'
  const initial = profile?.avatar === 'initial' && Array.from(profile.full_name || '')[0]

  async function saveProfile(fields) {
    await save(fields)
    setEditing(false)
    setSaved(true)
  }

  async function handleSignOut() {
    setSigningOut(true)
    setSignOutError('')

    try {
      const { error: authError } = await signOut()
      if (authError) setSignOutError('暫時無法完成登出，請稍後再試。')
    } catch {
      setSignOutError('暫時無法完成登出，請稍後再試。')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <h1>帳號</h1>
      <section className="panel profile-panel workspace-section" aria-labelledby="profile-heading">
        <div className="section-heading">
          <h2 id="profile-heading">個人資料</h2>
          {profile && !editing && (
            <button type="button" className="button button--secondary" disabled={saving || signingOut} onClick={() => { setSaved(false); setEditing(true) }}>
              <Pencil size={16} aria-hidden="true" /> 編輯
            </button>
          )}
        </div>
        <Feedback tone="success">{saved && '個人資料已儲存。'}</Feedback>
        {loading && <Loading>讀取個人資料中…</Loading>}
        {error && <div className="profile-error"><Feedback>{error}</Feedback><button type="button" className="button button--secondary" onClick={retry}>重新讀取</button></div>}
        {!editing && (
          <>
            <div className="profile-summary">
              <span className="avatar" aria-hidden="true">{initial || <UserRound size={29} />}</span>
              <div className="profile-identity"><strong>{name}</strong><span>{email}</span></div>
            </div>
            {profile && (
              <dl className="profile-details">
                <div><dt>系所</dt><dd>{profile.department || '尚未設定'}</dd></div>
                <div><dt>年級</dt><dd>{profile.grade || '尚未設定'}</dd></div>
              </dl>
            )}
          </>
        )}
        {profile && editing && (
          <ProfileForm profile={profile} email={email} pending={saving} onSave={saveProfile} onCancel={() => setEditing(false)} />
        )}
      </section>
      <section className="workspace-section" aria-labelledby="settings-heading">
        <h2 id="settings-heading">帳號功能</h2>
        <div className="feature-grid">
          {accountFeatures.map(({ to, icon, title }) => <FeatureLink key={to} to={to} icon={icon} title={title} />)}
        </div>
      </section>
      <div className="signout">
        <Feedback>{signOutError}</Feedback>
        <button type="button" className="button button--secondary" onClick={handleSignOut} disabled={signingOut || saving}>
          <LogOut size={19} aria-hidden="true" />
          {signingOut ? '登出中…' : '登出'}
        </button>
      </div>
    </>
  )
}
