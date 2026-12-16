import { ArrowLeft, History, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Feedback } from '../../components/Feedback'
import { restaurantName, translate as t } from '../../lib/i18n'
import { api } from '../../services/api'

const newRow = (dish) => ({ key: crypto.randomUUID(), name: dish?.name ?? '', price: dish ? String(dish.price) : '' })
export const emptyMenu = () => [newRow()]

// 開團第二步：Helper 列出可代買的餐點與價格。發布後菜單鎖定。
export function MenuStep({ restaurant, rows, onChange, onBack, onPublish, pending, error }) {
  const [past, setPast] = useState([])
  const focusLast = useRef(false)
  const lastInput = useRef(null)

  useEffect(() => {
    let cancelled = false
    api.listPastMenu(restaurant.id).then((list) => { if (!cancelled) setPast(list) }, () => {})
    return () => { cancelled = true }
  }, [restaurant.id])

  useEffect(() => {
    if (focusLast.current) lastInput.current?.focus()
    focusLast.current = false
  }, [rows.length])

  const filled = rows.filter((r) => r.name.trim() || r.price)
  const names = new Set(filled.map((r) => r.name.trim()))
  const importable = past.filter((dish) => !names.has(dish.name))
  const update = (key, patch) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function addRow() {
    focusLast.current = true
    onChange([...rows, newRow()])
  }

  function submit(event) {
    event.preventDefault()
    onPublish(filled.map((r) => ({ name: r.name.trim(), price: Number(r.price) })))
  }

  return (
    <>
      <button type="button" className="link-button back-link" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />{t('返回上一步')}</button>
      <h1 className="page-title">{t('設定餐點')}</h1>
      <p className="muted">{t('列出這次可以幫忙買的餐點和價格，Buyer 只能從這裡選。發布後菜單無法修改。')}</p>
      <p className="menu-restaurant">{restaurantName(restaurant)}</p>

      {importable.length > 0 && (
        <button type="button" className="button button--secondary menu-import" onClick={() => onChange([...filled, ...importable.map(newRow)])}>
          <History size={17} aria-hidden="true" />{t('帶入以前的餐點（{count} 項）', { count: importable.length })}
        </button>
      )}

      <form className="form-stack" onSubmit={submit} aria-busy={pending}>
        {rows.map((row, index) => (
          <div key={row.key} className="menu-row">
            <input ref={index === rows.length - 1 ? lastInput : null} aria-label={t('餐點名稱')} placeholder={t('餐點名稱')}
              value={row.name} maxLength={20} required={Boolean(row.price)} onChange={(e) => update(row.key, { name: e.target.value })} />
            <label className="menu-price">
              <span aria-hidden="true">NT$</span>
              <input type="number" inputMode="numeric" min={1} max={100000} step={1} aria-label={t('價格')}
                value={row.price} required={Boolean(row.name.trim())} onChange={(e) => update(row.key, { price: e.target.value })} />
            </label>
            <button type="button" className="icon-button" aria-label={t('移除這項')} disabled={rows.length === 1}
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}><Trash2 size={18} aria-hidden="true" /></button>
          </div>
        ))}
        <button type="button" className="button button--secondary" onClick={addRow}><Plus size={17} aria-hidden="true" />{t('新增餐點')}</button>
        <Feedback>{error}</Feedback>
        <button type="submit" className="button button--primary" disabled={pending || filled.length === 0}>
          {pending ? t('處理中…') : t('確認發布代買團')}
        </button>
      </form>
    </>
  )
}
