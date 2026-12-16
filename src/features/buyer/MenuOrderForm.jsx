import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { formatPrice } from '../../lib/format'
import { translate as t } from '../../lib/i18n'

// 有菜單的代買團：Buyer 只能從菜單選份數，金額自動加總
export function MenuOrderForm({ menu, initialItems, maxItems = 2, submitLabel, pending, onSubmit, children }) {
  const [picked, setPicked] = useState(() => Object.fromEntries(
    (initialItems ?? []).map((i) => [i.menu_item_id, { quantity: i.quantity, note: i.note ?? '' }]),
  ))
  const chosen = menu.filter((dish) => picked[dish.id]?.quantity > 0)
  const total = chosen.reduce((sum, dish) => sum + picked[dish.id].quantity, 0)
  const amount = chosen.reduce((sum, dish) => sum + picked[dish.id].quantity * dish.price, 0)
  const update = (id, patch) => setPicked((current) => ({ ...current, [id]: { quantity: 0, note: '', ...current[id], ...patch } }))

  function submit(event) {
    event.preventDefault()
    onSubmit(chosen.map((dish) => ({ menu_item_id: dish.id, ...picked[dish.id] })))
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      <ul className="menu-list">
        {menu.map((dish) => {
          const quantity = picked[dish.id]?.quantity ?? 0
          return (
            <li key={dish.id} className={quantity ? 'menu-item menu-item--picked' : 'menu-item'}>
              <div className="menu-item-main">
                <div><strong>{dish.name}</strong><span className="muted">{formatPrice(dish.price)}</span></div>
                <div className="stepper">
                  <button type="button" className="icon-button" aria-label={`${t('減少數量')} ${dish.name}`} disabled={quantity === 0}
                    onClick={() => update(dish.id, { quantity: quantity - 1 })}><Minus size={17} /></button>
                  <output aria-live="polite">{quantity}</output>
                  <button type="button" className="icon-button" aria-label={`${t('增加數量')} ${dish.name}`} disabled={total >= maxItems}
                    onClick={() => update(dish.id, { quantity: quantity + 1 })}><Plus size={17} /></button>
                </div>
              </div>
              {quantity > 0 && (
                <input aria-label={`${t('口味／備註')} ${dish.name}`} value={picked[dish.id].note} maxLength={120}
                  placeholder={t('不要辣、飯少')} onChange={(e) => update(dish.id, { note: e.target.value })} />
              )}
            </li>
          )
        })}
      </ul>
      <div className="items-footer">
        <span className="muted">{t('共 {total} 份（上限 {max} 份）', { total, max: maxItems })}</span>
        <strong className="menu-total">{t('合計')} {formatPrice(amount)}</strong>
      </div>
      {children}
      <button className="button button--primary" type="submit" disabled={pending || total === 0 || total > maxItems}>{pending ? t('處理中…') : submitLabel}</button>
    </form>
  )
}
