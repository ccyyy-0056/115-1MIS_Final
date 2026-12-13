import { Construction } from 'lucide-react'
import { Link } from 'react-router'
import { translate as t } from '../lib/i18n'

export function PlaceholderPage({ title, description, backTo, backLabel }) {
  return (
    <div className="panel placeholder">
      <span className="tile-icon"><Construction size={27} aria-hidden="true" /></span>
      <h1>{t(title)}</h1>
      <span className="feature-status">{t('功能開發中')}</span>
      <p className="muted">{t(description)}</p>
      <Link to={backTo} className="button button--secondary">{t(backLabel)}</Link>
    </div>
  )
}
