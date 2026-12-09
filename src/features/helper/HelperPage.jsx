import { ClipboardList, Plus, ReceiptText } from 'lucide-react'
import { Link } from 'react-router'
import { RoleHome } from '../../components/RoleHome'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'

export const helperRunsFeature = {
  to: '/helper/runs', icon: ClipboardList, title: '我的代買團', description: '查看進行中及歷史代買紀錄。',
}

export function HelperPage() {
  const { status } = useMyStatus()
  const p = status?.participation

  let primary
  if (p?.role === 'HELPER') {
    primary = <Link className="button button--primary" to={`/helper/runs/${p.run_id}`}><ClipboardList size={19} aria-hidden="true" />管理目前代買團</Link>
  } else if (p?.role === 'BUYER') {
    primary = (
      <>
        <button type="button" className="button button--primary" disabled><Plus size={19} aria-hidden="true" />Start an Order</button>
        <p className="hint">{participationBlockReason(status)} <Link to={`/buyer/runs/${p.run_id}`}>查看目前訂單</Link></p>
      </>
    )
  } else {
    primary = <Link className="button button--primary" to="/helper/create"><Plus size={19} aria-hidden="true" />Start an Order</Link>
  }

  return (
    <RoleHome role="Helper 代買者" description="買自己的午餐時順路幫同學帶一份，每完成一筆訂單可獲得 1 點。"
      primary={status && primary}
      features={[helperRunsFeature, { to: '/account/wallet', icon: ReceiptText, title: '點數紀錄', description: '查看代買報酬與點數異動。' }]} />
  )
}
