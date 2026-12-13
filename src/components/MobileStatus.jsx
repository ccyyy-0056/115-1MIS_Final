import { BatteryFull, Signal, Wifi } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getIntlLocale } from '../lib/i18n'

function currentTime() {
  return new Intl.DateTimeFormat(getIntlLocale(), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())
}

export function MobileStatus() {
  const [time, setTime] = useState(currentTime)

  useEffect(() => {
    const timer = window.setInterval(() => setTime(currentTime()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="mobile-status" aria-hidden="true">
      <span>{time}</span>
      <div className="mobile-status-icons">
        <Signal size={14} strokeWidth={2.8} />
        <Wifi size={15} strokeWidth={2.8} />
        <BatteryFull size={18} strokeWidth={2.2} />
      </div>
    </div>
  )
}
