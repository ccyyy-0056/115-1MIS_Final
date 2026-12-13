import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Feedback } from '../../components/Feedback'
import { translate as t } from '../../lib/i18n'
import { useAuth } from '../auth/AuthProvider'

const groups = [
  {
    title: '訂單與代買團',
    options: [
      { key: 'buyerOrders', title: 'Buyer 訂單動態', description: '訂單成立、修改、取消與取餐進度更新。' },
      { key: 'helperOrders', title: '代買團訂單動態', description: '有人加入、修改或取消代買團訂單時通知。' },
      { key: 'runProgress', title: '代買團進度', description: '代買團開放、截止、購餐及餐點備妥狀態。' },
    ],
  },
  {
    title: '提醒與互動',
    options: [
      { key: 'deadlineReminders', title: '收單與取餐提醒', description: '收單截止及約定取餐時間前提醒。' },
      { key: 'chatMessages', title: '聊天室新訊息', description: '收到進行中代買團聊天室的新訊息。' },
    ],
  },
  {
    title: '愛心與交易安全',
    options: [
      { key: 'heartActivity', title: '愛心異動與報酬', description: '愛心預扣、退回、消耗及 Helper 報酬入帳。' },
      { key: 'disputeUpdates', title: '異常訂單處理進度', description: '回報交易問題及管理者處理結果。' },
    ],
  },
  {
    title: '店家管理',
    options: [
      { key: 'restaurantUpdates', title: '店家清單更新', description: '可選店家新增、修改或停用狀態。' },
    ],
  },
]

const defaults = Object.fromEntries(groups.flatMap(({ options }) => options.map(({ key }) => [key, true])))
const storageKey = (userId) => `campusbuy-notification-preferences:${userId}`

function readPreferences(userId) {
  try {
    const stored = window.localStorage.getItem(storageKey(userId))
    if (!stored) return { values: defaults, error: '' }

    const parsed = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid notification preferences')
    return {
      values: Object.fromEntries(Object.keys(defaults).map((key) => [key, typeof parsed[key] === 'boolean' ? parsed[key] : defaults[key]])),
      error: '',
    }
  } catch {
    return { values: defaults, error: '通知設定讀取失敗，請檢查瀏覽器儲存空間後重新整理。' }
  }
}

export function NotificationSettingsPage() {
  const { user } = useAuth()
  const [initial] = useState(() => readPreferences(user.id))
  const [preferences, setPreferences] = useState(initial.values)
  const [error, setError] = useState(initial.error)
  const [saved, setSaved] = useState(false)

  function toggle(key) {
    const next = { ...preferences, [key]: !preferences[key] }
    try {
      window.localStorage.setItem(storageKey(user.id), JSON.stringify(next))
    } catch {
      setSaved(false)
      setError('通知設定儲存失敗，請檢查瀏覽器儲存空間後再試。')
      return
    }

    setPreferences(next)
    setError('')
    setSaved(true)
  }

  return (
    <>
      <Link to="/account" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回帳號')}</Link>
      <h1 className="page-title">{t('通知設定')}</h1>
      <p className="muted small notification-note">{t('設定會依帳號保存在目前瀏覽器。本版本尚未串接推播服務，這些開關目前用來保存你的通知偏好。')}</p>
      <Feedback>{error}</Feedback>
      <Feedback tone="success">{saved && t('通知偏好已儲存。')}</Feedback>
      <div className="notification-groups">
        {groups.map(({ title, options }) => (
          <section className="panel notification-group" key={title} aria-label={t(title)}>
            <h2>{t(title)}</h2>
            <ul className="notification-options">
              {options.map(({ key, title: optionTitle, description }) => (
                <li className="notification-option" key={key}>
                  <div className="notification-option-copy">
                    <strong>{t(optionTitle)}</strong>
                    <p className="muted small">{t(description)}</p>
                  </div>
                  <button
                    type="button"
                    className="notification-switch"
                    role="switch"
                    aria-label={t(optionTitle)}
                    aria-checked={preferences[key]}
                    onClick={() => toggle(key)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
