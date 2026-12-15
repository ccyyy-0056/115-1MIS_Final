import { ArrowLeft, Lock, SendHorizontal, UsersRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { formatTime } from '../../lib/format'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api } from '../../services/api'
import { useAuth } from '../auth/AuthProvider'

// 組員 E：每個 Run 一個群組聊天室。訊息存在資料庫，Realtime 只負責通知「有新訊息」，
// 收到通知或重新連線時，以最後一則訊息 ID 補抓遺漏的訊息。
function useMessages(runId, enabled) {
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const lastId = useRef(0)
  const loading = useRef(false)

  const sync = useCallback(async () => {
    if (loading.current) return
    loading.current = true
    try {
      const fresh = await api.listMessages(runId, lastId.current)
      if (fresh.length) {
        lastId.current = fresh.at(-1).id
        setMessages((list) => [...list, ...fresh.filter((m) => !list.some((x) => x.id === m.id))])
      }
      setError('')
    } catch (cause) {
      setError(cause.message)
    } finally {
      loading.current = false
    }
  }, [runId])

  useEffect(() => {
    if (!enabled) return
    lastId.current = 0
    setMessages([])
    const unsubscribe = api.subscribeMessages(runId, { onMessage: sync, onReconnect: sync })
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unsubscribe()
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [runId, enabled, sync])

  return { messages, error, sync }
}

export function ChatPage() {
  const { runId } = useParams()
  const { user } = useAuth()
  const { data, error, loading } = useLiveQuery(() => api.getRunDetail(runId), [runId])
  const canRead = Boolean(data?.can_chat_read)
  const { messages, error: chatError, sync } = useMessages(runId, canRead)
  const send = useAction()
  const [draft, setDraft] = useState('')
  const listRef = useRef(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  if (loading) return <Loading>{t('讀取聊天室中…')}</Loading>
  if (error) return <Feedback>{error}</Feedback>
  if (!canRead) return <Feedback>{t('你不是這個代買團的成員，無法查看聊天室。')}</Feedback>

  const { run, viewer_role: role, members } = data
  const back = role === 'HELPER' ? `/helper/runs/${run.id}` : `/buyer/runs/${run.id}`
  const readOnlyReason = ['COMPLETED', 'CANCELLED'].includes(run.status)
    ? t('代買團已結束，聊天室已封存為唯讀。')
    : t('你的訂單已結案，聊天室對你改為唯讀。')

  async function handleSubmit(event) {
    event.preventDefault()
    const body = draft.trim()
    if (!body) return
    const id = await send.run(() => api.sendMessage(run.id, body))
    if (id) {
      setDraft('')
      sync()
    }
  }

  return (
    <div className="chat">
      <div className="chat-head">
        <Link to={back} className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回')}</Link>
        <div className="chat-title">
          <h1>{restaurantName(run.restaurant)}</h1>
          <StatusBadge status={run.status} />
        </div>
        <p className="muted small"><UsersRound size={14} aria-hidden="true" /> {members.map((m) => `${m.name}${m.role === 'HELPER' ? '（Helper）' : ''}`).join('、')}</p>
      </div>

      <ol className="chat-list" ref={listRef} aria-live="polite">
        {messages.map((m) => m.kind === 'SYSTEM' ? (
          <li key={m.id} className="chat-system"><span>{t(m.body)}</span><time>{formatTime(m.created_at)}</time></li>
        ) : (
          <li key={m.id} className={`chat-bubble ${m.sender_id === user.id ? 'chat-bubble--mine' : ''}`}>
            {m.sender_id !== user.id && <span className="chat-sender">{m.sender_name}{m.sender_id === run.helper.id && '・Helper'}</span>}
            <p>{m.body}</p>
            <time>{formatTime(m.created_at)}</time>
          </li>
        ))}
      </ol>

      <Feedback>{chatError || send.error}</Feedback>
      {data.can_chat_write ? (
        <form className="chat-input" onSubmit={handleSubmit}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} placeholder={t('輸入訊息…')} aria-label={t('訊息內容')} />
          <button className="button button--primary" disabled={send.pending || !draft.trim()} aria-label={t('傳送')}><SendHorizontal size={19} /></button>
        </form>
      ) : (
        <p className="chat-readonly"><Lock size={16} aria-hidden="true" />{readOnlyReason}</p>
      )}
    </div>
  )
}
