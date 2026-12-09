import { createContext, useContext, useEffect, useState } from 'react'
import { api, isDemoMode } from '../../services/api'
import { supabase, supabaseConfigError } from '../../services/supabase/client'

const AuthContext = createContext(null)
const backendReady = isDemoMode || Boolean(supabase)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(backendReady ? undefined : null)

  useEffect(() => {
    if (!backendReady) return
    return api.auth.onChange(setUser)
  }, [])

  const value = {
    ready: user !== undefined,
    user: user ?? null,
    configError: isDemoMode ? '' : supabaseConfigError,
    signIn: (email, password) => api.auth.signIn(email, password),
    signOut: () => api.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
