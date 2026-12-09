import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

// 讀取資料並在後端有變動時（Realtime / Demo 廣播）自動重新讀取
export function useLiveQuery(loader, deps = []) {
  const [data, setData] = useState(undefined)
  const [error, setError] = useState('')
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(async () => {
    try {
      setData(await loaderRef.current())
      setError('')
    } catch (cause) {
      setError(cause.message)
    }
  }, [])

  useEffect(() => {
    setData(undefined)
    reload()
    const unsubscribe = api.subscribeChanges(reload)
    const onFocus = () => reload()
    window.addEventListener('online', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      unsubscribe()
      window.removeEventListener('online', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, loading: data === undefined && !error, reload }
}

// 執行寫入動作並管理 pending / error 狀態
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function run(fn) {
    setPending(true)
    setError('')
    try {
      return await fn()
    } catch (cause) {
      setError(cause.message)
      return undefined
    } finally {
      setPending(false)
    }
  }
  return { pending, error, setError, run }
}
