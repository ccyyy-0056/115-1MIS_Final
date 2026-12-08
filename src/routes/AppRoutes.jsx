import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { Loading } from '../components/Feedback'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { accountSettingsFeatures } from '../features/account/accountFeatures'
import { ProfileProvider } from '../features/account/ProfileProvider'
import { useAuth } from '../features/auth/AuthProvider'
import { DemoRegistrationPage } from '../features/auth/DemoRegistrationPage'
import { LoginPage } from '../features/auth/LoginPage'
import { RoleSelectionPage } from '../features/auth/RoleSelectionPage'
import { BuyerPage, buyerFeatures } from '../features/buyer/BuyerPage'
import { HelperPage, helperFeatures } from '../features/helper/HelperPage'
import { AuthLayout } from '../layouts/AuthLayout'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'

const AccountPage = lazy(() => import('../features/account/AccountPage'))

const placeholders = [
  ...buyerFeatures.map((feature) => ({ ...feature, backTo: '/buyer', backLabel: '返回 Buyer' })),
  ...helperFeatures.map((feature) => ({ ...feature, backTo: '/helper', backLabel: '返回 Helper' })),
  ...accountSettingsFeatures.map((feature) => ({ ...feature, backTo: '/account', backLabel: '返回帳號' })),
]

function GuestOnly() {
  return useAuth().user ? <Navigate to="/roles" replace /> : <Outlet />
}

function RequireAuth() {
  return useAuth().user ? <Outlet /> : <Navigate to="/login" replace />
}

function SignedInWorkspace() {
  const { user } = useAuth()

  return (
    <ProfileProvider key={user.id} userId={user.id}>
      <WorkspaceLayout />
    </ProfileProvider>
  )
}

export function AppRoutes() {
  const { ready, user } = useAuth()
  if (!ready) return <Loading fullscreen>確認登入狀態中…</Loading>

  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<DemoRegistrationPage />} />
        </Route>
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AuthLayout />}>
          <Route path="/roles" element={<RoleSelectionPage />} />
        </Route>
        <Route element={<SignedInWorkspace />}>
          <Route path="/buyer" element={<BuyerPage />} />
          <Route path="/helper" element={<HelperPage />} />
          <Route
            path="/account"
            element={<Suspense fallback={<Loading>載入帳號頁面中…</Loading>}><AccountPage /></Suspense>}
          />
          {placeholders.map(({ to, ...props }) => (
            <Route key={to} path={to} element={<PlaceholderPage {...props} />} />
          ))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? '/roles' : '/login'} replace />} />
    </Routes>
  )
}
