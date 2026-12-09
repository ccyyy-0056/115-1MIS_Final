import { ReceiptText, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RoleHome } from '../../components/RoleHome'
import { RunCard } from '../../components/RunCard'
import { useLiveQuery } from '../../components/useAsync'
import { api } from '../../services/api'
import { useAuth } from '../auth/AuthProvider'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'

export const buyerOrdersFeature = {
  to: '/buyer/orders', icon: ReceiptText, title: '我的訂單', description: '查看進行中及歷史購餐紀錄。',
}

function joinBlock(run, status, userId) {
  if (run.helper.id === userId) return '這是你發起的代買團'
  if (status?.participation) return '已有進行中的交易'
  if (run.remaining <= 0) return '已額滿'
  if ((status?.wallet?.available ?? 0) < (status?.settings?.join_cost_points ?? 1)) return '點數不足'
  return ''
}

export function BuyerPage() {
  const { status } = useMyStatus()
  const { data: runs, error, loading } = useLiveQuery(() => api.listOpenRuns())
  const [query, setQuery] = useState('')
  const p = status?.participation
  const { user } = useAuth()
  const filtered = (runs ?? []).filter((r) => `${r.restaurant.name}${r.restaurant.category}${r.pickup_location.name}${r.helper.name}`.includes(query.trim()))

  let primary = null
  if (p?.role === 'BUYER') primary = <Link className="button button--primary" to={`/buyer/runs/${p.run_id}`}><ReceiptText size={19} aria-hidden="true" />查看目前訂單</Link>
  else if (p) primary = <p className="hint">{participationBlockReason(status)} <Link to={`/helper/runs/${p.run_id}`}>管理目前代買團</Link></p>

  return (
    <RoleHome role="Buyer 購餐者" description="今天想吃什麼？加入同學的代買團，每筆訂單使用 1 點。" primary={primary} features={[buyerOrdersFeature]}>
      <section className="workspace-section" aria-labelledby="runs-heading">
        <div className="section-heading">
          <h2 id="runs-heading">開放中的代買團</h2>
          <label className="search-box">
            <Search size={17} aria-hidden="true" />
            <input type="search" placeholder="搜尋餐廳、地點" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="搜尋代買團" />
          </label>
        </div>
        {loading && <Loading>讀取代買團中…</Loading>}
        <Feedback>{error}</Feedback>
        {runs && filtered.length === 0 && <p className="panel muted">目前沒有開放接單的代買團。也可以到 Helper 自己發起一團！</p>}
        <div className="run-grid">
          {filtered.map((run) => {
            const reason = joinBlock(run, status, user.id)
            const own = run.helper.id === user.id
            return (
              <RunCard key={run.id} run={run} showStatus={false} action={
                <div className="run-card-action">
                  <span className="muted small">加入需 {status?.settings?.join_cost_points ?? 1} 點</span>
                  {own ? <Link className="button button--secondary" to={`/helper/runs/${run.id}`}>管理我的團</Link>
                    : reason ? <button className="button button--secondary" disabled>{reason}</button>
                    : <Link className="button button--primary" to={`/buyer/runs/${run.id}/join`}>加入代買團</Link>}
                </div>
              } />
            )
          })}
        </div>
      </section>
    </RoleHome>
  )
}
