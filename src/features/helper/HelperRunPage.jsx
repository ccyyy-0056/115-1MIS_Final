import { ArrowLeft, Ban, CheckCheck, FastForward, MessageCircle, PackageCheck, Pencil, ShoppingCart, Square } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useDialog } from '../../components/Dialog'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { formatPrice, itemsTotal } from '../../lib/format'
import { getIntlLocale, translate as t } from '../../lib/i18n'
import { api, isDemoMode } from '../../services/api'
import { demoTools } from '../../services/api/demoBackend'
import { ReportDisputeButton } from '../points/ReportDisputeButton'

function aggregate(orders) {
  const map = new Map()
  for (const order of orders.filter((o) => !['CANCELLED'].includes(o.status))) {
    for (const item of order.items) map.set(item.name, (map.get(item.name) ?? 0) + item.quantity)
  }
  return [...map.entries()]
}

// 組員 F：Helper 端逐筆輸入 Buyer 出示的四位數驗證碼
function VerifyForm({ order }) {
  const { pending, error, run } = useAction()
  const [result, setResult] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const code = new FormData(form).get('code').trim()
    const r = await run(() => api.verifyPickup(order.id, code))
    if (!r) return
    if (r.ok && r.earned_hearts > 0) setResult({ tone: 'success', text: t('驗證成功，交易完成，累計滿 3 筆訂單，獲得 1 顆愛心！') })
    else if (r.ok && r.contribution_counted) setResult({ tone: 'success', text: t('驗證成功，已計入累計進度 {progress}/3。', { progress: r.helper_progress }) })
    else if (r.ok && r.contribution_counted === false) setResult({ tone: 'success', text: t('驗證成功，這筆訂單未重複計入累計。') })
    else if (r.ok) setResult({ tone: 'success', text: t('驗證成功，交易完成。') })
    else if (r.locked_until) setResult({ tone: 'error', text: t('錯誤次數過多，已暫時鎖定至 {time}。', { time: new Date(r.locked_until).toLocaleTimeString(getIntlLocale(), { hour: '2-digit', minute: '2-digit' }) }) })
    else setResult({ tone: 'error', text: t('驗證碼錯誤，還可以再試 {attempts} 次。', { attempts: r.remaining_attempts }) })
    form.reset()
  }

  return (
    <form className="verify-form" onSubmit={handleSubmit}>
      <label htmlFor={`code-${order.id}`}>{t('輸入 {name} 的取餐驗證碼', { name: order.buyer.name })}</label>
      <div className="verify-row">
        <input id={`code-${order.id}`} name="code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required autoComplete="off" />
        <button className="button button--primary" disabled={pending}><PackageCheck size={18} aria-hidden="true" />{pending ? t('驗證中…') : t('確認交貨')}</button>
      </div>
      <Feedback>{error}</Feedback>
      {result && <Feedback tone={result.tone}>{result.text}</Feedback>}
    </form>
  )
}

export function HelperRunPage() {
  const { runId } = useParams()
  const { data, error, loading } = useLiveQuery(() => api.getRunDetail(runId), [runId])
  const action = useAction()
  const { confirm } = useDialog()

  if (loading) return <Loading>{t('讀取代買團中…')}</Loading>
  if (error) return <Feedback>{error}</Feedback>
  if (data.viewer_role !== 'HELPER') return <Feedback>{t('只有發起這個代買團的 Helper 可以管理。')}</Feedback>

  const { run, orders } = data
  const live = orders.filter((o) => o.status !== 'CANCELLED')
  const joined = orders.filter((o) => o.status === 'JOINED')
  const act = (fn, dialog) => async () => {
    if (dialog && !await confirm(dialog)) return
    action.run(fn)
  }
  const ended = ['COMPLETED', 'CANCELLED'].includes(run.status)

  return (
    <>
      <Link to="/helper" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回 Helper')}</Link>
      <h1 className="page-title">{t('管理代買團')}</h1>
      <RunCard run={run} action={
        <div className="button-row button-row--start">
          <Link className="button button--secondary" to={`/runs/${run.id}/chat`}><MessageCircle size={18} aria-hidden="true" />{t('群組聊天室')}</Link>
          {run.status === 'OPEN' && live.length === 0 && <Link className="button button--secondary" to={`/helper/create?edit=${run.id}`}><Pencil size={17} aria-hidden="true" />{t('修改條件')}</Link>}
        </div>
      } />

      <section className="panel workspace-section stack">
        <h2>{t('代買進度')}</h2>
        <ol className="progress">
          {['OPEN', 'CLOSED', 'PURCHASING', 'READY', 'COMPLETED'].map((s, i, all) => {
            const at = all.indexOf(run.status)
            return <li key={s} className={run.status === 'CANCELLED' ? '' : i < at ? 'done' : i === at ? 'current' : ''}><StatusBadge status={s} /></li>
          })}
        </ol>
        <Feedback>{action.error}</Feedback>
        {!ended && (
          <div className="button-row button-row--start">
            {run.status === 'OPEN' && <button className="button button--secondary" disabled={action.pending} onClick={act(() => api.closeRun(run.id), { title: t('提早停止接單？'), message: t('停止接單後不會重新開放。'), confirmLabel: t('停止接單'), cancelLabel: t('繼續接單') })}><Square size={17} aria-hidden="true" />{t('提早停止接單')}</button>}
            {['OPEN', 'CLOSED'].includes(run.status) && joined.length > 0 && <button className="button button--primary" disabled={action.pending} onClick={act(() => api.startPurchasing(run.id), { title: t('開始購餐？'), message: t('開始後將停止接單，訂單內容會鎖定。'), confirmLabel: t('開始購餐'), cancelLabel: t('再等一下') })}><ShoppingCart size={18} aria-hidden="true" />{t('開始購餐')}</button>}
            {run.status === 'PURCHASING' && <button className="button button--primary" disabled={action.pending} onClick={act(() => api.markReady(run.id))}><CheckCheck size={18} aria-hidden="true" />{t('餐點已買好，通知取餐')}</button>}
            {['OPEN', 'CLOSED'].includes(run.status) && <button className="button button--danger" disabled={action.pending} onClick={act(() => api.cancelRun(run.id), { title: t('取消整個代買團？'), message: t('所有 Buyer 的預扣愛心都會退回。'), confirmLabel: t('取消代買團'), cancelLabel: t('先保留'), tone: 'danger' })}><Ban size={17} aria-hidden="true" />{t('取消代買團')}</button>}
          </div>
        )}
        {ended && <p className="muted">{t('代買團已{status}，聊天室已封存為唯讀。你可以再發起新的代買團。', { status: t(run.status === 'COMPLETED' ? '已結束' : '已取消') })}</p>}
        {isDemoMode && !ended && (
          <details className="demo-tools">
            <summary><FastForward size={15} aria-hidden="true" />{t('Demo：模擬時間經過')}</summary>
            <div className="button-row button-row--start">
              {run.status === 'OPEN' && <button className="button button--secondary" onClick={() => demoTools.fastForward(run.id, 'deadline')}>{t('快轉到收單截止')}</button>}
              <button className="button button--secondary" onClick={() => demoTools.fastForward(run.id, 'timeout')}>{t('快轉到取餐逾時 60 分鐘')}</button>
            </div>
          </details>
        )}
      </section>

      <section className="panel workspace-section stack">
        <h2>{t('彙整購餐清單')}</h2>
        {aggregate(live).length === 0 ? <p className="muted">{t('還沒有 Buyer 加入。')}</p> : (
          <ul className="shopping-list">
            {aggregate(live).map(([name, qty]) => <li key={name}><span>{name}</span><strong>×{qty}</strong></li>)}
          </ul>
        )}
      </section>

      <section className="workspace-section">
        <h2>{t('Buyer 訂單（{count}/{max}）', { count: live.length, max: run.max_orders })}</h2>
        <div className="stack">
          {orders.length === 0 && <p className="muted">{t('等待同學加入中…')}</p>}
          {orders.map((order) => (
            <article key={order.id} className={`panel order-card ${order.status === 'CANCELLED' ? 'order-card--muted' : ''}`}>
              <div className="run-card-head">
                <h3>{order.buyer.name}</h3>
                <StatusBadge status={order.status} kind="order" />
              </div>
              <ul className="item-list">
                {order.items.map((item, i) => <li key={i}><strong>{item.name} ×{item.quantity}</strong>{item.price && <span className="muted">　{formatPrice(item.price * item.quantity)}</span>}{item.note && <span className="muted">　{item.note}</span>}</li>)}
              </ul>
              {itemsTotal(order.items) !== null && <p className="menu-total">{t('合計')} {formatPrice(itemsTotal(order.items))}</p>}
              {order.dispute?.status === 'OPEN' && <Feedback>{t('異常待處理：{reason}', { reason: t(order.dispute.reason) })}</Feedback>}
              {order.status === 'READY' && <VerifyForm order={order} />}
              {['JOINED', 'PURCHASING', 'READY'].includes(order.status) && <ReportDisputeButton orderId={order.id} />}
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
