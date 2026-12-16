import { ArrowLeft, Heart } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { api } from '../../services/api'
import { translate as t } from '../../lib/i18n'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'
import { OrderForm } from './OrderForm'

export function JoinRunPage() {
  const { runId } = useParams()
  const navigate = useNavigate()
  const { status } = useMyStatus()
  const { data, error, loading } = useLiveQuery(() => api.getRunDetail(runId), [runId])
  const action = useAction()

  if (loading || !status) return <Loading>{t('讀取代買團中…')}</Loading>
  if (error) return <Feedback>{error}</Feedback>

  const cost = status.settings?.join_cost_points ?? 1
  const blocked = status.participation ? participationBlockReason(status) : ''

  async function join(items) {
    const orderId = await action.run(() => api.joinRun(runId, items))
    if (orderId) navigate(`/buyer/runs/${runId}`, { replace: true })
  }

  return (
    <>
      <Link to="/buyer" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回 Buyer')}</Link>
      <h1 className="page-title">{t('加入代買團')}</h1>
      <RunCard run={data.run} />
      <section className="panel workspace-section">
        <h2>{t('填寫購餐需求')}</h2>
        <p className="muted small">{t('加入後即成立正式訂單，不需 Helper 審核。截止前且 Helper 尚未開始購餐時可以修改或取消。')}</p>
        {blocked && <Feedback>{blocked}</Feedback>}
        <OrderForm menu={data.run.menu} maxItems={status.settings?.max_items_per_order ?? 2} submitLabel={t('確認加入（預扣 {cost} 顆愛心）', { cost })}
          pending={action.pending || Boolean(blocked)} onSubmit={join}>
          <p className="reward-note"><Heart className="heart-icon" size={17} fill="currentColor" aria-hidden="true" />{t('目前可用 {hearts} 顆愛心。加入後預扣 {cost} 顆，完成交易後消耗；取消則退回。', { hearts: status.wallet.hearts ?? status.wallet.available, cost })}</p>
          <Feedback>{action.error}</Feedback>
        </OrderForm>
      </section>
    </>
  )
}
