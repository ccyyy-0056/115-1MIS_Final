import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { useDialog } from '../../components/Dialog'
import { Feedback, Loading } from '../../components/Feedback'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { formatDateTime, itemsSummary } from '../../lib/format'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api, isDemoMode } from '../../services/api'

function DisputeCard({ dispute }) {
  const { pending, error, run } = useAction()
  const { confirm } = useDialog()
  async function resolve(resolution) {
    const refund = resolution === 'REFUND_BUYER'
    const note = await confirm({
      title: t(refund ? '愛心退回 Buyer' : '愛心發放給 Helper'),
      input: { label: t('處理原因（會記錄在愛心紀錄中）'), defaultValue: t(refund ? '雙方同意退回愛心' : '已確認完成交貨') },
      confirmLabel: t('確認結案'),
    })
    if (note === null) return
    run(() => api.resolveDispute(dispute.id, resolution, note))
  }
  return (
    <article className="panel stack">
      <div className="run-card-head">
        <h3>{restaurantName(dispute.run.restaurant)}</h3>
        <span className="muted small">{formatDateTime(dispute.created_at)}</span>
      </div>
      <p><strong>{t('回報者：')}</strong>{dispute.reporter_name === '系統' ? t('系統') : dispute.reporter_name}　<strong>{t('原因：')}</strong>{t(dispute.reason)}</p>
      <p className="muted small">Buyer {dispute.order.buyer.name}・Helper {dispute.run.helper.name}・{itemsSummary(dispute.order.items)}</p>
      <Feedback>{error}</Feedback>
      <div className="button-row button-row--start">
        <button className="button button--secondary" disabled={pending} onClick={() => resolve('REFUND_BUYER')}>{t('愛心退回 Buyer')}</button>
        <button className="button button--primary" disabled={pending} onClick={() => resolve('PAY_HELPER')}>{t('愛心發放給 Helper')}</button>
      </div>
    </article>
  )
}

// 組員 F：管理者結案。正式環境由指定管理者透過 resolve_dispute 函式處理（app_admins 名單控管）。
export function AdminDisputesPage() {
  const { data, error, loading } = useLiveQuery(() => api.listOpenDisputes())
  return (
    <>
      <Link to="/account" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回帳號')}</Link>
      <h1 className="page-title"><ShieldCheck size={26} aria-hidden="true" /> {t('異常訂單處理')}</h1>
      {isDemoMode && <p className="muted small">{t('Demo 中以「系統管理者」帳號操作；正式版由管理者在 Supabase 以 resolve_dispute 函式結案。')}</p>}
      {loading && <Loading>{t('讀取中…')}</Loading>}
      <Feedback>{error}</Feedback>
      {data?.length === 0 && <p className="panel muted">{t('目前沒有待處理的異常訂單。')}</p>}
      <div className="stack workspace-section">{data?.map((d) => <DisputeCard key={d.id} dispute={d} />)}</div>
    </>
  )
}
