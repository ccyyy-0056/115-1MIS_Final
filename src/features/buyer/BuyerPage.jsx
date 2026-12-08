import { ReceiptText, ShoppingBag } from 'lucide-react'
import { RoleHome } from '../../components/RoleHome'

export const buyerOrdersFeature = {
  to: '/buyer/orders', icon: ReceiptText, title: '我的訂單', description: '查看購餐紀錄與進度。',
}

export const buyerFeatures = [
  { to: '/buyer/join', icon: ShoppingBag, title: '加入代買團', description: '找同學幫忙代買午餐。' },
  buyerOrdersFeature,
]

export function BuyerPage() {
  return <RoleHome role="Buyer 購餐者" description="今天想吃什麼？請同學順路幫你帶一份午餐。" features={buyerFeatures} />
}
