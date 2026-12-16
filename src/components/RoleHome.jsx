import { PetStage } from '../features/pet/PetStage'
import { useProfile } from '../features/account/ProfileProvider'
import { FeatureLink } from './FeatureLink'
import { isDemoMode } from '../services/api'
import { translate as t } from '../lib/i18n'

export function RoleHome({ role, description, primary, features, children }) {
  const { profile } = useProfile()

  return (
    <>
      {isDemoMode && <div className="home-status"><span className="demo-tag">{t('本機 Demo')}</span></div>}
      <section className="meal-hero" aria-labelledby="home-heading">
        <div className="meal-hero-copy">
          <p className="eyebrow">{t(role)}</p>
          <h1 id="home-heading">{profile?.full_name ? t('{name}，你好！', { name: profile.full_name }) : t('午安，同學！')}</h1>
          <p>{t(description)}</p>
          {primary && <div className="hero-action">{primary}</div>}
        </div>
        <PetStage />
      </section>
      {children}
      {features?.length > 0 && (
        <section className="workspace-section" aria-labelledby="features-heading">
          <h2 id="features-heading">{t('功能入口')}</h2>
          <div className="feature-grid">
            {features.map((feature) => <FeatureLink key={feature.to} {...feature} />)}
          </div>
        </section>
      )}
    </>
  )
}
