// 本機 Demo 後端：在瀏覽器 localStorage 模擬 Supabase 資料庫與 RPC，規則與
// supabase/migrations/20261210000200_campusbuy_v02_functions.sql 相同。
// 每個分頁各自登入（sessionStorage），開兩個視窗即可模擬兩台手機；
// 分頁之間透過 BroadcastChannel 即時同步。
import { ApiError } from './errors'
import { defaultSettings, legacyDemoRestaurants, seedPickupLocations, seedRestaurants } from './seedData'
import { restaurantFields } from './restaurantFields'

const DB_KEY = 'campusbuy-demo-db-v1'
const SESSION_KEY = 'campusbuy-demo-session'
const TOKEN_KEY = 'campusbuy-demo-session-token'
const LIVE_ORDER = ['JOINED', 'PURCHASING', 'READY', 'DISPUTED']

export const demoAccounts = [
  { id: 'demo-user-helper', email: 'helper@demo.tw', full_name: '王小明', department: '資訊管理學系', grade: '大三' },
  { id: 'demo-user-buyer', email: 'buyer@demo.tw', full_name: '林小華', department: '企業管理學系', grade: '大二' },
  { id: 'demo-user-buyer2', email: 'buyer2@demo.tw', full_name: '陳小美', department: '財務管理學系', grade: '大四' },
  { id: 'demo-user-admin', email: 'admin@demo.tw', full_name: '系統管理者', department: 'CampusBuy', grade: '其他', admin: true },
  // 個人資料留空，用來展示首次登入的「完成個人資料」頁
  { id: 'demo-user-new', email: 'new@demo.tw', label: '首次登入的同學', full_name: '', department: '', grade: '' },
]
export const DEMO_PASSWORD = 'demo1234'

// ───────────── 儲存與同步 ─────────────
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('campusbuy-demo') : null
const listeners = new Set()
function notify(detail) {
  listeners.forEach((fn) => fn(detail))
}
channel?.addEventListener('message', (event) => notify(event.data))

const uuid = () => crypto.randomUUID()
const now = () => new Date()
const iso = (d) => new Date(d).toISOString()
const localDateKey = (date = now()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function normalizeDb(db) {
  db.helperContributions ??= []
  for (const wallet of Object.values(db.wallets ?? {})) {
    wallet.helper_progress = Number.isInteger(wallet.helper_progress)
      ? Math.max(0, Math.min(2, wallet.helper_progress))
      : 0
    if (wallet.daily_earned_on !== localDateKey()) {
      wallet.daily_earned_hearts = 0
      wallet.daily_earned_on = localDateKey()
    } else {
      wallet.daily_earned_hearts = Number.isInteger(wallet.daily_earned_hearts)
        ? Math.max(0, wallet.daily_earned_hearts)
        : 0
    }
  }
  return db
}

function addAccount(db, account) {
  db.profiles[account.id] = {
    id: account.id, full_name: account.full_name, department: account.department, grade: account.grade,
    avatar: 'initial', created_at: iso(now()), updated_at: iso(now()),
  }
  db.wallets[account.id] = {
    available: db.settings.initial_points, held: 0, helper_progress: 0,
    daily_earned_hearts: 0, daily_earned_on: localDateKey(),
  }
  db.pointTx.push({ id: ++db.seq.tx, user_id: account.id, order_id: null, kind: 'INITIAL', delta_available: db.settings.initial_points, delta_held: 0, note: '帳號初始化愛心', created_at: iso(now()) })
  if (account.admin) db.admins.push(account.id)
}

function freshDb() {
  const db = {
    settings: { ...defaultSettings },
    restaurants: seedRestaurants.map((r) => ({ ...r, is_active: true })),
    profiles: {}, wallets: {}, pointTx: [], helperContributions: [], runs: [], orders: [], items: [], verifications: {},
    participations: {}, messages: [], disputes: [], admins: [], seq: { msg: 0, tx: 0 },
  }
  for (const account of demoAccounts) addAccount(db, account)
  return db
}

function load() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const db = JSON.parse(raw)
      db.restaurants ??= seedRestaurants.map((r) => ({ ...r, is_active: true }))
      // 舊版本機資料補上外文店名
      for (const r of db.restaurants) r.name_translations ??= seedRestaurants.find((s) => s.id === r.id)?.name_translations ?? {}
      // 舊版本機資料補上後來新增的示範帳號
      for (const account of demoAccounts) if (!db.profiles[account.id]) addAccount(db, account)
      return normalizeDb(db)
    }
  } catch { /* fall through */ }
  const db = freshDb()
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  return db
}

// 模擬資料庫交易：失敗時不寫回，成功後廣播變更
function tx(fn, detail = { type: 'changes' }) {
  const db = load()
  const result = fn(db)
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  notify(detail)
  channel?.postMessage(detail)
  return result
}

const delay = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 120))
async function call(fn, detail) {
  await delay()
  expireRuns()
  return detail === false ? fn(load()) : tx(fn, detail)
}

function currentUserId() {
  const id = sessionStorage.getItem(SESSION_KEY)
  if (!id) throw new ApiError('NOT_AUTHENTICATED')
  // 單一裝置登入：同帳號在別的分頁登入後，這個分頁的操作會被拒絕
  const latest = load().sessions?.[id]
  if (latest && latest !== sessionStorage.getItem(TOKEN_KEY)) throw new ApiError('SESSION_REPLACED')
  return id
}
const fail = (code) => { throw new ApiError(code) }

// ───────────── 內部工具 ─────────────
const name = (db, userId) => db.profiles[userId]?.full_name || demoAccounts.find((a) => a.id === userId)?.email.split('@')[0] || '同學'
const restaurantOf = (id) => load().restaurants.find((r) => r.id === id) ?? legacyDemoRestaurants.find((r) => r.id === id)
const locationOf = (id) => seedPickupLocations.find((l) => l.id === id)
const activeOrders = (db, runId) => db.orders.filter((o) => o.run_id === runId && o.status !== 'CANCELLED')
const isMember = (db, runId, userId) => {
  const run = db.runs.find((r) => r.id === runId)
  return run?.helper_id === userId || db.orders.some((o) => o.run_id === runId && o.buyer_id === userId && o.status !== 'CANCELLED')
}
const canWrite = (db, runId, userId) => {
  const run = db.runs.find((r) => r.id === runId)
  if (!run || ['COMPLETED', 'CANCELLED'].includes(run.status)) return false
  return run.helper_id === userId || db.orders.some((o) => o.run_id === runId && o.buyer_id === userId && LIVE_ORDER.includes(o.status))
}

function postSystem(db, runId, body) {
  db.messages.push({ id: ++db.seq.msg, run_id: runId, sender_id: null, kind: 'SYSTEM', body, created_at: iso(now()) })
}

function addTx(db, userId, orderId, kind, delta_available, delta_held, note, actor) {
  if (orderId && db.pointTx.some((t) => t.order_id === orderId && t.user_id === userId && t.kind === kind)) fail('DUPLICATE_POINT_TX')
  db.pointTx.push({ id: ++db.seq.tx, user_id: userId, order_id: orderId, kind, delta_available, delta_held, note, created_by: actor, created_at: iso(now()) })
  const wallet = db.wallets[userId]
  wallet.available += delta_available
  wallet.held += delta_held
}

function awardHelperProgress(db, order, actor, note) {
  const run = db.runs.find((r) => r.id === order.run_id)
  const helperId = run?.helper_id
  const wallet = db.wallets[helperId]
  if (!run || !wallet) fail('WALLET_NOT_FOUND')

  const completedAt = now()
  const duplicateOrder = db.helperContributions.some((c) => c.order_id === order.id)
  if (duplicateOrder) return 0

  db.helperContributions.push({
    order_id: order.id,
    run_id: order.run_id,
    helper_id: helperId,
    buyer_id: order.buyer_id,
    completed_at: iso(completedAt),
  })

  const today = localDateKey(completedAt)
  if (wallet.daily_earned_on !== today) {
    wallet.daily_earned_on = today
    wallet.daily_earned_hearts = 0
  }

  wallet.helper_progress += 1
  let earned = 0
  if (wallet.helper_progress >= 3) {
    wallet.helper_progress -= 3
    earned = 1
    addTx(db, helperId, order.id, 'EARN', earned, 0, note, actor)
  }
  wallet.daily_earned_hearts += earned
  return earned
}

function settleOrder(db, order, mode, actor, note) {
  const hold = db.pointTx.find((t) => t.order_id === order.id && t.user_id === order.buyer_id && t.kind === 'HOLD')
  if (!hold) fail('HOLD_NOT_FOUND')
  const amount = -hold.delta_available
  if (mode === 'REFUND') {
    addTx(db, order.buyer_id, order.id, 'REFUND', amount, -amount, note, actor)
  } else {
    addTx(db, order.buyer_id, order.id, 'SPEND', 0, -amount, note, actor)
    return awardHelperProgress(db, order, actor, '累計完成 3 筆代買訂單獎勵')
  }
  return 0
}

function setOrder(order, status) {
  order.status = status
  order.updated_at = iso(now())
  if (['COMPLETED', 'CANCELLED', 'RESOLVED'].includes(status)) order.ended_at = iso(now())
}

function releaseBuyer(db, order) {
  if (db.participations[order.buyer_id]?.order_id === order.id) delete db.participations[order.buyer_id]
}

function tryEndRun(db, run) {
  if (!['CLOSED', 'PURCHASING', 'READY'].includes(run.status)) return
  const orders = db.orders.filter((o) => o.run_id === run.id)
  if (orders.some((o) => LIVE_ORDER.includes(o.status))) return
  const done = orders.some((o) => ['COMPLETED', 'RESOLVED'].includes(o.status))
  run.status = done ? 'COMPLETED' : 'CANCELLED'
  run.ended_at = run.updated_at = iso(now())
  if (db.participations[run.helper_id]?.run_id === run.id) delete db.participations[run.helper_id]
  postSystem(db, run.id, done ? '所有訂單均已結案，代買團結束，聊天室已封存為唯讀。' : '沒有進行中的訂單，代買團已結束。')
}

// 開團菜單：名稱 20 字內、價格為正整數（NT$）、同一團不可重名；開團後不可修改
function validateMenu(menu) {
  if (!Array.isArray(menu) || menu.length === 0) fail('MENU_REQUIRED')
  const seen = new Set()
  return menu.map((item) => {
    const itemName = String(item.name ?? '').trim()
    const price = Number(item.price)
    if (!itemName || itemName.length > 20) fail('MENU_NAME_INVALID')
    if (!Number.isInteger(price) || price < 1 || price > 100000) fail('MENU_PRICE_INVALID')
    if (seen.has(itemName)) fail('MENU_DUPLICATE')
    seen.add(itemName)
    return { id: uuid(), name: itemName, price }
  })
}

function validateItems(db, items, run) {
  if (!Array.isArray(items) || items.length === 0) fail('ITEMS_REQUIRED')
  let total = 0
  const clean = items.map((item) => {
    // 有菜單的團：名稱與價格一律以菜單為準；舊資料（無菜單）維持自行輸入
    const dish = run.menu ? run.menu.find((m) => m.id === item.menu_item_id) ?? fail('MENU_ITEM_NOT_FOUND') : null
    const itemName = dish ? dish.name : String(item.name ?? '').trim()
    const quantity = Number.parseInt(item.quantity, 10) || 0
    if (!itemName || itemName.length > 60) fail('ITEM_NAME_INVALID')
    if (quantity < 1) fail('ITEM_QUANTITY_INVALID')
    total += quantity
    return { name: itemName, quantity, note: String(item.note ?? '').trim().slice(0, 120), ...(dish && { menu_item_id: dish.id, price: dish.price }) }
  })
  if (total > db.settings.max_items_per_order) fail('TOO_MANY_ITEMS')
  return clean
}

function validateRun(db, f) {
  if (!db.restaurants.some((r) => r.id === f.restaurant_id && r.is_active)) fail('RESTAURANT_NOT_FOUND')
  if (!locationOf(f.pickup_location_id)) fail('PICKUP_LOCATION_NOT_FOUND')
  const max = Number(f.max_orders)
  if (!Number.isInteger(max) || max < 1 || max > db.settings.max_orders_per_run) fail('MAX_ORDERS_INVALID')
  if (!f.order_deadline || new Date(f.order_deadline) <= now()) fail('DEADLINE_IN_PAST')
  if (!f.pickup_time || new Date(f.pickup_time) <= new Date(f.order_deadline)) fail('PICKUP_BEFORE_DEADLINE')
  if ((f.notes ?? '').length > 200) fail('NOTES_TOO_LONG')
}

function getRunAndOrder(db, orderId) {
  const order = db.orders.find((o) => o.id === orderId) ?? fail('ORDER_NOT_FOUND')
  return { order, run: db.runs.find((r) => r.id === order.run_id) }
}

function runJson(db, run) {
  const count = activeOrders(db, run.id).length
  const r = restaurantOf(run.restaurant_id)
  const l = locationOf(run.pickup_location_id)
  return {
    ...run,
    restaurant: r, pickup_location: { id: l.id, name: l.name, description: l.description },
    helper: { id: run.helper_id, name: name(db, run.helper_id) },
    active_count: count, remaining: Math.max(run.max_orders - count, 0),
  }
}

function orderJson(db, order) {
  const dispute = db.disputes.filter((d) => d.order_id === order.id).at(-1)
  return {
    ...order,
    buyer: { id: order.buyer_id, name: name(db, order.buyer_id) },
    items: db.items.filter((i) => i.order_id === order.id).map(({ name: n, quantity, note, price, menu_item_id }) => ({ name: n, quantity, note, price, menu_item_id })),
    dispute: dispute ? { id: dispute.id, status: dispute.status, reason: dispute.reason, resolution: dispute.resolution, resolution_note: dispute.resolution_note, created_at: dispute.created_at, resolved_at: dispute.resolved_at } : null,
  }
}

// 截止與逾時處理（對應 expire_runs）。Demo 中由每次 API 呼叫及每 15 秒的計時器觸發。
function expireRuns() {
  const db = load()
  const t = now()
  const dueRuns = db.runs.filter((r) => r.status === 'OPEN' && new Date(r.order_deadline) <= t)
  const timeout = db.settings.pickup_timeout_minutes * 60_000
  const dueOrders = db.orders.filter((o) => ['JOINED', 'PURCHASING', 'READY'].includes(o.status) &&
    new Date(db.runs.find((r) => r.id === o.run_id).pickup_time).getTime() + timeout <= t.getTime())
  if (!dueRuns.length && !dueOrders.length) return
  tx((d) => {
    for (const { id } of dueRuns) {
      const run = d.runs.find((r) => r.id === id)
      run.status = 'CLOSED'
      run.closed_at = run.updated_at = iso(now())
      postSystem(d, run.id, '已到收單截止時間，停止接單。')
      tryEndRun(d, run)
    }
    for (const { id } of dueOrders) {
      const order = d.orders.find((o) => o.id === id)
      setOrder(order, 'DISPUTED')
      d.disputes.push({ id: uuid(), order_id: order.id, run_id: order.run_id, reporter_id: null, reason: `超過取餐時間 ${d.settings.pickup_timeout_minutes} 分鐘仍未完成，系統自動轉為異常。`, status: 'OPEN', resolution: null, resolution_note: '', created_at: iso(now()), resolved_at: null })
      postSystem(d, order.run_id, `${name(d, order.buyer_id)} 的訂單已超過取餐時間，轉為異常待處理。`)
    }
  })
}
setInterval(expireRuns, 15_000)

// ───────────── 對外 API（與 supabaseBackend 相同介面） ─────────────
export const demoBackend = {
  mode: 'demo',

  auth: {
    onChange(callback) {
      const emit = () => {
        const id = sessionStorage.getItem(SESSION_KEY)
        const account = demoAccounts.find((a) => a.id === id)
        callback(account ? { id: account.id, email: account.email } : null)
      }
      emit()
      const handler = (detail) => { if (detail?.type === 'auth') emit() }
      listeners.add(handler)
      return () => listeners.delete(handler)
    },
    async signIn(email, password) {
      await delay()
      const account = demoAccounts.find((a) => a.email === email.trim().toLowerCase())
      if (!account || password !== DEMO_PASSWORD) return { error: { code: 'invalid_credentials' } }
      const token = uuid()
      tx((db) => { db.sessions = { ...db.sessions, [account.id]: token } }, { type: 'session' })
      sessionStorage.setItem(SESSION_KEY, account.id)
      sessionStorage.setItem(TOKEN_KEY, token)
      notify({ type: 'auth' })
      return { error: null }
    },
    async signOut() {
      sessionStorage.removeItem(SESSION_KEY)
      sessionStorage.removeItem(TOKEN_KEY)
      notify({ type: 'auth' })
      return { error: null }
    },
    watchSession() {
      const check = () => { try { currentUserId() } catch { /* ApiError 會通知 AuthProvider */ } }
      const handler = (detail) => { if (detail?.type === 'session') check() }
      listeners.add(handler)
      check()
      return () => listeners.delete(handler)
    },
  },

  async fetchProfile(userId) { await delay(); return load().profiles[userId] },
  updateProfile: (userId, fields) => call((db) => {
    Object.assign(db.profiles[userId], fields, { updated_at: iso(now()) })
    return db.profiles[userId]
  }),

  listRestaurants: () => call((db) => db.restaurants.filter((r) => r.is_active), false),
  listManagedRestaurants: () => call((db) => {
    if (!db.admins.includes(currentUserId())) fail('NOT_ADMIN')
    return db.restaurants
  }, false),
  saveRestaurant: (input) => call((db) => {
    if (!db.admins.includes(currentUserId())) fail('NOT_ADMIN')
    const fields = restaurantFields(input)
    if (input.id) {
      const restaurant = db.restaurants.find((r) => r.id === input.id) ?? fail('RESTAURANT_NOT_FOUND')
      Object.assign(restaurant, fields)
      return restaurant
    }
    const restaurant = { ...fields, id: uuid(), is_active: true }
    db.restaurants.push(restaurant)
    return restaurant
  }),
  setRestaurantActive: (id, active) => call((db) => {
    if (!db.admins.includes(currentUserId())) fail('NOT_ADMIN')
    if (typeof active !== 'boolean') fail('RESTAURANT_INVALID')
    const restaurant = db.restaurants.find((r) => r.id === id) ?? fail('RESTAURANT_NOT_FOUND')
    restaurant.is_active = active
    return restaurant
  }),
  listPickupLocations: async () => seedPickupLocations,

  getMyStatus: () => call((db) => {
    const uid = currentUserId()
    const p = db.participations[uid]
    const run = p && db.runs.find((r) => r.id === p.run_id)
    return {
      wallet: { ...db.wallets[uid], hearts: db.wallets[uid].available },
      participation: p ? {
        ...p, run_status: run.status, order_status: db.orders.find((o) => o.id === p.order_id)?.status ?? null,
        restaurant_name: restaurantOf(run.restaurant_id).name,
        restaurant_name_translations: restaurantOf(run.restaurant_id).name_translations ?? {},
      } : null,
      is_admin: db.admins.includes(uid),
      settings: db.settings,
    }
  }, false),

  listOpenRuns: () => call((db) => db.runs
    .filter((r) => r.status === 'OPEN' && new Date(r.order_deadline) > now())
    .sort((a, b) => {
      const aPriority = db.wallets[a.helper_id]?.available === 0 ? 0 : 1
      const bPriority = db.wallets[b.helper_id]?.available === 0 ? 0 : 1
      return aPriority - bPriority || new Date(a.order_deadline) - new Date(b.order_deadline)
    })
    .map((r) => runJson(db, r)), false),

  getRunDetail: (runId) => call((db) => {
    const uid = currentUserId()
    const run = db.runs.find((r) => r.id === runId) ?? fail('RUN_NOT_FOUND')
    const isHelper = run.helper_id === uid
    const mine = db.orders.filter((o) => o.run_id === runId && o.buyer_id === uid)
      .sort((a, b) => (a.status === 'CANCELLED') - (b.status === 'CANCELLED') || new Date(b.created_at) - new Date(a.created_at))[0]
    if (!isHelper && !mine && run.status !== 'OPEN') fail('RUN_NOT_FOUND')
    return {
      run: runJson(db, run),
      viewer_role: isHelper ? 'HELPER' : mine ? 'BUYER' : null,
      orders: isHelper ? db.orders.filter((o) => o.run_id === runId).map((o) => orderJson(db, o)) : [],
      my_order: mine ? orderJson(db, mine) : null,
      members: [
        { id: run.helper_id, name: name(db, run.helper_id), role: 'HELPER' },
        ...activeOrders(db, runId).map((o) => ({ id: o.buyer_id, name: name(db, o.buyer_id), role: 'BUYER' })),
      ],
      can_chat_read: isMember(db, runId, uid),
      can_chat_write: canWrite(db, runId, uid),
    }
  }, false),

  listMyHistory: () => call((db) => {
    const uid = currentUserId()
    const byNewest = (a, b) => new Date(b.created_at) - new Date(a.created_at)
    return {
      as_helper: db.runs.filter((r) => r.helper_id === uid).sort(byNewest).map((r) => runJson(db, r)),
      as_buyer: db.orders.filter((o) => o.buyer_id === uid).sort(byNewest)
        .map((o) => ({ ...orderJson(db, o), run: runJson(db, db.runs.find((r) => r.id === o.run_id)) })),
    }
  }, false),

  listPointTransactions: () => call((db) => {
    const uid = currentUserId()
    return db.pointTx.filter((t) => t.user_id === uid).sort((a, b) => b.id - a.id)
  }, false),

  // 累計賺到的愛心，寵物大小依此成長
  getHeartsEarned: () => call((db) => {
    const uid = currentUserId()
    return db.pointTx.filter((t) => t.user_id === uid && t.kind === 'EARN').reduce((total, t) => total + t.delta_available, 0)
  }, false),

  // 這位 Helper 以前在同一間餐廳開團用過的餐點；同名取最近一次的價格
  listPastMenu: (restaurantId) => call((db) => {
    const uid = currentUserId()
    const dishes = new Map()
    db.runs
      .filter((r) => r.helper_id === uid && r.restaurant_id === restaurantId && r.menu)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .forEach((r) => r.menu.forEach(({ name: n, price }) => dishes.set(n, { name: n, price })))
    return [...dishes.values()]
  }, false),

  createRun: (f) => call((db) => {
    const uid = currentUserId()
    if (db.participations[uid]) fail('ALREADY_PARTICIPATING')
    validateRun(db, f)
    const menu = validateMenu(f.menu)
    const run = {
      menu,
      id: uuid(), helper_id: uid, restaurant_id: f.restaurant_id, pickup_location_id: f.pickup_location_id,
      max_orders: Number(f.max_orders), order_deadline: iso(f.order_deadline), pickup_time: iso(f.pickup_time),
      notes: (f.notes ?? '').trim(), status: 'OPEN', created_at: iso(now()), updated_at: iso(now()), closed_at: null, ended_at: null,
    }
    db.runs.push(run)
    db.participations[uid] = { user_id: uid, run_id: run.id, role: 'HELPER', order_id: null }
    postSystem(db, run.id, '代買團已發布，等待同學加入。')
    return run.id
  }),

  updateRun: (runId, f) => call((db) => {
    const uid = currentUserId()
    const run = db.runs.find((r) => r.id === runId) ?? fail('RUN_NOT_FOUND')
    if (run.helper_id !== uid) fail('NOT_RUN_HELPER')
    if (run.status !== 'OPEN') fail('RUN_NOT_OPEN')
    if (activeOrders(db, runId).length) fail('RUN_LOCKED')
    if (run.menu && f.restaurant_id !== run.restaurant_id) fail('MENU_RESTAURANT_LOCKED')
    validateRun(db, f)
    Object.assign(run, {
      restaurant_id: f.restaurant_id, pickup_location_id: f.pickup_location_id, max_orders: Number(f.max_orders),
      order_deadline: iso(f.order_deadline), pickup_time: iso(f.pickup_time), notes: (f.notes ?? '').trim(), updated_at: iso(now()),
    })
    postSystem(db, runId, 'Helper 已更新開團條件。')
  }),

  closeRun: (runId) => call((db) => {
    const run = helperRun(db, runId)
    if (run.status !== 'OPEN') fail('RUN_NOT_OPEN')
    run.status = 'CLOSED'
    run.closed_at = run.updated_at = iso(now())
    postSystem(db, runId, 'Helper 已停止接單。')
    tryEndRun(db, run)
  }),

  startPurchasing: (runId) => call((db) => {
    const run = helperRun(db, runId)
    if (!['OPEN', 'CLOSED'].includes(run.status)) fail('INVALID_RUN_STATUS')
    const joined = db.orders.filter((o) => o.run_id === runId && o.status === 'JOINED')
    if (!joined.length) fail('NO_ORDERS')
    run.status = 'PURCHASING'
    run.closed_at ??= iso(now())
    joined.forEach((o) => setOrder(o, 'PURCHASING'))
    postSystem(db, runId, 'Helper 開始購餐，訂單內容已鎖定。')
  }),

  markReady: (runId) => call((db) => {
    const run = helperRun(db, runId)
    if (run.status !== 'PURCHASING') fail('INVALID_RUN_STATUS')
    run.status = 'READY'
    db.orders.filter((o) => o.run_id === runId && o.status === 'PURCHASING').forEach((o) => setOrder(o, 'READY'))
    postSystem(db, runId, `餐點已買好，請到「${locationOf(run.pickup_location_id).name}」取餐，並向 Helper 出示驗證碼。`)
  }),

  cancelRun: (runId) => call((db) => {
    const uid = currentUserId()
    const run = helperRun(db, runId)
    if (!['OPEN', 'CLOSED'].includes(run.status)) fail('CANCEL_NOT_ALLOWED')
    if (db.orders.some((o) => o.run_id === runId && o.status === 'DISPUTED')) fail('RUN_HAS_DISPUTES')
    for (const order of db.orders.filter((o) => o.run_id === runId && o.status === 'JOINED')) {
      setOrder(order, 'CANCELLED')
      settleOrder(db, order, 'REFUND', uid, 'Helper 取消代買團，退回預扣愛心')
      releaseBuyer(db, order)
    }
    run.status = 'CANCELLED'
    run.ended_at = run.updated_at = iso(now())
    delete db.participations[uid]
    postSystem(db, runId, 'Helper 已取消代買團，所有預扣愛心已退回。')
  }),

  joinRun: (runId, items) => call((db) => {
    const uid = currentUserId()
    const run = db.runs.find((r) => r.id === runId) ?? fail('RUN_NOT_FOUND')
    if (run.helper_id === uid) fail('CANNOT_JOIN_OWN_RUN')
    if (run.status !== 'OPEN' || new Date(run.order_deadline) <= now()) fail('RUN_NOT_OPEN')
    if (db.participations[uid]) fail('ALREADY_PARTICIPATING')
    if (activeOrders(db, runId).length >= run.max_orders) fail('RUN_FULL')
    const cost = db.settings.join_cost_points
    if (db.wallets[uid].available <= 0 || db.wallets[uid].available < cost) fail('INSUFFICIENT_POINTS')
    const clean = validateItems(db, items, run)
    const order = { id: uuid(), run_id: runId, buyer_id: uid, status: 'JOINED', created_at: iso(now()), updated_at: iso(now()), ended_at: null }
    db.orders.push(order)
    clean.forEach((item) => db.items.push({ order_id: order.id, ...item }))
    addTx(db, uid, order.id, 'HOLD', -cost, cost, '加入代買團預扣', uid)
    db.participations[uid] = { user_id: uid, run_id: runId, role: 'BUYER', order_id: order.id }
    db.verifications[order.id] = { code: String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0'), failed_attempts: 0, locked_until: null, used_at: null }
    postSystem(db, runId, `${name(db, uid)} 加入了代買團。`)
    return order.id
  }),

  updateOrder: (orderId, items) => call((db) => {
    const uid = currentUserId()
    const { order, run } = getRunAndOrder(db, orderId)
    if (order.buyer_id !== uid) fail('NOT_ORDER_OWNER')
    if (order.status !== 'JOINED' || run.status !== 'OPEN' || new Date(run.order_deadline) <= now()) fail('ORDER_LOCKED')
    const clean = validateItems(db, items, run)
    db.items = db.items.filter((i) => i.order_id !== orderId)
    clean.forEach((item) => db.items.push({ order_id: orderId, ...item }))
    order.updated_at = iso(now())
    postSystem(db, run.id, `${name(db, uid)} 修改了購餐需求。`)
  }),

  cancelOrder: (orderId) => call((db) => {
    const uid = currentUserId()
    const { order, run } = getRunAndOrder(db, orderId)
    if (order.buyer_id !== uid) fail('NOT_ORDER_OWNER')
    if (order.status !== 'JOINED' || run.status !== 'OPEN' || new Date(run.order_deadline) <= now()) fail('CANCEL_NOT_ALLOWED')
    setOrder(order, 'CANCELLED')
    settleOrder(db, order, 'REFUND', uid, 'Buyer 取消訂單，退回預扣愛心')
    releaseBuyer(db, order)
    postSystem(db, run.id, `${name(db, uid)} 取消訂單並退出代買團。`)
  }),

  getPickupCode: (orderId) => call((db) => {
    const uid = currentUserId()
    const order = db.orders.find((o) => o.id === orderId)
    const ver = db.verifications[orderId]
    if (!order || order.buyer_id !== uid || !['JOINED', 'PURCHASING', 'READY'].includes(order.status) || ver?.used_at) fail('CODE_UNAVAILABLE')
    return ver.code
  }, false),

  async verifyPickup(orderId, code) {
    await delay()
    // 錯誤驗證也要寫回嘗試次數，因此不走「失敗即丟棄」的 call()
    return tx((db) => {
      const uid = currentUserId()
      const { order, run } = getRunAndOrder(db, orderId)
      if (run.helper_id !== uid) fail('NOT_RUN_HELPER')
      const ver = db.verifications[orderId]
      if (ver.used_at || order.status === 'COMPLETED') fail('ALREADY_VERIFIED')
      if (order.status !== 'READY') fail('ORDER_NOT_READY')
      if (ver.locked_until && new Date(ver.locked_until) > now()) return { ok: false, locked_until: ver.locked_until, remaining_attempts: 0 }
      if (code !== ver.code) {
        const failed = ver.failed_attempts + 1
        if (failed >= db.settings.verify_max_attempts) {
          ver.failed_attempts = 0
          ver.locked_until = iso(Date.now() + db.settings.verify_lock_minutes * 60_000)
          return { ok: false, locked_until: ver.locked_until, remaining_attempts: 0 }
        }
        ver.failed_attempts = failed
        ver.locked_until = null
        return { ok: false, remaining_attempts: db.settings.verify_max_attempts - failed }
      }
      ver.used_at = iso(now())
      setOrder(order, 'COMPLETED')
      const contributionCountBefore = db.helperContributions.length
      const earned = settleOrder(db, order, 'PAYOUT', uid, '累計完成 3 筆代買訂單獎勵')
      releaseBuyer(db, order)
      const contributionCounted = db.helperContributions.length > contributionCountBefore
      postSystem(db, run.id, `${name(db, order.buyer_id)} 已完成取餐。${earned ? 'Helper 累計完成 3 筆代買訂單，獲得 1 顆愛心。' : ''}`)
      tryEndRun(db, run)
      return {
        ok: true,
        earned_hearts: earned,
        contribution_counted: contributionCounted,
        helper_progress: db.wallets[run.helper_id].helper_progress,
      }
    })
  },

  reportDispute: (orderId, reason) => call((db) => {
    const uid = currentUserId()
    const { order, run } = getRunAndOrder(db, orderId)
    if (![order.buyer_id, run.helper_id].includes(uid)) fail('NOT_ORDER_PARTY')
    if (!['JOINED', 'PURCHASING', 'READY'].includes(order.status)) fail('DISPUTE_NOT_ALLOWED')
    if (!reason?.trim()) fail('REASON_REQUIRED')
    setOrder(order, 'DISPUTED')
    const dispute = { id: uuid(), order_id: orderId, run_id: run.id, reporter_id: uid, reason: reason.trim().slice(0, 300), status: 'OPEN', resolution: null, resolution_note: '', created_at: iso(now()), resolved_at: null }
    db.disputes.push(dispute)
    postSystem(db, run.id, `${name(db, order.buyer_id)} 的訂單已回報交易問題，愛心暫時凍結，等待管理者處理。`)
    return dispute.id
  }),

  listOpenDisputes: () => call((db) => {
    if (!db.admins.includes(currentUserId())) fail('NOT_ADMIN')
    return db.disputes.filter((d) => d.status === 'OPEN').map((d) => ({
      id: d.id, reason: d.reason, created_at: d.created_at,
      reporter_name: d.reporter_id ? name(db, d.reporter_id) : '系統',
      order: orderJson(db, db.orders.find((o) => o.id === d.order_id)),
      run: runJson(db, db.runs.find((r) => r.id === d.run_id)),
    }))
  }, false),

  resolveDispute: (disputeId, resolution, note = '') => call((db) => {
    const uid = currentUserId()
    if (!db.admins.includes(uid)) fail('NOT_ADMIN')
    if (!['REFUND_BUYER', 'PAY_HELPER'].includes(resolution)) fail('INVALID_RESOLUTION')
    const dispute = db.disputes.find((d) => d.id === disputeId && d.status === 'OPEN') ?? fail('DISPUTE_NOT_FOUND')
    const { order, run } = getRunAndOrder(db, dispute.order_id)
    if (order.status !== 'DISPUTED') fail('DISPUTE_NOT_FOUND')
    const label = resolution === 'REFUND_BUYER' ? '退回 Buyer' : '發放給 Helper'
    settleOrder(db, order, resolution === 'REFUND_BUYER' ? 'REFUND' : 'PAYOUT', uid, `管理者結案：${note.trim() || label}`)
    setOrder(order, 'RESOLVED')
    Object.assign(dispute, { status: 'RESOLVED', resolution, resolution_note: note.trim(), resolved_by: uid, resolved_at: iso(now()) })
    releaseBuyer(db, order)
    postSystem(db, run.id, `管理者已處理 ${name(db, order.buyer_id)} 的異常訂單（愛心${label}）。`)
    tryEndRun(db, run)
  }),

  listMessages: (runId, afterId = 0) => call((db) => {
    if (!isMember(db, runId, currentUserId())) fail('NOT_RUN_MEMBER')
    return db.messages.filter((m) => m.run_id === runId && m.id > afterId)
      .map((m) => ({ ...m, sender_name: m.sender_id ? name(db, m.sender_id) : null }))
  }, false),

  sendMessage: (runId, body) => call((db) => {
    const uid = currentUserId()
    const text = String(body ?? '').trim()
    if (!text || text.length > 500) fail('MESSAGE_INVALID')
    if (!canWrite(db, runId, uid)) fail(isMember(db, runId, uid) ? 'CHAT_READ_ONLY' : 'NOT_RUN_MEMBER')
    const message = { id: ++db.seq.msg, run_id: runId, sender_id: uid, kind: 'TEXT', body: text, created_at: iso(now()) }
    db.messages.push(message)
    return message.id
  }),

  subscribeChanges(callback) {
    const handler = (detail) => { if (detail?.type === 'changes') callback() }
    listeners.add(handler)
    return () => listeners.delete(handler)
  },

  subscribeMessages(_runId, { onMessage, onReconnect }) {
    const handler = (detail) => { if (detail?.type === 'changes') onMessage() }
    listeners.add(handler)
    onReconnect()
    return () => listeners.delete(handler)
  },
}

function helperRun(db, runId) {
  const run = db.runs.find((r) => r.id === runId) ?? fail('RUN_NOT_FOUND')
  if (run.helper_id !== currentUserId()) fail('NOT_RUN_HELPER')
  return run
}

// ───────────── Demo 專用工具（只存在於本機 Demo） ─────────────
export const demoTools = {
  // 模擬時間經過，用來展示截止與逾時：把該團的時間往前移
  async fastForward(runId, target) {
    tx((db) => {
      const run = db.runs.find((r) => r.id === runId)
      if (!run) return
      const t = Date.now()
      if (target === 'deadline') {
        run.order_deadline = iso(t - 1000)
        if (new Date(run.pickup_time) <= new Date(run.order_deadline)) run.pickup_time = iso(t + 30 * 60_000)
      } else if (target === 'timeout') {
        run.order_deadline = iso(Math.min(new Date(run.order_deadline).getTime(), t - 2 * 3600_000))
        run.pickup_time = iso(t - (db.settings.pickup_timeout_minutes + 1) * 60_000)
      }
    })
    expireRuns()
  },
  // 展示寵物用：直接增減愛心
  adjustHearts(delta) {
    tx((db) => {
      const wallet = db.wallets[currentUserId()]
      wallet.available = Math.max(0, wallet.available + delta)
    })
  },
  // 展示寵物用：模擬完成代買，每滿 3 筆照規則發 1 顆愛心
  addDeliveries(count) {
    tx((db) => {
      const uid = currentUserId()
      const wallet = db.wallets[uid]
      const total = wallet.helper_progress + count
      wallet.helper_progress = total % 3
      if (total >= 3) addTx(db, uid, null, 'EARN', Math.floor(total / 3), 0, 'Demo 模擬代買', uid)
    })
  },
  reset() {
    localStorage.removeItem(DB_KEY)
    load()
    const detail = { type: 'changes' }
    notify(detail)
    channel?.postMessage(detail)
  },
}
