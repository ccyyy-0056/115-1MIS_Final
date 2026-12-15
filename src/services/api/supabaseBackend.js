import { supabase } from '../supabase/client'
import { toApiError } from './errors'
import { restaurantFields } from './restaurantFields'

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw toApiError(error)
  return data
}

async function select(query) {
  const { data, error } = await query
  if (error) throw toApiError(error)
  return data
}

// 截止與逾時以 pg_cron 為主；讀取前呼叫一次作為備援（函式本身可重複執行）。
let lastExpire = 0
async function expireIfDue() {
  if (Date.now() - lastExpire < 20_000) return
  lastExpire = Date.now()
  await supabase.rpc('expire_runs').then(() => {}, () => {})
}

// 登入後把這台裝置登記為該帳號唯一有效的登入，其他裝置會被登出
let pendingClaim = null
async function signInAndClaim(email, password) {
  const result = await supabase.auth.signInWithPassword({ email, password })
  if (result.error) return result
  const { error } = await supabase.rpc('claim_session', { p_device: navigator.userAgent.slice(0, 120) })
  // 資料庫尚未套用單一裝置 migration 時（找不到函式）仍允許登入
  if (error && error.code !== 'PGRST202' && error.code !== '42883') {
    await supabase.auth.signOut({ scope: 'local' })
    return { data: null, error }
  }
  return result
}

export const supabaseBackend = {
  mode: 'supabase',

  auth: {
    onChange(callback) {
      // 不可在這個 callback 內 await Supabase 呼叫（會卡住 auth lock），所以用 then 延後通知
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        (pendingClaim ?? Promise.resolve()).then(() => callback(session?.user ?? null))
      })
      return () => subscription.unsubscribe()
    },
    signIn(email, password) {
      pendingClaim = signInAndClaim(email, password)
      return pendingClaim.finally(() => { pendingClaim = null })
    },
    signOut: () => supabase.auth.signOut({ scope: 'local' }),
    // 單一裝置登入：其他裝置登入時（Realtime）、回到前景時、每分鐘檢查一次
    watchSession(userId) {
      const check = () => { supabase.rpc('check_session').then(({ error }) => { if (error) toApiError(error) }) }
      const channel = supabase.channel(`session-${userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_sessions', filter: `user_id=eq.${userId}` }, check)
        .subscribe()
      const onVisible = () => { if (document.visibilityState === 'visible') check() }
      document.addEventListener('visibilitychange', onVisible)
      const timer = setInterval(onVisible, 60_000)
      return () => {
        supabase.removeChannel(channel)
        document.removeEventListener('visibilitychange', onVisible)
        clearInterval(timer)
      }
    },
  },

  listRestaurants: () => select(supabase.from('restaurants').select('id, name, name_translations, category, address, description, lat, lng').order('name')),
  listManagedRestaurants: () => rpc('admin_list_restaurants'),
  saveRestaurant: (input) => {
    const f = restaurantFields(input)
    return rpc('admin_save_restaurant', {
      p_id: input.id ?? null, p_name: f.name, p_address: f.address,
      p_lat: f.lat, p_lng: f.lng, p_category: f.category, p_description: f.description,
      p_name_translations: f.name_translations,
    })
  },
  setRestaurantActive: (id, active) => rpc('admin_set_restaurant_active', { p_id: id, p_active: active }),
  listPickupLocations: () => select(supabase.from('pickup_locations').select('id, name, description, lat, lng, sort_order').order('sort_order')),

  async getMyStatus() { await expireIfDue(); return rpc('get_my_status') },
  async listOpenRuns() { await expireIfDue(); return rpc('list_open_runs') },
  async getRunDetail(runId) { await expireIfDue(); return rpc('get_run_detail', { p_run_id: runId }) },
  listMyHistory: () => rpc('list_my_history'),
  listPointTransactions: () => select(supabase.from('point_transactions')
    .select('id, kind, delta_available, delta_held, note, order_id, created_at').order('id', { ascending: false }).limit(100)),

  createRun: (f) => rpc('create_run', {
    p_restaurant_id: f.restaurant_id, p_pickup_location_id: f.pickup_location_id, p_max_orders: f.max_orders,
    p_order_deadline: f.order_deadline, p_pickup_time: f.pickup_time, p_notes: f.notes ?? '',
  }),
  updateRun: (runId, f) => rpc('update_run', {
    p_run_id: runId, p_restaurant_id: f.restaurant_id, p_pickup_location_id: f.pickup_location_id, p_max_orders: f.max_orders,
    p_order_deadline: f.order_deadline, p_pickup_time: f.pickup_time, p_notes: f.notes ?? '',
  }),
  closeRun: (runId) => rpc('close_run', { p_run_id: runId }),
  startPurchasing: (runId) => rpc('start_purchasing', { p_run_id: runId }),
  markReady: (runId) => rpc('mark_ready', { p_run_id: runId }),
  cancelRun: (runId) => rpc('cancel_run', { p_run_id: runId }),

  joinRun: (runId, items) => rpc('join_run', { p_run_id: runId, p_items: items }),
  updateOrder: (orderId, items) => rpc('update_order', { p_order_id: orderId, p_items: items }),
  cancelOrder: (orderId) => rpc('cancel_order', { p_order_id: orderId }),
  getPickupCode: (orderId) => rpc('get_pickup_code', { p_order_id: orderId }),
  verifyPickup: (orderId, code) => rpc('verify_pickup', { p_order_id: orderId, p_code: code }),
  reportDispute: (orderId, reason) => rpc('report_dispute', { p_order_id: orderId, p_reason: reason }),
  listOpenDisputes: () => rpc('list_open_disputes'),
  resolveDispute: (disputeId, resolution, note) => rpc('resolve_dispute', { p_dispute_id: disputeId, p_resolution: resolution, p_note: note ?? '' }),

  listMessages: (runId, afterId = 0) => rpc('list_messages', { p_run_id: runId, p_after_id: afterId }),
  sendMessage: (runId, body) => rpc('send_message', { p_run_id: runId, p_body: body }),

  // 任何代買團、訂單或愛心餘額變動時通知（RLS 決定使用者收到哪些事件）
  subscribeChanges(callback) {
    const channel = supabase.channel(`changes-${crypto.randomUUID()}`)
    for (const table of ['runs', 'orders', 'point_wallets', 'restaurants']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => callback())
    }
    channel.subscribe()
    return () => { supabase.removeChannel(channel) }
  },

  // 訊息即時同步。重新連線（SUBSCRIBED）時呼叫 onReconnect 補抓遺漏訊息。
  subscribeMessages(runId, { onMessage, onReconnect }) {
    const channel = supabase.channel(`chat-${runId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `run_id=eq.${runId}` }, () => onMessage())
      .subscribe((status) => { if (status === 'SUBSCRIBED') onReconnect() })
    return () => { supabase.removeChannel(channel) }
  },
}
