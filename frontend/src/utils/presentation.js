// 展示层保留后端十进制字符串的精度；不参与订单计价。
export function formatAmount(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '—'
  if (typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)) return '—'
  const match = String(value).match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) return '—'
  const integer = match[2].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${match[1]}${integer}.${(match[3] || '').padEnd(2, '0')}`
}

export function formatBeijingTime(value) {
  if (typeof value !== 'string' || !value.trim()) return '—'
  // 无时区的 DATETIME 字符串按契约解释为北京时间，避免浏览器本地时区漂移。
  const normalized = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(value) ? `${value}+08:00` : value
  const date = new Date(normalized)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date)
}

export const orderStatuses = Object.freeze({
  0: { label: '待付款', tone: 'warning' },
  7: { label: '待接单', tone: 'info' },
  1: { label: '待制作', tone: 'info' },
  5: { label: '制作中', tone: 'info' },
  2: { label: '配送中', tone: 'info' },
  6: { label: '待自提', tone: 'warning' },
  3: { label: '已完成', tone: 'success' },
  4: { label: '已取消', tone: 'neutral' },
})

export const orderEvents = Object.freeze([
  ['createTime', '订单创建'], ['payTime', '模拟支付'], ['acceptTime', '商家接单'],
  ['startTime', '开始制作'], ['deliveryTime', '开始配送'], ['readyTime', '备妥待自提'],
  ['completeTime', '订单完成'], ['cancelTime', '订单取消'],
])

export function shiftDate(value, days) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return ''
  date.setUTCDate(date.getUTCDate() + days)
  const result = date.toISOString().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : ''
}

export function statisticsRangeErrors(value = {}) {
  const errors = {}
  const civilDate = (name) => {
    const text = value[name]
    const date = typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text)
      && !text.startsWith('0000-') ? new Date(`${text}T00:00:00.000Z`) : new Date(NaN)
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
      errors[name] = ['请选择有效日期']
      return null
    }
    return date
  }
  if (!['day', 'month'].includes(value.granularity)) errors.granularity = ['请选择按日或按月统计']
  const start = civilDate('startDate'), end = civilDate('endDate')
  if (start && end) {
    const days = (end - start) / 86400000
    if (days <= 0) errors.endDate = ['结束日期必须晚于开始日期']
    else if (days > 366) errors.endDate = ['统计范围不能超过366天']
    if (value.granularity === 'month') {
      if (start.getUTCDate() !== 1 || end.getUTCDate() !== 1) errors.startDate = ['按月统计的起止日期必须均为每月1日']
      const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth()
      if (months > 12) errors.endDate = ['按月统计跨度不能超过12个月']
    }
  }
  return errors
}
