import { MenuOrderForm } from './MenuOrderForm'
import { OrderItemsForm } from './OrderItemsForm'

// 有菜單就從菜單選；沒有菜單（正式版目前、或舊資料）維持自行輸入
export function OrderForm({ menu, ...props }) {
  return menu?.length ? <MenuOrderForm menu={menu} {...props} /> : <OrderItemsForm {...props} />
}
