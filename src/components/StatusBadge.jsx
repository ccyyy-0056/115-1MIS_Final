import { orderStatus, runStatus } from '../lib/status'

export function StatusBadge({ status, kind = 'run' }) {
  const meta = (kind === 'run' ? runStatus : orderStatus)[status] ?? { label: status, tone: 'gray' }
  return <span className={`badge badge--${meta.tone}`}>{meta.label}</span>
}
