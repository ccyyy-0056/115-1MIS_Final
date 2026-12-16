import { getCurrentLanguage, getIntlLocale, translate as t } from './i18n'

export const formatTime = (value) => (value ? new Intl.DateTimeFormat(getIntlLocale(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)) : '—')
export const formatDateTime = (value) => (value ? new Intl.DateTimeFormat(getIntlLocale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value)) : '—')

export function relativeMinutes(value) {
  const diff = Math.round((new Date(value) - Date.now()) / 60_000)
  if (diff === 0) return t('即將')
  if (getCurrentLanguage() === 'zh-TW') {
    if (diff > 0) return diff >= 60 ? `${Math.floor(diff / 60)} 小時 ${diff % 60} 分後` : `${diff} 分鐘後`
    return `${-diff} 分鐘前`
  }
  const unit = Math.abs(diff) >= 60 ? 'hour' : 'minute'
  const amount = unit === 'hour' ? Math.round(diff / 60) : diff
  return new Intl.RelativeTimeFormat(getIntlLocale(), { numeric: 'auto' }).format(amount, unit)
}

// datetime-local 欄位使用的本地時間字串
export function toLocalInput(date) {
  const d = new Date(date)
  d.setSeconds(0, 0)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const formatPrice = (amount) => `NT$${Number(amount).toLocaleString('en-US')}`
// 只有從菜單下單的餐點有價格；沒有價格的舊訂單回傳 null
export const itemsTotal = (items) => (items.every((i) => Number.isInteger(i.price)) ? items.reduce((sum, i) => sum + i.price * i.quantity, 0) : null)

export const itemsSummary = (items) => items.map((i) => `${i.name} ×${i.quantity}`).join('、')
