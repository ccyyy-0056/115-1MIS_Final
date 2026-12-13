import { Bell, Wallet } from 'lucide-react'
import { buyerOrdersFeature } from '../buyer/BuyerPage'
import { helperRunsFeature } from '../helper/HelperPage'

export const walletFeature = { to: '/account/wallet', icon: Wallet, title: '愛心紀錄', description: '查看完整愛心異動紀錄。' }

export const accountSettingsFeatures = [
  { to: '/account/notifications', icon: Bell, title: '通知設定', description: '管理訂單、聊天室、愛心等通知偏好。' },
]

export const accountFeatures = [walletFeature, buyerOrdersFeature, helperRunsFeature, ...accountSettingsFeatures]
