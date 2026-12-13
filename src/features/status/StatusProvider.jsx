import { createContext, useContext } from 'react'
import { useLiveQuery } from '../../components/useAsync'
import { api } from '../../services/api'

const StatusContext = createContext(null)

// 目前帳號的愛心、Helper 累計進度、進行中交易與管理者身分，全站共用
export function StatusProvider({ children }) {
  const { data, error, reload } = useLiveQuery(() => api.getMyStatus())
  return <StatusContext.Provider value={{ status: data, error, reload }}>{children}</StatusContext.Provider>
}

export function useMyStatus() {
  return useContext(StatusContext)
}

export function participationBlockReason(status) {
  const p = status?.participation
  if (!p) return ''
  if (p.order_status === 'DISPUTED') return '你有一筆異常待處理的訂單，管理者結案前無法開團或加入。'
  if (p.role === 'HELPER') return '你目前有進行中的代買團，結案後才能再開團或加入其他團。'
  return '你目前已加入一個代買團，完成或取消後才能開團或加入其他團。'
}
