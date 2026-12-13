import { ClipboardList, Plus, ReceiptText } from 'lucide-react'
import { Link } from 'react-router'
import { RoleHome } from '../../components/RoleHome'
import { translate as t } from '../../lib/i18n'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'

export const helperRunsFeature = {
  to: '/helper/runs', icon: ClipboardList, title: '我的代買團', description: '查看進行中及歷史代買紀錄。',
}

export function HelperPage() {
  const { status } = useMyStatus()
  const p = status?.participation

  let primary
  if (p?.role === 'HELPER') {
    primary = <Link className="button button--primary" to={`/helper/runs/${p.run_id}`}><ClipboardList size={19} aria-hidden="true" />{t('管理目前代買團')}</Link>
  } else if (p?.role === 'BUYER') {
    primary = (
      <>
        <button type="button" className="button button--primary" disabled><Plus size={19} aria-hidden="true" />{t('發起代買團')}</button>
        <p className="hint">{t(participationBlockReason(status))} <Link to={`/buyer/runs/${p.run_id}`}>{t('查看目前訂單')}</Link></p>
      </>
    )
  } else {
    primary = <Link className="button button--primary" to="/helper/create"><Plus size={19} aria-hidden="true" />{t('發起代買團')}</Link>
  }

  return (
    <RoleHome role="Helper 代買者" description="買自己的午餐時順路幫同學帶一份，每累計完成 3 筆代買訂單可獲得 1 顆愛心。"
      primary={status && primary}
      features={[helperRunsFeature, { to: '/account/wallet', icon: ReceiptText, title: '愛心紀錄', description: '查看代買報酬與愛心異動。' }]} />
  )
}
