import { Clock, MapPin, UserRound, UsersRound } from 'lucide-react'
import { formatTime, relativeMinutes } from '../lib/format'
import { StatusBadge } from './StatusBadge'

// 代買團摘要卡：Buyer 瀏覽列表、Helper 管理頁、歷史紀錄共用
export function RunCard({ run, action, showStatus = true }) {
  return (
    <article className="run-card">
      <div className="run-card-head">
        <div>
          <h3>{run.restaurant.name}</h3>
          <span className="muted small">{run.restaurant.category}</span>
        </div>
        {showStatus && <StatusBadge status={run.status} />}
      </div>
      <dl className="run-facts">
        <div><dt><UserRound size={15} aria-hidden="true" />Helper</dt><dd>{run.helper.name}</dd></div>
        <div><dt><MapPin size={15} aria-hidden="true" />取餐地點</dt><dd>{run.pickup_location.name}</dd></div>
        <div><dt><Clock size={15} aria-hidden="true" />取餐時間</dt><dd>{formatTime(run.pickup_time)}</dd></div>
        <div><dt><Clock size={15} aria-hidden="true" />收單截止</dt><dd>{formatTime(run.order_deadline)}{run.status === 'OPEN' && <span className="muted small">（{relativeMinutes(run.order_deadline)}）</span>}</dd></div>
        <div><dt><UsersRound size={15} aria-hidden="true" />名額</dt><dd>{run.active_count}/{run.max_orders}・剩 {run.remaining} 位</dd></div>
      </dl>
      {run.notes && <p className="run-notes">{run.notes}</p>}
      {action}
    </article>
  )
}
