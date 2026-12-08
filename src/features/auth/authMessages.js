export function loginErrorMessage(error) {
  if (error.code === 'invalid_credentials') return 'Email 或密碼不正確，請重新輸入。'
  if (error.code === 'email_not_confirmed') return '此帳號的 Email 尚未確認，請聯絡專案管理者。'
  if (error.code === 'email_provider_disabled') return 'Email 登入目前未啟用，請聯絡專案管理者。'
  if (error.status === 429) return '登入嘗試過於頻繁，請稍後再試。'
  if (error.name === 'AuthRetryableFetchError' || error instanceof TypeError) {
    return '暫時無法連線至 Supabase，請檢查網路後再試。'
  }
  if (error.status === 401 || error.status === 403) {
    return 'Supabase 拒絕連線，請確認 .env.local 的 Project URL 與 Publishable Key 屬於同一個專案。'
  }
  return '目前無法登入，請稍後再試。'
}
