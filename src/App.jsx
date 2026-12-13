import { AuthProvider } from './features/auth/AuthProvider'
import { LanguageProvider, useLanguage } from './lib/i18n'
import { AppRoutes } from './routes/AppRoutes'

function AppContent() {
  const { language } = useLanguage()

  return (
    <div className="app-shell">
      <AuthProvider>
        <AppRoutes key={language} />
      </AuthProvider>
    </div>
  )
}

export function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  )
}
