import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { useLiveQuery } from '../../components/useAsync'
import { formatDateTime } from '../../lib/format'
import { translate as tr } from '../../lib/i18n'
import { pointKinds } from '../../lib/status'
import { api } from '../../services/api'

// 組員 F：愛心紀錄與完整異動歷程
export function WalletPage() {
  const { data, error, loading } = useLiveQuery(() => api.listPointTransactions())
  return (
    <>
      <Link to="/account" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{tr('返回帳號')}</Link>
      <h1 className="page-title">{tr('愛心紀錄')}</h1>
      <p className="muted small workspace-section">{tr('愛心只用於交換代買服務，不代表餐點價格，也不能轉贈、購買或兌現。餐費由雙方於交貨時自行結清。')}</p>
      <section className="workspace-section">
        <h2>{tr('愛心異動紀錄')}</h2>
        {loading && <Loading>{tr('讀取中…')}</Loading>}
        <Feedback>{error}</Feedback>
        <ul className="ledger">
          {data?.map((t) => (
            <li key={t.id}>
              <div><strong>{translate(pointKinds[t.kind] ?? t.kind)}</strong><span className="muted small">{translate(t.note)}・{formatDateTime(t.created_at)}</span></div>
              <div className="ledger-delta">
                {t.delta_available !== 0 && <span className={t.delta_available > 0 ? 'plus' : 'minus'}>{tr('愛心')} {t.delta_available > 0 ? '+' : ''}{t.delta_available}</span>}
                {t.delta_held !== 0 && <span className="muted">{tr('預扣')} {t.delta_held > 0 ? '+' : ''}{t.delta_held}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
