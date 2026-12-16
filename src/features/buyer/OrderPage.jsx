import { ArrowLeft, Ban, KeyRound, MessageCircle, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useDialog } from '../../components/Dialog'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { formatDateTime, formatPrice, itemsTotal } from '../../lib/format'
import { translate as t } from '../../lib/i18n'
import { ORDER_STEPS } from '../../lib/status'
import { api } from '../../services/api'
import { ReportDisputeButton } from '../points/ReportDisputeButton'
import { useMyStatus } from '../status/StatusProvider'
import { OrderForm } from './OrderForm'

// 組員 F：驗證碼只顯示在 Buyer 自己的訂單頁，不會出現在聊天室
function PickupCode({ orderId, ready }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    api.getPickupCode(orderId).then(setCode, () => setCode(''))
  }, [orderId])
  if (!code) return null
  return (
    <div className={`pickup-code ${ready ? 'pickup-code--ready' : ''}`}>
      <span><KeyRound size={18} aria-hidden="true" />{t('取餐驗證碼')}</span>
      <strong aria-label={`${t('驗證碼')} ${code.split('').join(' ')}`}>{code}</strong>
      <p>{ready ? t('餐點已買好！碰面時把這組號碼給 Helper 輸入，即完成交貨。') : t('取餐時出示給 Helper。請勿提前告訴別人。')}</p>
    </div>
  )
}

export function OrderPage() {
  const { runId } = useParams()
  const { status } = useMyStatus()
  const { data, error, loading } = useLiveQuery(() => api.getRunDetail(runId), [runId])
  const [editing, setEditing] = useState(false)
  const action = useAction()
  const { confirm } = useDialog()

  if (loading) return <Loading>{t('讀取訂單中…')}</Loading>
  if (error) return <Feedback>{error}</Feedback>
  const { run, my_order: order } = data
  if (!order) return <Feedback>{t('你沒有加入這個代買團。')}</Feedback>

  const editable = order.status === 'JOINED' && run.status === 'OPEN' && new Date(run.order_deadline) > new Date()
  const stepIndex = ORDER_STEPS.indexOf(order.status)
  const live = ['JOINED', 'PURCHASING', 'READY'].includes(order.status)

  async function save(items) {
    const ok = await action.run(() => api.updateOrder(order.id, items).then(() => true))
    if (ok) setEditing(false)
  }
  async function cancel() {
    const ok = await confirm({ title: t('取消這筆訂單？'), message: t('預扣的 1 顆愛心會退回。'), confirmLabel: t('取消訂單'), cancelLabel: t('先保留'), tone: 'danger' })
    if (ok) action.run(() => api.cancelOrder(order.id))
  }

  return (
    <>
      <Link to="/buyer" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回 Buyer')}</Link>
      <div className="section-heading">
        <h1 className="page-title">{t('我的訂單')}</h1>
        <StatusBadge status={order.status} kind="order" />
      </div>

      {live && <PickupCode orderId={order.id} ready={order.status === 'READY'} />}
      {order.status === 'COMPLETED' && <Feedback tone="success">{t('交易完成！已消耗預扣的 1 顆愛心。你可以再加入或發起新的代買團。')}</Feedback>}
      {order.status === 'CANCELLED' && <Feedback tone="success">{t('訂單已取消，預扣愛心已退回。')}</Feedback>}
      {order.dispute && (
        <Feedback tone={order.dispute.status === 'OPEN' ? 'error' : 'success'}>
          {order.dispute.status === 'OPEN'
            ? t('異常待處理：{reason}（愛心凍結中，等待管理者結案）', { reason: t(order.dispute.reason) })
            : t('管理者已結案：{resolution}{note}', {
              resolution: t(order.dispute.resolution === 'REFUND_BUYER' ? '愛心退回給你' : '愛心發放給 Helper'),
              note: order.dispute.resolution_note ? `（${order.dispute.resolution_note}）` : '',
            })}
        </Feedback>
      )}

      <section className="panel workspace-section stack">
        <h2>{t('交易進度')}</h2>
        <ol className="progress">
          {ORDER_STEPS.map((s, i) => <li key={s} className={stepIndex < 0 ? '' : i < stepIndex ? 'done' : i === stepIndex ? 'current' : ''}><StatusBadge status={s} kind="order" /></li>)}
        </ol>
        <p className="muted small">{t('預扣愛心：{amount}・加入時間 {time}', {
          amount: ['JOINED', 'PURCHASING', 'READY', 'DISPUTED'].includes(order.status)
            ? t('{count} 顆', { count: status?.settings?.join_cost_points ?? 1 })
            : t('0 顆'),
          time: formatDateTime(order.created_at),
        })}</p>
        <div className="button-row button-row--start">
          <Link className="button button--secondary" to={`/runs/${run.id}/chat`}><MessageCircle size={18} aria-hidden="true" />{t('群組聊天室')}</Link>
          {editable && !editing && <button className="button button--secondary" onClick={() => setEditing(true)}><Pencil size={17} aria-hidden="true" />{t('修改餐點')}</button>}
          {editable && <button className="button button--danger" disabled={action.pending} onClick={cancel}><Ban size={17} aria-hidden="true" />{t('取消訂單')}</button>}
        </div>
        {live && !editable && <p className="muted small">{t('已截止或 Helper 已開始購餐，無法自行修改或取消；臨時調整請透過聊天室協調。')}</p>}
        {live && <ReportDisputeButton orderId={order.id} />}
        <Feedback>{!editing && action.error}</Feedback>
      </section>

      <section className="panel workspace-section stack">
        <h2>{t('購餐需求')}</h2>
        {editing ? (
          <OrderForm menu={run.menu} initialItems={order.items} maxItems={status?.settings?.max_items_per_order ?? 2} submitLabel={t('儲存修改')} pending={action.pending} onSubmit={save}>
            <Feedback>{action.error}</Feedback>
            <button type="button" className="button button--secondary" onClick={() => setEditing(false)}>{t('放棄修改')}</button>
          </OrderForm>
        ) : (
          <>
            <ul className="item-list">
              {order.items.map((item, i) => <li key={i}><strong>{item.name} ×{item.quantity}</strong>{item.price && <span className="muted">　{formatPrice(item.price * item.quantity)}</span>}{item.note && <span className="muted">　{item.note}</span>}</li>)}
            </ul>
            {itemsTotal(order.items) !== null && <p className="menu-total">{t('合計')} {formatPrice(itemsTotal(order.items))}</p>}
          </>
        )}
      </section>

      <section className="workspace-section"><RunCard run={run} /></section>
    </>
  )
}
