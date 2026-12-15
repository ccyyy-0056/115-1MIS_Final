import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

function configureSupabase() {
  if (!url || !key) {
    return { error: '請在 .env.local 設定 Supabase Project URL 與 Publishable Key，再重新啟動開發伺服器。' }
  }

  try {
    const endpoint = new URL(url)
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
        endpoint.pathname !== '/' || endpoint.search || endpoint.hash ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
      throw new Error('Invalid Supabase configuration')
    }

    return { client: createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false } }) }
  } catch {
    return { error: 'Supabase 設定格式有誤。請檢查 HTTPS Project URL 與 sb_publishable_ 開頭的 Publishable Key。' }
  }
}

export const { client: supabase, error: supabaseConfigError } = configureSupabase()
