import { BriefcaseBusiness, ChevronRight, ShoppingBag } from 'lucide-react'
import { Link } from 'react-router'
import { translate as t } from '../../lib/i18n'

const roles = [
  { title: 'Buyer', label: '購餐者', to: '/buyer', icon: ShoppingBag, detail: '加入代買團，請同學幫你買午餐，省下親自排隊的時間。' },
  { title: 'Helper', label: '代買者', to: '/helper', icon: BriefcaseBusiness, detail: '發起代買團，累計完成 3 筆代買訂單可獲得 1 顆愛心。' },
]

export function RoleSelectionPage() {
  return (
    <>
      <h1>{t('今天想使用哪一種身分？')}</h1>
      <p className="page-lead">{t('進入首頁後，可在底部導覽列隨時切換身分。')}</p>
      <div className="role-list">
        {roles.map(({ title, label, to, icon: Icon, detail }) => (
          <Link to={to} key={to} className="role-card">
            <span className="tile-icon"><Icon size={25} aria-hidden="true" /></span>
            <span className="role-card-text">
              <strong>{title} <span>{t(label)}</span></strong>
              <span className="muted">{t(detail)}</span>
            </span>
            <ChevronRight className="chevron" size={20} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </>
  )
}
