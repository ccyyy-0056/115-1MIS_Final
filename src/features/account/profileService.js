import { api, isDemoMode } from '../../services/api'
import { supabase } from '../../services/supabase/client'

const profileFields = 'id, full_name, department, grade, avatar, created_at, updated_at'

export async function fetchProfile(userId, signal) {
  if (isDemoMode) return api.fetchProfile(userId)
  const { data, error } = await supabase.from('profiles')
    .select(profileFields)
    .eq('id', userId)
    .abortSignal(signal)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('找不到你的個人資料，請管理者確認資料庫初始化已執行。')
  return data
}

export async function updateProfile(userId, { full_name, department, grade }) {
  if (isDemoMode) return api.updateProfile(userId, { full_name, department, grade })
  const { data, error } = await supabase.from('profiles')
    .update({ full_name, department, grade })
    .eq('id', userId)
    .select(profileFields)
    .single()

  if (error) throw error
  return data
}

export function profileErrorMessage(error, fallback) {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return '尚未找到 profiles 資料表，請管理者執行 README 中的資料庫初始化。'
  }
  if (error.code === '42501') return '無法存取個人資料，請管理者確認 profiles 的資料表權限及 RLS。'
  return error instanceof Error && error.message.startsWith('找不到你的個人資料') ? error.message : fallback
}
