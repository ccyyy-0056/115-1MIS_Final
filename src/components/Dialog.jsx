import { CircleCheck } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { translate as t } from '../lib/i18n'

const DialogContext = createContext(null)

// 取代瀏覽器原生的 confirm／prompt／alert
// confirm()：確認回傳 true（有 input 時回傳輸入文字），取消回傳 null
export function useDialog() {
  return useContext(DialogContext)
}

function ConfirmSheet({ title, message, confirmLabel, cancelLabel, tone = 'primary', input, onDone }) {
  const ref = useRef(null)
  const [value, setValue] = useState(input?.defaultValue ?? '')

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('[data-initial-focus]').focus()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="confirm-sheet"
      aria-labelledby="confirm-title"
      onCancel={(event) => { event.preventDefault(); onDone(null) }}
      onClick={(event) => { if (event.target === ref.current) onDone(null) }}
    >
      <form className="confirm-sheet__body" onSubmit={(event) => { event.preventDefault(); onDone(input ? value : true) }}>
        <h2 id="confirm-title">{title}</h2>
        {message && <p className="muted">{message}</p>}
        {input && (
          <label className="confirm-sheet__field">
            <span>{input.label}</span>
            <textarea rows={3} value={value} onChange={(event) => setValue(event.target.value)} data-initial-focus />
          </label>
        )}
        <button type="submit" className={`button button--${tone}`}>{confirmLabel}</button>
        <button type="button" className="button button--secondary" onClick={() => onDone(null)} data-initial-focus={input ? undefined : true}>{cancelLabel ?? t('返回')}</button>
      </form>
    </dialog>
  )
}

export function DialogProvider({ children }) {
  const [request, setRequest] = useState(null)
  const [toast, setToast] = useState(null)
  const pending = useRef(null)
  const nextId = useRef(0)
  const { pathname } = useLocation()

  const finish = useCallback((result) => {
    pending.current?.(result)
    pending.current = null
    setRequest(null)
  }, [])

  const confirm = useCallback((options) => new Promise((resolve) => {
    pending.current?.(null)
    pending.current = resolve
    setRequest({ ...options, id: ++nextId.current })
  }), [])

  const notify = useCallback((message) => setToast({ message, id: ++nextId.current }), [])

  // 換頁時視為取消，避免在別的頁面執行原本的動作
  useEffect(() => () => finish(null), [pathname, finish])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <DialogContext.Provider value={{ confirm, notify }}>
      {children}
      {request && <ConfirmSheet key={request.id} {...request} onDone={finish} />}
      <div className="toast-region" role="status">
        {toast && <p key={toast.id} className="toast"><CircleCheck size={18} aria-hidden="true" />{toast.message}</p>}
      </div>
    </DialogContext.Provider>
  )
}
