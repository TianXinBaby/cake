import { orderStatuses } from '../utils/presentation.js'

// 顾客端订单自动刷新与状态变化提醒的纯逻辑。
// 状态名称始终优先使用后端返回的 statusName（OrderStatus.java 真实枚举），
// 本地 orderStatuses 只作为旧响应/测试夹具缺少该字段时的展示兜底。
export const ORDER_POLL_INTERVAL_MS = 3000

// 语义提示按“进入的新状态”给出；具体状态名称仍取自服务器 statusName。
const STATUS_ACTIONS = Object.freeze({
  7: '支付成功，等待商家接单',
  1: '商家已接单',
  5: '商家开始制作',
  2: '订单开始配送',
  6: '商品已备妥，等待自提',
  3: '订单已完成',
  4: '订单已取消或被拒绝',
})

export function orderStatusName(order) {
  if (!order) return null
  if (typeof order.statusName === 'string' && order.statusName.trim()) return order.statusName.trim()
  const label = orderStatuses[order.status]?.label
  return label || null
}

export function statusActionLabel(status) {
  return STATUS_ACTIONS[Number(status)] || null
}

// 一次状态变化对应一条提示；不产生客户端伪造的状态名称。
export function orderStatusNotice(order, previousStatus) {
  const status = Number(order?.status)
  const previous = Number(previousStatus)
  if (!Number.isInteger(status) || !Number.isInteger(previous) || status === previous) return null
  const name = orderStatusName(order)
  if (!name) return null
  const action = statusActionLabel(status)
  return `订单 ${order.orderNo} 状态更新为「${name}」${action ? `：${action}` : ''}`
}

// 每笔订单独立维护已知状态：首屏/首次成功读取只建立历史基线，不把已有订单误判为新变化；
// 同一笔订单的同一次状态变化只提醒一次；基线后新出现的订单静默登记，不算状态变化。
export function createOrderStatusObserver() {
  const known = new Map()
  const notified = new Set()
  let baseline = false

  function statusOf(order) {
    const status = Number(order?.status)
    return Number.isInteger(status) ? status : null
  }
  function idOf(order) {
    return order?.id === undefined || order?.id === null ? null : String(order.id)
  }

  return {
    get established() { return baseline },
    knownStatus(id) { return known.get(String(id)) ?? null },
    // 首次成功读取建立基线：已有订单全部静默登记。
    establish(orders = []) {
      for (const order of orders) {
        const id = idOf(order)
        const status = statusOf(order)
        if (id !== null && status !== null) known.set(id, status)
      }
      baseline = true
    },
    // 本端已知的读取（用户查询、展开详情、自己的支付/取消结果）静默同步，避免重复提醒。
    sync(orders = []) {
      for (const order of orders) {
        const id = idOf(order)
        const status = statusOf(order)
        if (id !== null && status !== null) known.set(id, status)
      }
      baseline = true
    },
    // 轮询观察：返回本次新产生的提醒（已按订单+变化去重）。
    observe(orders = []) {
      const notices = []
      for (const order of orders) {
        const id = idOf(order)
        const status = statusOf(order)
        if (id === null || status === null) continue
        if (!baseline) { known.set(id, status); continue }
        const previous = known.get(id)
        if (previous === undefined) { known.set(id, status); continue }
        if (previous === status) continue
        known.set(id, status)
        const key = `${id}:${previous}->${status}`
        if (notified.has(key)) continue
        notified.add(key)
        const message = orderStatusNotice(order, previous)
        if (message) {
          notices.push({
            id: key, orderId: id, orderNo: order.orderNo, from: previous, to: status,
            statusName: orderStatusName(order), message, at: new Date().toISOString(),
          })
        }
      }
      // 首次观察也建立基线，避免查询失败后的第一次成功轮询把已有订单误判为状态变化。
      baseline = true
      return notices
    },
  }
}

// 列表 Summary、当前打开的详情与本次提交结果可能在同一轮读到不同时间点的状态。
// 优先级固定为：详情 > 当前列表 > 本次提交独立结果；后者只用于补齐列表缺失的订单，
// 不能以首次读取时的旧状态覆盖列表/详情中的最新状态（否则本次提交订单会漏掉状态提醒）。
export function mergeOrderObservations(records = [], detail = null, createdOrder = null) {
  const merged = new Map()
  const put = (order) => {
    if (order?.id !== undefined && order?.id !== null) merged.set(String(order.id), order)
  }
  put(createdOrder)
  for (const order of records) put(order)
  put(detail)
  return [...merged.values()]
}
