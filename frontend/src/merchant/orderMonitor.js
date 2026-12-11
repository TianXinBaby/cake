export { createOrderMonitor } from '../composables/orderMonitor.js'

// OrderStatus.java / 原始需求 3.3.1：支付成功 0 -> 7，商家接单 7 -> 1。
export const WAITING_FOR_ACCEPTANCE = 7

// API-07 每页上限 100；独立于屏幕分页和筛选，不将当前页误当全部待接单。
export async function readWaitingOrders(list, options) {
  const found = new Map()
  let expectedTotal
  for (let page = 1; ; page += 1) {
    const value = await list({ page, size: 100, status: WAITING_FOR_ACCEPTANCE }, options)
    if (options.signal.aborted) return null
    const total = Number(value.total)
    const rows = value.records
    if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(rows)) throw new Error('待接单队列暂时不可用')
    if (expectedTotal !== undefined && expectedTotal !== total) throw new Error('待接单队列正在变化，将在下次刷新重试')
    expectedTotal = total
    for (const order of rows) {
      if (Number(order.status) === WAITING_FOR_ACCEPTANCE) found.set(String(order.id), order)
    }
    if (page * 100 >= total) {
      if (found.size !== total) throw new Error('待接单队列正在变化，将在下次刷新重试')
      return { total, orders: [...found.values()] }
    }
    if (!rows.length) throw new Error('待接单队列暂时不可用')
  }
}
