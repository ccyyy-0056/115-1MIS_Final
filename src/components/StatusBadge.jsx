import { orderStatus, runStatus } from '../lib/status'
import { translate as t } from '../lib/i18n'

export function StatusBadge({ status, kind = 'run' }) {
  const meta = (kind === 'run' ? runStatus : orderStatus)[status] ?? { label: status, tone: 'gray' }
  return <span className={`badge badge--${meta.tone}`}>{t(meta.label)}</span>
}
