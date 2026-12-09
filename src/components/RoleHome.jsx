import { Coins } from 'lucide-react'
import { useProfile } from '../features/account/ProfileProvider'
import { useMyStatus } from '../features/status/StatusProvider'
import { FeatureLink } from './FeatureLink'

export function RoleHome({ role, description, primary, features, children }) {
  const { profile } = useProfile()
  const { status } = useMyStatus()

  return (
    <>
      <section className="meal-hero" aria-labelledby="home-heading">
        <div className="meal-hero-copy">
          <p className="eyebrow">{role}</p>
          <h1 id="home-heading">{profile?.full_name ? `${profile.full_name}，你好！` : '午安，同學！'}</h1>
          <p>{description}</p>
          {status?.wallet && (
            <p className="points-chip"><Coins size={17} aria-hidden="true" />可用 {status.wallet.available} 點{status.wallet.held > 0 && `・預扣 ${status.wallet.held} 點`}</p>
          )}
          {primary && <div className="hero-action">{primary}</div>}
        </div>
        <div className="meal-hero-photo" />
      </section>
      {children}
      {features?.length > 0 && (
        <section className="workspace-section" aria-labelledby="features-heading">
          <h2 id="features-heading">功能入口</h2>
          <div className="feature-grid">
            {features.map((feature) => <FeatureLink key={feature.to} {...feature} />)}
          </div>
        </section>
      )}
    </>
  )
}
