export const runStatus = {
  OPEN: { label: '開放接單', tone: 'green' },
  CLOSED: { label: '停止接單', tone: 'orange' },
  PURCHASING: { label: '購餐中', tone: 'orange' },
  READY: { label: '待取餐', tone: 'blue' },
  COMPLETED: { label: '已結束', tone: 'gray' },
  CANCELLED: { label: '已取消', tone: 'gray' },
}

export const orderStatus = {
  JOINED: { label: '已加入', tone: 'green' },
  PURCHASING: { label: '購餐中', tone: 'orange' },
  READY: { label: '待取餐', tone: 'blue' },
  COMPLETED: { label: '已完成', tone: 'gray' },
  CANCELLED: { label: '已取消', tone: 'gray' },
  DISPUTED: { label: '異常待處理', tone: 'red' },
  RESOLVED: { label: '管理者已結案', tone: 'gray' },
}

export const pointKinds = {
  INITIAL: '初始點數',
  HOLD: '加入預扣',
  REFUND: '退回點數',
  SPEND: '完成交易',
  EARN: '代買報酬',
}

export const ORDER_STEPS = ['JOINED', 'PURCHASING', 'READY', 'COMPLETED']
