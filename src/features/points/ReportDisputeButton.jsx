import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Feedback } from '../../components/Feedback'
import { useAction } from '../../components/useAsync'
import { api } from '../../services/api'

// 組員 F：回報交易問題。訂單轉為 DISPUTED，預扣點數凍結，等待管理者結案。
export function ReportDisputeButton({ orderId }) {
  const [open, setOpen] = useState(false)
  const { pending, error, run } = useAction()

  async function handleSubmit(event) {
    event.preventDefault()
    const reason = new FormData(event.currentTarget).get('reason')
    const id = await run(() => api.reportDispute(orderId, reason))
    if (id) setOpen(false)
  }

  if (!open) {
    return <button type="button" className="link-button" onClick={() => setOpen(true)}><TriangleAlert size={15} aria-hidden="true" />回報交易問題</button>
  }
  return (
    <form className="form-stack dispute-form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor={`reason-${orderId}`}>遇到什麼問題？</label>
        <textarea id={`reason-${orderId}`} name="reason" rows={2} maxLength={300} required placeholder="例如：約定地點等不到人、餐點完全無法提供" />
      </div>
      <p className="muted small">送出後這筆訂單的點數會凍結，由管理者確認後結案。</p>
      <Feedback>{error}</Feedback>
      <div className="button-row">
        <button type="button" className="button button--secondary" onClick={() => setOpen(false)}>取消</button>
        <button className="button button--danger" disabled={pending}>{pending ? '送出中…' : '送出回報'}</button>
      </div>
    </form>
  )
}
