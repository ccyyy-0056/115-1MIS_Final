import { useState } from 'react'
import { Link } from 'react-router'
import { Feedback } from '../../components/Feedback'
import { PasswordField } from './PasswordField'
import { translate as t } from '../../lib/i18n'

export function DemoRegistrationPage() {
  const [error, setError] = useState('')
  const [complete, setComplete] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const password = values.get('password')

    if (['name', 'department', 'grade', 'email', 'password', 'confirm-password'].some((field) => !values.get(field).trim())) {
      setError(t('請填寫所有欄位。'))
    } else if (form.elements.email.validity.typeMismatch) {
      setError(t('請輸入有效的 Email 格式。'))
    } else if (password.length < 8) {
      setError(t('密碼至少須包含 8 個字元。'))
    } else if (password !== values.get('confirm-password')) {
      setError(t('兩次輸入的密碼不一致。'))
    } else {
      form.reset()
      setError('')
      setComplete(true)
    }
  }

  return (
    <>
      <h1>{t('模擬註冊')}</h1>
      {complete ? (
        <div className="form-stack">
          <Feedback tone="success">{t('模擬註冊完成。本功能目前僅供展示，尚未建立正式帳號，請使用測試帳號登入。')}</Feedback>
          <Link to="/login" className="button button--primary">{t('返回登入')}</Link>
        </div>
      ) : (
        <>
          <p className="page-lead">{t('此表單供展示使用，請填入示範資料。')}</p>
          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <Feedback>{error}</Feedback>
            <div className="field"><label htmlFor="name">{t('姓名')}</label><input id="name" name="name" maxLength={60} autoComplete="off" required /></div>
            <div className="field-row">
              <div className="field"><label htmlFor="department">{t('系所')}</label><input id="department" name="department" maxLength={80} autoComplete="off" required /></div>
              <div className="field"><label htmlFor="grade">{t('年級')}</label><input id="grade" name="grade" maxLength={30} autoComplete="off" required /></div>
            </div>
            <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="off" required /></div>
            <PasswordField name="password" label="密碼" autoComplete="new-password" minLength={8} />
            <PasswordField name="confirm-password" label="確認密碼" autoComplete="new-password" minLength={8} />
            <button className="button button--primary" type="submit">{t('完成模擬註冊')}</button>
          </form>
          <p className="auth-secondary"><Link to="/login">{t('返回登入')}</Link></p>
        </>
      )}
    </>
  )
}
