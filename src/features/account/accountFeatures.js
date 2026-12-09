import { Bell, Wallet } from 'lucide-react'
import { buyerOrdersFeature } from '../buyer/BuyerPage'
import { helperRunsFeature } from '../helper/HelperPage'

export const walletFeature = { to: '/account/wallet', icon: Wallet, title: '點數錢包', description: '查看可用、預扣點數與完整異動紀錄。' }

export const accountSettingsFeatures = [
  { to: '/account/notifications', icon: Bell, title: '通知設定', description: '此處預留未來的通知偏好設定。' },
]

export const accountFeatures = [walletFeature, buyerOrdersFeature, helperRunsFeature, ...accountSettingsFeatures]
