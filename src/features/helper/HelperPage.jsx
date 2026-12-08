import { ClipboardList, Plus } from 'lucide-react'
import { RoleHome } from '../../components/RoleHome'

export const helperRunsFeature = {
  to: '/helper/runs', icon: ClipboardList, title: '我的代買團', description: '查看你發起的代買團。',
}

export const helperFeatures = [
  { to: '/helper/create', icon: Plus, title: '發起代買團', description: '未來可選擇餐廳及地圖上的集合地點。' },
  helperRunsFeature,
]

export function HelperPage() {
  return <RoleHome role="Helper 代買者" description="買自己的午餐時，也可以順路幫同學帶一份。" features={helperFeatures} />
}
