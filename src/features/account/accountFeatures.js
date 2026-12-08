import { Bell, Wallet } from 'lucide-react'
import { buyerOrdersFeature } from '../buyer/BuyerPage'
import { helperRunsFeature } from '../helper/HelperPage'

export const accountSettingsFeatures = [
  { to: '/account/wallet', icon: Wallet, title: '錢包', description: '此處預留未來的錢包功能。' },
  { to: '/account/notifications', icon: Bell, title: '通知設定', description: '此處預留未來的通知偏好設定。' },
]

export const accountFeatures = [buyerOrdersFeature, helperRunsFeature, ...accountSettingsFeatures]
