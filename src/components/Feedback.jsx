import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'
import { translate as t } from '../lib/i18n'

export function Feedback({ children, tone = 'error' }) {
  if (!children) return null
  const Icon = tone === 'success' ? CircleCheck : CircleAlert
  return (
    <div className={`feedback feedback--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" size={19} />
      <span>{typeof children === 'string' ? t(children) : children}</span>
    </div>
  )
}

export function Loading({ children, fullscreen = false }) {
  return (
    <div className={fullscreen ? 'loading loading--full' : 'loading'} role="status">
      <LoaderCircle className="spinner" aria-hidden="true" size={20} />
      {typeof children === 'string' ? t(children) : children}
    </div>
  )
}
