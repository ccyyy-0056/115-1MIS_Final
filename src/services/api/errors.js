// 後端（SQL RPC 與 Demo 後端）共用的錯誤代碼 → 中文訊息
const messages = {
  NOT_AUTHENTICATED: '登入狀態已失效，請重新登入。',
  STUDENT_GOOGLE_REQUIRED: '請使用已由 Google 驗證的政大 Google Workspace 帳號（@g.nccu.edu.tw）。',
  SESSION_REPLACED: '此帳號已在其他裝置登入，這台裝置已自動登出。',
  ALREADY_PARTICIPATING: '你目前已有進行中的代買活動，結案後才能再開團或加入。',
  RESTAURANT_NOT_FOUND: '找不到這間餐廳，請重新從地圖選擇。',
  RESTAURANT_INVALID: '請填寫店名、完整地址，並在地圖上選擇有效位置。',
  PICKUP_LOCATION_NOT_FOUND: '請選擇取餐地點。',
  MAX_ORDERS_INVALID: '接單上限不符合系統設定。',
  DEADLINE_IN_PAST: '收單截止時間必須晚於現在。',
  PICKUP_BEFORE_DEADLINE: '取餐時間必須晚於收單截止時間。',
  NOTES_TOO_LONG: '補充說明最多 200 字。',
  RUN_NOT_FOUND: '找不到這個代買團，可能已結束或你沒有權限查看。',
  NOT_RUN_HELPER: '只有發起這個代買團的 Helper 可以執行此操作。',
  RUN_NOT_OPEN: '這個代買團已停止接單。',
  RUN_LOCKED: '已有 Buyer 加入，開團條件已鎖定，請透過聊天室協調。',
  INVALID_RUN_STATUS: '目前的代買團狀態無法執行此操作。',
  NO_ORDERS: '目前沒有可購買的訂單。',
  CANCEL_NOT_ALLOWED: '已超過可取消的時間。若有問題，請使用「回報交易問題」。',
  RUN_HAS_DISPUTES: '有異常訂單尚待管理者處理，暫時無法取消整團。',
  CANNOT_JOIN_OWN_RUN: '不能加入自己發起的代買團。',
  RUN_FULL: '這個代買團已額滿。',
  INSUFFICIENT_POINTS: '愛心不足，無法加入代買團。你仍可擔任 Helper，累計完成不同 Buyer 的訂單可獲得愛心。',
  ITEMS_REQUIRED: '請至少填寫一項餐點。',
  ITEM_NAME_INVALID: '請填寫餐點名稱（最多 60 字）。',
  ITEM_QUANTITY_INVALID: '餐點數量至少為 1。',
  TOO_MANY_ITEMS: '每筆訂單的餐點總數量最多 2 份。',
  MENU_REQUIRED: '請至少新增一項餐點。',
  MENU_NAME_INVALID: '請填寫餐點名稱（最多 20 字）。',
  MENU_PRICE_INVALID: '價格需為 1 到 100000 的整數。',
  MENU_DUPLICATE: '菜單裡有重複的餐點名稱。',
  MENU_ITEM_NOT_FOUND: '這項餐點不在這個代買團的菜單裡。',
  MENU_RESTAURANT_LOCKED: '菜單已鎖定，無法更換餐廳。',
  ORDER_NOT_FOUND: '找不到這筆訂單。',
  NOT_ORDER_OWNER: '這不是你的訂單。',
  ORDER_LOCKED: '已截止或 Helper 已開始購餐，無法修改訂單，請透過聊天室協調。',
  CODE_UNAVAILABLE: '這筆訂單目前沒有可用的驗證碼。',
  ALREADY_VERIFIED: '這筆訂單已完成驗證。',
  ORDER_NOT_READY: '需先將代買團更新為「待取餐」，才能驗證取餐。',
  NOT_ORDER_PARTY: '只有這筆訂單的 Buyer 或 Helper 可以回報問題。',
  DISPUTE_NOT_ALLOWED: '這筆訂單目前無法回報問題。',
  REASON_REQUIRED: '請說明遇到的問題。',
  NOT_ADMIN: '只有管理者可以執行此操作。',
  INVALID_RESOLUTION: '請選擇處理方式。',
  DISPUTE_NOT_FOUND: '這筆異常已處理或不存在。',
  MESSAGE_INVALID: '訊息需為 1 到 500 字。',
  CHAT_READ_ONLY: '聊天室目前為唯讀。',
  NOT_RUN_MEMBER: '你不是這個代買團的成員，無法查看聊天室。',
}

export class ApiError extends Error {
  constructor(code, detail) {
    super(messages[code] ?? '操作失敗，請稍後再試。')
    this.code = code
    this.detail = detail
    // 帳號在其他裝置登入：通知 AuthProvider 登出這台裝置
    if (code === 'SESSION_REPLACED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_REPLACED_EVENT))
    }
  }
}

export const SESSION_REPLACED_EVENT = 'campusbuy:session-replaced'

export function toApiError(error) {
  if (error instanceof ApiError) return error
  const raw = error?.message ?? ''
  const code = Object.keys(messages).find((key) => raw === key || raw.startsWith(`${key}`))
  if (code) return new ApiError(code)
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    return Object.assign(new ApiError('UNKNOWN'), { message: '找不到後端函式，請管理者執行 V0.2 的資料庫 migration。' })
  }
  if (error instanceof TypeError) return Object.assign(new ApiError('UNKNOWN'), { message: '網路連線失敗，請檢查網路後再試。' })
  return Object.assign(new ApiError('UNKNOWN'), { message: '操作失敗，請稍後再試。', cause: error })
}
