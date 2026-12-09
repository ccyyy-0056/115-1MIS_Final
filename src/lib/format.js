const timeFormat = new Intl.DateTimeFormat('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
const dateTimeFormat = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

export const formatTime = (value) => (value ? timeFormat.format(new Date(value)) : '—')
export const formatDateTime = (value) => (value ? dateTimeFormat.format(new Date(value)) : '—')

export function relativeMinutes(value) {
  const diff = Math.round((new Date(value) - Date.now()) / 60_000)
  if (diff > 0) return diff >= 60 ? `${Math.floor(diff / 60)} 小時 ${diff % 60} 分後` : `${diff} 分鐘後`
  if (diff === 0) return '即將'
  return `${-diff} 分鐘前`
}

// datetime-local 欄位使用的本地時間字串
export function toLocalInput(date) {
  const d = new Date(date)
  d.setSeconds(0, 0)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const itemsSummary = (items) => items.map((i) => `${i.name} ×${i.quantity}`).join('、')
