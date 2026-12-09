// 前端唯一的資料存取入口。各功能模組只呼叫 api.xxx()，不直接碰 Supabase。
// `npm run demo` 使用瀏覽器內的 Demo 後端；`npm run dev` 使用 Supabase。
import { demoBackend } from './demoBackend'
import { supabaseBackend } from './supabaseBackend'

export const isDemoMode = import.meta.env.MODE === 'demo' || import.meta.env.VITE_DEMO_MODE === 'true'
export const api = isDemoMode ? demoBackend : supabaseBackend
export { ApiError } from './errors'
