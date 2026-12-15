import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { Loading } from '../components/Feedback'
import { CompleteProfilePage, RequireCompleteProfile } from '../features/account/CompleteProfilePage'
import { ProfileProvider, useProfile } from '../features/account/ProfileProvider'
import { NotificationSettingsPage } from '../features/account/NotificationSettingsPage'
import { useAuth } from '../features/auth/AuthProvider'
import { DemoRegistrationPage } from '../features/auth/DemoRegistrationPage'
import { GoogleCallbackPage, GoogleLoginPage } from '../features/auth/GoogleLoginPage'
import { LoginPage } from '../features/auth/LoginPage'
import { RoleSelectionPage } from '../features/auth/RoleSelectionPage'
import { BuyerOrdersPage } from '../features/buyer/BuyerOrdersPage'
import { BuyerPage } from '../features/buyer/BuyerPage'
import { JoinRunPage } from '../features/buyer/JoinRunPage'
import { OrderPage } from '../features/buyer/OrderPage'
import { ChatPage } from '../features/chat/ChatPage'
import { CreateRunPage } from '../features/helper/CreateRunPage'
import { HelperPage } from '../features/helper/HelperPage'
import { HelperRunPage } from '../features/helper/HelperRunPage'
import { HelperRunsPage } from '../features/helper/HelperRunsPage'
import { AdminRestaurantsPage } from '../features/map/AdminRestaurantsPage'
import { AdminDisputesPage } from '../features/points/AdminDisputesPage'
import { WalletPage } from '../features/points/WalletPage'
import { StatusProvider } from '../features/status/StatusProvider'
import { AuthLayout } from '../layouts/AuthLayout'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'
import { translate as t } from '../lib/i18n'
import { isDemoMode } from '../services/api'

const AccountPage = lazy(() => import('../features/account/AccountPage'))

function GuestOnly() {
  return useAuth().user ? <Navigate to="/roles" replace /> : <Outlet />
}

function RequireAuth() {
  return useAuth().user ? <Outlet /> : <Navigate to="/login" replace />
}

function SignedIn() {
  const { user } = useAuth()
  return <ProfileProvider key={user.id} userId={user.id}><Outlet /></ProfileProvider>
}

function ProfileReady() {
  return useProfile().loading ? <Loading fullscreen>{t('讀取個人資料中…')}</Loading> : <RequireCompleteProfile />
}

function SignedInWorkspace() {
  return <StatusProvider><WorkspaceLayout /></StatusProvider>
}

export function AppRoutes() {
  const { ready, user } = useAuth()
  if (!ready) return <Loading fullscreen>{t('確認登入狀態中…')}</Loading>

  return (
    <Routes>
      {!isDemoMode && <Route element={<AuthLayout />}>
        <Route path="/auth/callback" element={<GoogleCallbackPage />} />
      </Route>}
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={isDemoMode ? <LoginPage /> : <GoogleLoginPage />} />
          {isDemoMode && <Route path="/register" element={<DemoRegistrationPage />} />}
        </Route>
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<SignedIn />}>
          <Route element={<AuthLayout />}>
            <Route path="/complete-profile" element={<CompleteProfilePage />} />
          </Route>
          <Route element={<ProfileReady />}>
            <Route element={<AuthLayout />}>
              <Route path="/roles" element={<RoleSelectionPage />} />
            </Route>
            <Route element={<SignedInWorkspace />}>
              <Route path="/buyer" element={<BuyerPage />} />
              <Route path="/helper" element={<HelperPage />} />
              <Route path="/helper/create" element={<CreateRunPage />} />
              <Route path="/helper/runs" element={<HelperRunsPage />} />
              <Route path="/helper/runs/:runId" element={<HelperRunPage />} />
              <Route path="/buyer/orders" element={<BuyerOrdersPage />} />
              <Route path="/buyer/runs/:runId" element={<OrderPage />} />
              <Route path="/buyer/runs/:runId/join" element={<JoinRunPage />} />
              <Route path="/runs/:runId/chat" element={<ChatPage />} />
              <Route path="/account/wallet" element={<WalletPage />} />
              <Route path="/account/notifications" element={<NotificationSettingsPage />} />
              <Route path="/account/disputes" element={<AdminDisputesPage />} />
              <Route path="/account/restaurants" element={<AdminRestaurantsPage />} />
              <Route
                path="/account"
                element={<Suspense fallback={<Loading>{t('載入帳號頁面中…')}</Loading>}><AccountPage /></Suspense>}
              />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? '/roles' : '/login'} replace />} />
    </Routes>
  )
}
