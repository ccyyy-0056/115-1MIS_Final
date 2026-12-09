import { ArrowLeft, Coins, Lock } from 'lucide-react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { useLiveQuery } from '../../components/useAsync'
import { formatDateTime } from '../../lib/format'
import { pointKinds } from '../../lib/status'
import { api } from '../../services/api'
import { useMyStatus } from '../status/StatusProvider'

export function WalletSummary() {
  const { status } = useMyStatus()
  if (!status?.wallet) return null
  return (
    <div className="wallet-summary">
      <div><Coins size={20} aria-hidden="true" /><span>可用點數</span><strong>{status.wallet.available}</strong></div>
      <div><Lock size={20} aria-hidden="true" /><span>預扣中</span><strong>{status.wallet.held}</strong></div>
    </div>
  )
}

// 組員 F：點數錢包與完整異動歷程
export function WalletPage() {
  const { data, error, loading } = useLiveQuery(() => api.listPointTransactions())
  return (
    <>
      <Link to="/account" className="back-link"><ArrowLeft size={18} aria-hidden="true" />返回帳號</Link>
      <h1 className="page-title">點數錢包</h1>
      <WalletSummary />
      <p className="muted small workspace-section">點數只用於交換代買服務，不代表餐點價格，也不能轉贈、購買或兌現。餐費由雙方於交貨時自行結清。</p>
      <section className="workspace-section">
        <h2>點數異動紀錄</h2>
        {loading && <Loading>讀取中…</Loading>}
        <Feedback>{error}</Feedback>
        <ul className="ledger">
          {data?.map((t) => (
            <li key={t.id}>
              <div><strong>{pointKinds[t.kind] ?? t.kind}</strong><span className="muted small">{t.note}・{formatDateTime(t.created_at)}</span></div>
              <div className="ledger-delta">
                {t.delta_available !== 0 && <span className={t.delta_available > 0 ? 'plus' : 'minus'}>可用 {t.delta_available > 0 ? '+' : ''}{t.delta_available}</span>}
                {t.delta_held !== 0 && <span className="muted">預扣 {t.delta_held > 0 ? '+' : ''}{t.delta_held}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
