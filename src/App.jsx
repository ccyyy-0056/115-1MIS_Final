import { DialogProvider } from './components/Dialog'
import { AuthProvider } from './features/auth/AuthProvider'
import { LanguageProvider, useLanguage } from './lib/i18n'
import { AppRoutes } from './routes/AppRoutes'

function AppContent() {
  const { language } = useLanguage()

  return (
    <div className="app-shell">
      <DialogProvider>
        <AuthProvider>
          <AppRoutes key={language} />
        </AuthProvider>
      </DialogProvider>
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
