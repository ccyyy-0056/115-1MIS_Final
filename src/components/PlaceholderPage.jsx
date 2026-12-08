import { Construction } from 'lucide-react'
import { Link } from 'react-router'

export function PlaceholderPage({ title, description, backTo, backLabel }) {
  return (
    <div className="panel placeholder">
      <span className="tile-icon"><Construction size={27} aria-hidden="true" /></span>
      <h1>{title}</h1>
      <span className="feature-status">功能開發中</span>
      <p className="muted">{description}</p>
      <Link to={backTo} className="button button--secondary">{backLabel}</Link>
    </div>
  )
}
