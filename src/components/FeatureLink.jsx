import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { translate as t } from '../lib/i18n'

export function FeatureLink({ to, icon: Icon, title, description, status }) {
  return (
    <Link to={to} className="feature-link">
      <span className="tile-icon"><Icon size={23} aria-hidden="true" /></span>
      <span className="feature-link-text">
        <strong>{t(title)}</strong>
        {description && <span className="muted">{t(description)}</span>}
        {status && <span className="feature-status">{t(status)}</span>}
      </span>
      <ChevronRight className="chevron" size={20} aria-hidden="true" />
    </Link>
  )
}
