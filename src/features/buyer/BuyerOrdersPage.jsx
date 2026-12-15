import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { useLiveQuery } from '../../components/useAsync'
import { formatDateTime, itemsSummary } from '../../lib/format'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api } from '../../services/api'

export function BuyerOrdersPage() {
  const { data, error, loading } = useLiveQuery(() => api.listMyHistory())
  return (
    <>
      <Link to="/buyer" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回 Buyer')}</Link>
      <h1 className="page-title">{t('我的訂單')}</h1>
      {loading && <Loading>{t('讀取中…')}</Loading>}
      <Feedback>{error}</Feedback>
      {data && data.as_buyer.length === 0 && <p className="muted">{t('還沒有訂單紀錄。')}<Link to="/buyer">{t('瀏覽代買團')}</Link></p>}
      <div className="stack workspace-section">
        {data?.as_buyer.map((order) => (
          <Link key={order.id} to={`/buyer/runs/${order.run_id}`} className="panel history-row">
            <div className="run-card-head">
              <h3>{restaurantName(order.run.restaurant)}</h3>
              <StatusBadge status={order.status} kind="order" />
            </div>
            <span>{itemsSummary(order.items)}</span>
            <span className="muted small">Helper {order.run.helper.name}・{t(order.run.pickup_location.name)}・{formatDateTime(order.created_at)}</span>
          </Link>
        ))}
      </div>
    </>
  )
}
