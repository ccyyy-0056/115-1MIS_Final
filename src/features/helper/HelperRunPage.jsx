import { ArrowLeft, Ban, CheckCheck, FastForward, MessageCircle, PackageCheck, Pencil, ShoppingCart, Square } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { RunCard } from '../../components/RunCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction, useLiveQuery } from '../../components/useAsync'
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
    if (r.ok) setResult({ tone: 'success', text: '驗證成功，交易完成，已獲得 1 點。' })
    else if (r.locked_until) setResult({ tone: 'error', text: `錯誤次數過多，已暫時鎖定至 ${new Date(r.locked_until).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}。` })
    else setResult({ tone: 'error', text: `驗證碼錯誤，還可以再試 ${r.remaining_attempts} 次。` })
    form.reset()
  }

  return (
    <form className="verify-form" onSubmit={handleSubmit}>
      <label htmlFor={`code-${order.id}`}>輸入 {order.buyer.name} 的取餐驗證碼</label>
      <div className="verify-row">
        <input id={`code-${order.id}`} name="code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="0000" required autoComplete="off" />
        <button className="button button--primary" disabled={pending}><PackageCheck size={18} aria-hidden="true" />{pending ? '驗證中…' : '確認交貨'}</button>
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

  if (loading) return <Loading>讀取代買團中…</Loading>
  if (error) return <Feedback>{error}</Feedback>
  if (data.viewer_role !== 'HELPER') return <Feedback>只有發起這個代買團的 Helper 可以管理。</Feedback>

  const { run, orders } = data
  const live = orders.filter((o) => o.status !== 'CANCELLED')
  const joined = orders.filter((o) => o.status === 'JOINED')
  const act = (fn, confirmText) => () => {
    if (confirmText && !window.confirm(confirmText)) return
    action.run(fn)
  }
  const ended = ['COMPLETED', 'CANCELLED'].includes(run.status)

  return (
    <>
      <Link to="/helper" className="back-link"><ArrowLeft size={18} aria-hidden="true" />返回 Helper</Link>
      <h1 className="page-title">管理代買團</h1>
      <RunCard run={run} action={
        <div className="button-row button-row--start">
          <Link className="button button--secondary" to={`/runs/${run.id}/chat`}><MessageCircle size={18} aria-hidden="true" />群組聊天室</Link>
          {run.status === 'OPEN' && live.length === 0 && <Link className="button button--secondary" to={`/helper/create?edit=${run.id}`}><Pencil size={17} aria-hidden="true" />修改條件</Link>}
        </div>
      } />

      <section className="panel workspace-section stack">
        <h2>代買進度</h2>
        <ol className="progress">
          {['OPEN', 'CLOSED', 'PURCHASING', 'READY', 'COMPLETED'].map((s, i, all) => {
            const at = all.indexOf(run.status)
            return <li key={s} className={run.status === 'CANCELLED' ? '' : i < at ? 'done' : i === at ? 'current' : ''}><StatusBadge status={s} /></li>
          })}
        </ol>
        <Feedback>{action.error}</Feedback>
        {!ended && (
          <div className="button-row button-row--start">
            {run.status === 'OPEN' && <button className="button button--secondary" disabled={action.pending} onClick={act(() => api.closeRun(run.id), '停止接單後不會重新開放，確定嗎？')}><Square size={17} aria-hidden="true" />提早停止接單</button>}
            {['OPEN', 'CLOSED'].includes(run.status) && <button className="button button--primary" disabled={action.pending || joined.length === 0} onClick={act(() => api.startPurchasing(run.id), '開始購餐後將停止接單，訂單內容會鎖定。確定嗎？')}><ShoppingCart size={18} aria-hidden="true" />開始購餐</button>}
            {run.status === 'PURCHASING' && <button className="button button--primary" disabled={action.pending} onClick={act(() => api.markReady(run.id))}><CheckCheck size={18} aria-hidden="true" />餐點已買好，通知取餐</button>}
            {['OPEN', 'CLOSED'].includes(run.status) && <button className="button button--danger" disabled={action.pending} onClick={act(() => api.cancelRun(run.id), '取消整團會退回所有 Buyer 的預扣點數，確定嗎？')}><Ban size={17} aria-hidden="true" />取消代買團</button>}
          </div>
        )}
        {ended && <p className="muted">代買團已{run.status === 'COMPLETED' ? '結束' : '取消'}，聊天室已封存為唯讀。你可以再發起新的代買團。</p>}
        {isDemoMode && !ended && (
          <details className="demo-tools">
            <summary><FastForward size={15} aria-hidden="true" />Demo：模擬時間經過</summary>
            <div className="button-row button-row--start">
              {run.status === 'OPEN' && <button className="button button--secondary" onClick={() => demoTools.fastForward(run.id, 'deadline')}>快轉到收單截止</button>}
              <button className="button button--secondary" onClick={() => demoTools.fastForward(run.id, 'timeout')}>快轉到取餐逾時 60 分鐘</button>
            </div>
          </details>
        )}
      </section>

      <section className="panel workspace-section stack">
        <h2>彙整購餐清單</h2>
        {aggregate(live).length === 0 ? <p className="muted">還沒有 Buyer 加入。</p> : (
          <ul className="shopping-list">
            {aggregate(live).map(([name, qty]) => <li key={name}><span>{name}</span><strong>×{qty}</strong></li>)}
          </ul>
        )}
      </section>

      <section className="workspace-section">
        <h2>Buyer 訂單（{live.length}/{run.max_orders}）</h2>
        <div className="stack">
          {orders.length === 0 && <p className="muted">等待同學加入中…</p>}
          {orders.map((order) => (
            <article key={order.id} className={`panel order-card ${order.status === 'CANCELLED' ? 'order-card--muted' : ''}`}>
              <div className="run-card-head">
                <h3>{order.buyer.name}</h3>
                <StatusBadge status={order.status} kind="order" />
              </div>
              <ul className="item-list">
                {order.items.map((item, i) => <li key={i}><strong>{item.name} ×{item.quantity}</strong>{item.note && <span className="muted">　{item.note}</span>}</li>)}
              </ul>
              {order.dispute?.status === 'OPEN' && <Feedback>異常待處理：{order.dispute.reason}</Feedback>}
              {order.status === 'READY' && <VerifyForm order={order} />}
              {['JOINED', 'PURCHASING', 'READY'].includes(order.status) && <ReportDisputeButton orderId={order.id} />}
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
