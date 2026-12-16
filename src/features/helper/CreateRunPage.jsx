import { ArrowLeft, Coins, Store, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Feedback, Loading } from '../../components/Feedback'
import { useAction, useLiveQuery } from '../../components/useAsync'
import { toLocalInput } from '../../lib/format'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api } from '../../services/api'
import { RestaurantMap } from '../map/RestaurantMap'
import { participationBlockReason, useMyStatus } from '../status/StatusProvider'
import { emptyMenu, MenuStep } from './MenuStep'

// 組員 C：從地圖選餐廳 → Bottom Sheet 設定開團條件 → 發布
export function CreateRunPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const { status, error: statusError } = useMyStatus()
  const { data, error: loadError } = useLiveQuery(async () => {
    const [restaurants, locations] = await Promise.all([api.listRestaurants(), api.listPickupLocations()])
    return { restaurants, locations }
  })
  const restaurants = data?.restaurants
  const locations = data?.locations ?? []
  const [selected, setSelected] = useState(null)
  const [editing, setEditing] = useState(null)
  const { pending, error, setError, run } = useAction()
  // 第一步填好的開團條件、是否在第二步、以及菜單草稿（返回上一步時保留）
  const [draft, setDraft] = useState(null)
  const [onMenuStep, setOnMenuStep] = useState(false)
  const [menuRows, setMenuRows] = useState(emptyMenu)
  // 只有支援菜單的後端（目前是 Demo）且為新開團時，才有第二步
  const needsMenu = !editId && typeof api.listPastMenu === 'function'

  useEffect(() => {
    if (!editId) return
    let cancelled = false
    api.getRunDetail(editId).then((d) => {
      if (cancelled) return
      setEditing(d.run)
      setSelected(d.run.restaurant)
    }).catch((cause) => { if (!cancelled) setError(cause.message) })
    return () => { cancelled = true }
  }, [editId])

  useEffect(() => {
    if (!restaurants) return
    setSelected((previous) => previous ? restaurants.find((r) => r.id === previous.id) ?? null : null)
  }, [restaurants])

  const maxLimit = status?.settings?.max_orders_per_run ?? 5
  const blocked = !editId && status?.participation

  function chooseRestaurant(restaurant) {
    if (editing?.menu && restaurant.id !== editing.restaurant.id) {
      setError(t('菜單已鎖定，無法更換餐廳。'))
      return
    }
    if (restaurant.id !== selected?.id) setMenuRows(emptyMenu())
    setSelected(restaurant)
  }

  async function publish(fields) {
    const runId = await run(() => (editId ? api.updateRun(editId, fields).then(() => editId) : api.createRun(fields)))
    if (runId) navigate(`/helper/runs/${runId}`, { replace: true })
  }

  function handleSubmit(event) {
    event.preventDefault()
    const v = new FormData(event.currentTarget)
    const fields = {
      restaurant_id: selected.id,
      pickup_location_id: v.get('pickup_location_id'),
      max_orders: Number(v.get('max_orders')),
      order_deadline: new Date(v.get('order_deadline')).toISOString(),
      pickup_time: new Date(v.get('pickup_time')).toISOString(),
      notes: v.get('notes').trim(),
    }
    if (!needsMenu) return publish(fields)
    setError('')
    setDraft(fields)
    setOnMenuStep(true)
  }

  if (loadError || statusError) return <Feedback>{loadError || statusError}</Feedback>
  if (!restaurants || !status) return <Loading>{t('載入政大周邊餐廳中…')}</Loading>

  if (onMenuStep && selected) {
    return (
      <MenuStep restaurant={selected} rows={menuRows} onChange={setMenuRows} pending={pending} error={error}
        onBack={() => { setError(''); setOnMenuStep(false) }}
        onPublish={(menu) => publish({ ...draft, restaurant_id: selected.id, menu })} />
    )
  }

  const base = editing ?? (draft && { ...draft, pickup_location: { id: draft.pickup_location_id } }) ?? {}
  const deadline = base.order_deadline ?? new Date(Date.now() + 30 * 60_000)
  const pickup = base.pickup_time ?? new Date(Date.now() + 60 * 60_000)

  return (
    <div className="create-run">
      <div className="page-top">
        <Link to={editId ? `/helper/runs/${editId}` : '/helper'} className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('返回')}</Link>
        <h1 className="page-title">{t(editId ? '修改開團條件' : '選擇餐廳')}</h1>
        <p className="muted">{t('點擊地圖上的橘色圓點選擇餐廳。')}</p>
      </div>
      {blocked && <Feedback>{participationBlockReason(status)}</Feedback>}
      {restaurants.length === 0 && <Feedback>目前沒有可選店家，請管理者先在「店家管理」新增或啟用店家。</Feedback>}
      {!selected && <Feedback>{error}</Feedback>}
      <RestaurantMap restaurants={restaurants} pickupLocations={locations} selectedId={selected?.id} onSelect={chooseRestaurant} />

      <div className={`sheet ${selected ? 'sheet--open' : ''}`} role="dialog" aria-modal="false" aria-labelledby="sheet-title" hidden={!selected}>
        {selected && (
          <form className="form-stack" onSubmit={handleSubmit} aria-busy={pending} key={selected.id + (editing?.id ?? '')}>
            <div className="sheet-head">
              <span className="tile-icon"><Store size={22} aria-hidden="true" /></span>
              <div>
                <h2 id="sheet-title">{restaurantName(selected)}</h2>
                <p className="muted small">{selected.address}</p>
                <p className="muted small">{[t(selected.category), selected.description].filter(Boolean).join('・')}</p>
              </div>
              <button type="button" className="icon-button" onClick={() => setSelected(null)} aria-label={t('關閉開團表單')}><X size={20} /></button>
            </div>
            <Feedback>{error}</Feedback>
            <div className="field">
              <label htmlFor="pickup_location_id">{t('取餐地點')}</label>
              <select id="pickup_location_id" name="pickup_location_id" defaultValue={base.pickup_location?.id ?? locations[0]?.id} required>
                {locations.map((l) => <option key={l.id} value={l.id}>{t(l.name)}（{t(l.description)}）</option>)}
              </select>
            </div>
            <div className="field-row field-row--even">
              <div className="field">
                <label htmlFor="order_deadline">{t('收單截止')}</label>
                <input id="order_deadline" name="order_deadline" type="datetime-local" defaultValue={toLocalInput(deadline)} required />
              </div>
              <div className="field">
                <label htmlFor="pickup_time">{t('取餐時間')}</label>
                <input id="pickup_time" name="pickup_time" type="datetime-local" defaultValue={toLocalInput(pickup)} required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="max_orders">{t('接單上限（最多 {limit} 位 Buyer）', { limit: maxLimit })}</label>
              <input id="max_orders" name="max_orders" type="number" min={1} max={maxLimit} defaultValue={base.max_orders ?? Math.min(3, maxLimit)} required />
            </div>
            <div className="field">
              <label htmlFor="notes">{t('補充說明（選填）')}</label>
              <textarea id="notes" name="notes" maxLength={200} rows={2} defaultValue={base.notes ?? ''} placeholder={t('例如：只收便當類、會在 12:10 出發')} />
            </div>
            <p className="reward-note"><Coins size={17} aria-hidden="true" />{t('每累計完成 3 筆代買訂單，可獲得 1 顆愛心。')}</p>
            <button className="button button--primary" type="submit" disabled={pending || Boolean(blocked)}>
              {pending ? t('處理中…') : editId ? t('儲存修改') : t(needsMenu ? '下一步：設定餐點' : '確認發布代買團')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
