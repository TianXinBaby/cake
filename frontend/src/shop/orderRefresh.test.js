import { describe, expect, it } from 'vitest'
import {
  createOrderStatusObserver, mergeOrderObservations, orderStatusName, orderStatusNotice, statusActionLabel,
} from './orderRefresh.js'

function order(overrides = {}) {
  return { id: '77', orderNo: 'ORDER77', status: 7, statusName: '待接单', ...overrides }
}

describe('顾客订单状态名称与提示文案', () => {
  it('状态名称优先使用后端 statusName（真实枚举），缺失时才用本地展示兜底', () => {
    expect(orderStatusName(order())).toBe('待接单')
    expect(orderStatusName(order({ statusName: '商家自定义状态' }))).toBe('商家自定义状态')
    expect(orderStatusName(order({ status: 1, statusName: null }))).toBe('待制作')
    expect(orderStatusName(null)).toBeNull()
  })

  it.each([
    [7, '待接单', '支付成功，等待商家接单'],
    [1, '待制作', '商家已接单'],
    [5, '制作中', '商家开始制作'],
    [2, '配送中', '订单开始配送'],
    [6, '待自提', '商品已备妥，等待自提'],
    [3, '已完成', '订单已完成'],
    [4, '已取消', '订单已取消或被拒绝'],
  ])('状态 %s 的提示包含后端状态名称 %s 与语义 %s', (status, statusName, action) => {
    const notice = orderStatusNotice(order({ status, statusName }), 0)
    expect(notice).toContain(`「${statusName}」`)
    expect(notice).toContain(action)
    expect(statusActionLabel(status)).toBe(action)
  })

  it('相同状态或缺失信息不产生提示', () => {
    expect(orderStatusNotice(order(), 7)).toBeNull()
    expect(orderStatusNotice(order({ status: 99, statusName: '未知状态' }), 0)).toContain('未知状态')
    expect(orderStatusNotice({ id: '1', orderNo: 'X', status: 'bad', statusName: '坏状态' }, 0)).toBeNull()
  })
})

describe('顾客订单状态变化历史基线与去重', () => {
  it('首次建立基线不提醒已有订单', () => {
    const observer = createOrderStatusObserver()
    const notices = observer.observe([order({ status: 7 })])
    expect(notices).toEqual([])
    expect(observer.established).toBe(true)
    expect(observer.knownStatus('77')).toBe(7)
  })

  it('状态变化只提醒一次，重复轮询同状态不再提醒', () => {
    const observer = createOrderStatusObserver()
    observer.establish([order({ status: 7 })])
    const first = observer.observe([order({ status: 1, statusName: '待制作' })])
    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({ orderId: '77', from: 7, to: 1, statusName: '待制作' })
    expect(first[0].message).toContain('商家已接单')
    expect(observer.observe([order({ status: 1, statusName: '待制作' })])).toEqual([])
    expect(observer.observe([order({ status: 1, statusName: '待制作' })])).toEqual([])
  })

  it('同一订单不同状态变化分别提醒，历史基线后新订单静默登记', () => {
    const observer = createOrderStatusObserver()
    observer.establish([order({ status: 7 })])
    expect(observer.observe([order({ status: 1, statusName: '待制作' }), order({ id: '88', status: 7 })])).toHaveLength(1)
    expect(observer.observe([order({ status: 5, statusName: '制作中' }), order({ id: '88', status: 7 })])).toHaveLength(1)
    expect(observer.knownStatus('88')).toBe(7)
  })

  it('sync 静默更新本人动作的结果，避免重复提醒自己的支付/取消', () => {
    const observer = createOrderStatusObserver()
    observer.establish([order({ status: 0, statusName: '待付款' })])
    expect(observer.observe([order({ status: 7, statusName: '待接单' })])).toHaveLength(1)
    // 模拟刷新前的静默同步：再来一次 observe 不应重复
    observer.sync([order({ status: 7, statusName: '待接单' })])
    expect(observer.observe([order({ status: 7, statusName: '待接单' })])).toEqual([])
    expect(observer.observe([order({ status: 1, statusName: '待制作' })])).toHaveLength(1)
  })

  it('非法状态或缺失 ID 不污染基线', () => {
    const observer = createOrderStatusObserver()
    observer.establish([{ id: null, status: 7 }, order({ status: 'bad' })])
    expect(observer.knownStatus('77')).toBeNull()
    expect(observer.observe([])).toEqual([])
  })
})

describe('列表与详情观察合并', () => {
  it('详情覆盖列表同订单的较旧状态，其他列表订单保留，重复 ID 去重', () => {
    const merged = mergeOrderObservations(
      [order({ status: 7 }), order({ id: '88', status: 0 })],
      order({ status: 1, statusName: '待制作' }),
      order({ id: '88', status: 0 }),
    )
    expect(merged).toHaveLength(2)
    expect(merged.find((item) => item.id === '77').status).toBe(1)
    expect(merged.find((item) => item.id === '88').status).toBe(0)
  })

  it('列表与详情的新状态优先于本次提交的首次读取结果，避免旧快照覆盖新状态', () => {
    const merged = mergeOrderObservations(
      [order({ status: 5, statusName: '制作中' })],
      null,
      order({ status: 7, statusName: '待接单' }),
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].status).toBe(5)
    expect(merged[0].statusName).toBe('制作中')
    // 本次提交订单不在当前列表/详情中时仍作为独立观察来源保留。
    const fallback = mergeOrderObservations([], null, order({ id: '99', status: 7 }))
    expect(fallback.map((item) => String(item.id))).toEqual(['99'])
  })

  it('空输入返回空数组', () => {
    expect(mergeOrderObservations()).toEqual([])
    expect(mergeOrderObservations([], null, null)).toEqual([])
  })
})
