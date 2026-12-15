import { ReceiptText, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RoleHome } from '../../components/RoleHome'
import { RunCard } from '../../components/RunCard'
import { useLiveQuery } from '../../components/useAsync'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api } from '../../services/api'
import { useAuth } from '../auth/AuthProvider'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'

export const buyerOrdersFeature = {
  to: '/buyer/orders', icon: ReceiptText, title: '我的訂單', description: '查看進行中及歷史購餐紀錄。',
}

function joinBlock(run, status, userId) {
  if (run.helper.id === userId) return t('這是你發起的代買團')
  if (status?.participation) return t('已有進行中的交易')
  if (run.remaining <= 0) return t('已額滿')
  const hearts = status?.wallet?.hearts ?? status?.wallet?.available ?? 0
  if (hearts <= 0 || hearts < (status?.settings?.join_cost_points ?? 1)) return t('愛心不足')
  return ''
}

export function BuyerPage() {
  const { status } = useMyStatus()
  const { data: runs, error, loading } = useLiveQuery(() => api.listOpenRuns())
  const [query, setQuery] = useState('')
  const p = status?.participation
  const { user } = useAuth()
  const filtered = (runs ?? []).filter((r) => `${restaurantName(r.restaurant)}${r.restaurant.category}${t(r.restaurant.category)}${r.pickup_location.name}${t(r.pickup_location.name)}${r.helper.name}`.includes(query.trim()))

  // Helper 開團期間（尚未結案）：Buyer 頁只顯示提示與「管理我的團」連結
  if (p?.role === 'HELPER') {
    return (
      <section className="panel helper-busy" aria-live="polite">
        <p>{t('您現在正在開團，開團期間不可加入其他團')}</p>
        <Link to={`/helper/runs/${p.run_id}`}>{t('管理我的團')}</Link>
      </section>
    )
  }

  let primary = null
  if (p?.role === 'BUYER') primary = <Link className="button button--primary" to={`/buyer/runs/${p.run_id}`}><ReceiptText size={19} aria-hidden="true" />{t('查看目前訂單')}</Link>
  else if (p) primary = <p className="hint">{t(participationBlockReason(status))} <Link to={`/helper/runs/${p.run_id}`}>{t('管理目前代買團')}</Link></p>

  return (
    <RoleHome role="Buyer 購餐者" description="今天想吃什麼？加入同學的代買團，完成交易會消耗 1 顆愛心。" primary={primary} features={[buyerOrdersFeature]}>
      <section className="workspace-section" aria-labelledby="runs-heading">
        <div className="section-heading">
          <h2 id="runs-heading">{t('開放中的代買團')}</h2>
          <label className="search-box">
            <Search size={17} aria-hidden="true" />
            <input type="search" placeholder={t('搜尋餐廳、地點')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('搜尋代買團')} />
          </label>
        </div>
        {loading && <Loading>{t('讀取代買團中…')}</Loading>}
        <Feedback>{error}</Feedback>
        {runs && filtered.length === 0 && <p className="panel muted">{t('目前沒有開放接單的代買團。也可以到 Helper 自己發起一團！')}</p>}
        <div className="run-grid">
          {filtered.map((run) => {
            const reason = joinBlock(run, status, user.id)
            const own = run.helper.id === user.id
            return (
              <RunCard key={run.id} run={run} showStatus={false} action={
                <div className="run-card-action">
                  <span className="muted small">{t('加入需 {cost} 顆愛心', { cost: status?.settings?.join_cost_points ?? 1 })}</span>
                  {own ? <Link className="button button--secondary" to={`/helper/runs/${run.id}`}>{t('管理我的團')}</Link>
                    : reason ? <button className="button button--secondary" disabled>{reason}</button>
                    : <Link className="button button--primary" to={`/buyer/runs/${run.id}/join`}>{t('加入代買團')}</Link>}
                </div>
              } />
            )
          })}
        </div>
      </section>
    </RoleHome>
  )
}
