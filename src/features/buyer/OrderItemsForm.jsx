import { Minus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { translate as t } from '../../lib/i18n'

const blank = { name: '', quantity: 1, note: '' }

// 組員 D：購餐需求輸入。每筆訂單餐點總數量上限由系統參數決定（預設 2 份）。
export function OrderItemsForm({ initialItems, maxItems = 2, submitLabel, pending, onSubmit, children }) {
  const [items, setItems] = useState(initialItems?.length ? initialItems : [{ ...blank }])
  const total = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0)
  const over = total > maxItems
  const update = (index, patch) => setItems((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  return (
    <form className="form-stack" onSubmit={(e) => { e.preventDefault(); onSubmit(items) }}>
      {items.map((item, index) => (
        <fieldset key={index} className="item-fieldset">
          <legend>{t('餐點 {index}', { index: index + 1 })}</legend>
          <div className="field">
            <label htmlFor={`item-name-${index}`}>{t('餐點名稱')}</label>
            <input id={`item-name-${index}`} value={item.name} maxLength={60} required placeholder={t('例如：雞腿便當')}
              onChange={(e) => update(index, { name: e.target.value })} />
          </div>
          <div className="field-row field-row--qty">
            <div className="field">
              <span className="label">{t('數量')}</span>
              <div className="stepper">
                <button type="button" className="icon-button" aria-label={t('減少數量')} disabled={item.quantity <= 1}
                  onClick={() => update(index, { quantity: item.quantity - 1 })}><Minus size={17} /></button>
                <output aria-live="polite">{item.quantity}</output>
                <button type="button" className="icon-button" aria-label={t('增加數量')} disabled={total >= maxItems}
                  onClick={() => update(index, { quantity: item.quantity + 1 })}><Plus size={17} /></button>
              </div>
            </div>
            <div className="field">
              <label htmlFor={`item-note-${index}`}>{t('口味／備註')}</label>
              <input id={`item-note-${index}`} value={item.note} maxLength={120} placeholder={t('不要辣、飯少')}
                onChange={(e) => update(index, { note: e.target.value })} />
            </div>
          </div>
          {items.length > 1 && (
            <button type="button" className="link-button" onClick={() => setItems((list) => list.filter((_, i) => i !== index))}>
              <Trash2 size={15} aria-hidden="true" />{t('移除這項')}
            </button>
          )}
        </fieldset>
      ))}
      <div className="items-footer">
        <span className={over ? 'text-danger' : 'muted'}>{t('共 {total} 份（上限 {max} 份）', { total, max: maxItems })}</span>
        {total < maxItems && (
          <button type="button" className="button button--secondary" onClick={() => setItems((list) => [...list, { ...blank }])}>
            <Plus size={17} aria-hidden="true" />{t('再加一項')}
          </button>
        )}
      </div>
      {children}
      <button className="button button--primary" type="submit" disabled={pending || over}>{pending ? t('處理中…') : submitLabel}</button>
    </form>
  )
}
