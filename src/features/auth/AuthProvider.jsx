import { createContext, useContext, useEffect, useState } from 'react'
import { api, isDemoMode } from '../../services/api'
import { SESSION_REPLACED_EVENT } from '../../services/api/errors'
import { supabase, supabaseConfigError } from '../../services/supabase/client'

const AuthContext = createContext(null)
export const SIGNED_OUT_REASON_KEY = 'campusbuy-signed-out-reason'
const backendReady = isDemoMode || Boolean(supabase)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(backendReady ? undefined : null)

  useEffect(() => {
    if (!backendReady) return
    return api.auth.onChange(setUser)
  }, [])

  // 單一裝置登入：帳號在其他裝置登入後，這台裝置自動登出並在登入頁說明原因
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    const onReplaced = () => {
      sessionStorage.setItem(SIGNED_OUT_REASON_KEY, 'SESSION_REPLACED')
      api.auth.signOut()
    }
    window.addEventListener(SESSION_REPLACED_EVENT, onReplaced)
    const stopWatching = api.auth.watchSession?.(userId)
    return () => {
      window.removeEventListener(SESSION_REPLACED_EVENT, onReplaced)
      stopWatching?.()
    }
  }, [userId])

  const value = {
    ready: user !== undefined,
    user: user ?? null,
    configError: isDemoMode ? '' : supabaseConfigError,
    signIn: api.auth.signIn,
    signInWithGoogle: api.auth.signInWithGoogle,
    completeGoogleSignIn: api.auth.completeGoogleSignIn,
    signOut: () => api.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
