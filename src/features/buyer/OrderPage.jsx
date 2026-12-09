import { ArrowLeft, Ban, KeyRound, MessageCircle, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { formatDateTime } from '../../lib/format'
import { ORDER_STEPS } from '../../lib/status'
import { api } from '../../services/api'
import { ReportDisputeButton } from '../points/ReportDisputeButton'
import { useMyStatus } from '../status/StatusProvider'
import { OrderItemsForm } from './OrderItemsForm'

// 組員 F：驗證碼只顯示在 Buyer 自己的訂單頁，不會出現在聊天室
function PickupCode({ orderId, ready }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    api.getPickupCode(orderId).then(setCode, () => setCode(''))
  }, [orderId])
  if (!code) return null
  return (
    <div className={`pickup-code ${ready ? 'pickup-code--ready' : ''}`}>
      <span><KeyRound size={18} aria-hidden="true" />取餐驗證碼</span>
      <strong aria-label={`驗證碼 ${code.split('').join(' ')}`}>{code}</strong>
      <p>{ready ? '餐點已買好！碰面時把這組號碼給 Helper 輸入，即完成交貨。' : '取餐時出示給 Helper。請勿提前告訴別人。'}</p>
    </div>
  )
}

export function OrderPage() {
  const { runId } = useParams()
  const { status } = useMyStatus()
  const { data, error, loading } = useLiveQuery(() => api.getRunDetail(runId), [runId])
  const [editing, setEditing] = useState(false)
  const action = useAction()

  if (loading) return <Loading>讀取訂單中…</Loading>
  if (error) return <Feedback>{error}</Feedback>
  const { run, my_order: order } = data
  if (!order) return <Feedback>你沒有加入這個代買團。</Feedback>

  const editable = order.status === 'JOINED' && run.status === 'OPEN' && new Date(run.order_deadline) > new Date()
  const stepIndex = ORDER_STEPS.indexOf(order.status)
  const live = ['JOINED', 'PURCHASING', 'READY'].includes(order.status)

  async function save(items) {
    const ok = await action.run(() => api.updateOrder(order.id, items).then(() => true))
    if (ok) setEditing(false)
  }
  function cancel() {
    if (window.confirm('確定取消訂單嗎？預扣的 1 點會退回。')) action.run(() => api.cancelOrder(order.id))
  }

  return (
    <>
      <Link to="/buyer" className="back-link"><ArrowLeft size={18} aria-hidden="true" />返回 Buyer</Link>
      <div className="section-heading">
        <h1 className="page-title">我的訂單</h1>
        <StatusBadge status={order.status} kind="order" />
      </div>

      {live && <PickupCode orderId={order.id} ready={order.status === 'READY'} />}
      {order.status === 'COMPLETED' && <Feedback tone="success">交易完成！預扣的 1 點已轉給 Helper，你可以再加入或發起新的代買團。</Feedback>}
      {order.status === 'CANCELLED' && <Feedback tone="success">訂單已取消，預扣點數已退回。</Feedback>}
      {order.dispute && (
        <Feedback tone={order.dispute.status === 'OPEN' ? 'error' : 'success'}>
          {order.dispute.status === 'OPEN'
            ? `異常待處理：${order.dispute.reason}（點數凍結中，等待管理者結案）`
            : `管理者已結案：${order.dispute.resolution === 'REFUND_BUYER' ? '點數退回給你' : '點數發放給 Helper'}${order.dispute.resolution_note ? `（${order.dispute.resolution_note}）` : ''}`}
        </Feedback>
      )}

      <section className="panel workspace-section stack">
        <h2>交易進度</h2>
        <ol className="progress">
          {ORDER_STEPS.map((s, i) => <li key={s} className={stepIndex < 0 ? '' : i < stepIndex ? 'done' : i === stepIndex ? 'current' : ''}><StatusBadge status={s} kind="order" /></li>)}
        </ol>
        <p className="muted small">預扣點數：{['JOINED', 'PURCHASING', 'READY', 'DISPUTED'].includes(order.status) ? `${status?.settings?.join_cost_points ?? 1} 點` : '0 點'}・加入時間 {formatDateTime(order.created_at)}</p>
        <div className="button-row button-row--start">
          <Link className="button button--secondary" to={`/runs/${run.id}/chat`}><MessageCircle size={18} aria-hidden="true" />群組聊天室</Link>
          {editable && !editing && <button className="button button--secondary" onClick={() => setEditing(true)}><Pencil size={17} aria-hidden="true" />修改餐點</button>}
          {editable && <button className="button button--danger" disabled={action.pending} onClick={cancel}><Ban size={17} aria-hidden="true" />取消訂單</button>}
        </div>
        {live && !editable && <p className="muted small">已截止或 Helper 已開始購餐，無法自行修改或取消；臨時調整請透過聊天室協調。</p>}
        {live && <ReportDisputeButton orderId={order.id} />}
        <Feedback>{!editing && action.error}</Feedback>
      </section>

      <section className="panel workspace-section stack">
        <h2>購餐需求</h2>
        {editing ? (
          <OrderItemsForm initialItems={order.items} maxItems={status?.settings?.max_items_per_order ?? 2} submitLabel="儲存修改" pending={action.pending} onSubmit={save}>
            <Feedback>{action.error}</Feedback>
            <button type="button" className="button button--secondary" onClick={() => setEditing(false)}>放棄修改</button>
          </OrderItemsForm>
        ) : (
          <ul className="item-list">
            {order.items.map((item, i) => <li key={i}><strong>{item.name} ×{item.quantity}</strong>{item.note && <span className="muted">　{item.note}</span>}</li>)}
          </ul>
        )}
      </section>

      <section className="workspace-section"><RunCard run={run} /></section>
    </>
  )
}
