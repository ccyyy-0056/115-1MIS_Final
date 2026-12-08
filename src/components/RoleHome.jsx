import { useProfile } from '../features/account/ProfileProvider'
import { FeatureLink } from './FeatureLink'

export function RoleHome({ role, description, features }) {
  const { profile } = useProfile()

  return (
    <>
      <section className="meal-hero" aria-labelledby="home-heading">
        <div className="meal-hero-copy">
          <p className="eyebrow">{role}</p>
          <h1 id="home-heading">{profile?.full_name ? `${profile.full_name}，你好！` : '午安，同學！'}</h1>
          <p>{description}</p>
        </div>
        <div className="meal-hero-photo" />
      </section>
      <section className="workspace-section" aria-labelledby="features-heading">
        <h2 id="features-heading">功能入口</h2>
        <div className="feature-grid">
          {features.map((feature) => <FeatureLink key={feature.to} {...feature} />)}
        </div>
      </section>
    </>
  )
}
