import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../stores/auth.js'
import http from './http.js'
import {
  acceptMerchantOrder, cancelMerchantOrder, getMerchantOrder, listMerchantOrders, updateMerchantOrderStatus,
} from './orders.js'

const originalAdapter = http.defaults.adapter
const id = '18446744073709551615'
let adapter

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().saveLogin({ token: 'merchant-test-token', tokenType: 'Bearer', user: { id: '2', role: 'MERCHANT', status: 1, merchantId: '5' } })
  adapter = vi.fn(async (config) => ({
    data: JSON.stringify({ code: 200, msg: 'success', data: { id, userId: '3', allowedActions: ['accept', 'cancel'] } }),
    status: 200, headers: {}, config,
  }))
  http.defaults.adapter = adapter
})
afterEach(() => { http.defaults.adapter = originalAdapter })
function config() { return adapter.mock.calls[0][0] }

describe('商家订单 API-07/27/41/28/08', () => {
  it('列表只发送QOrder与userId，忽略客户端店铺及自造顾客关键词', async () => {
    await listMerchantOrders({ page: 2, size: 20, orderNo: 'ORDER01', userId: id, status: 0, orderType: 1,
      startTime: '2026-12-01T00:00:00.000+08:00', endTime: '2026-12-02T00:00:00.000+08:00',
      merchantId: '99', phone: '13800138000', keyword: '顾客' })
    expect(config()).toMatchObject({ method: 'get', url: '/merchant/orders', baseURL: '/api' })
    expect(config().params).toEqual({ page: 2, size: 20, orderNo: 'ORDER01', userId: id, status: 0, orderType: 1,
      startTime: '2026-12-01T00:00:00.000+08:00', endTime: '2026-12-02T00:00:00.000+08:00' })
    expect(config().headers.Authorization).toBe('Bearer merchant-test-token')
  })

  it('空筛选值不进入请求', async () => {
    await listMerchantOrders({ status: '', userId: null, orderNo: undefined })
    expect(config().params).toEqual({})
  })

  it('轮询沿用请求实例且显式传递取消信号和静默选项，不改变业务参数', async () => {
    const controller = new AbortController()
    await listMerchantOrders({ page: 1, size: 100, status: 7, merchantId: '99' }, { signal: controller.signal, silentError: true })
    expect(config().signal).toBe(controller.signal)
    expect(config().silentError).toBe(true)
    expect(config().params).toEqual({ page: 1, size: 100, status: 7 })
    adapter.mockClear()
    await getMerchantOrder(id, { signal: controller.signal, silentError: true })
    expect(config()).toMatchObject({ signal: controller.signal, silentError: true, url: `/merchant/orders/${id}` })
  })

  it('详情保持完整大整数ID，编码路径且不发送请求体', async () => {
    const result = await getMerchantOrder(id)
    expect(config()).toMatchObject({ method: 'get', url: `/merchant/orders/${id}` })
    expect(config().data).toBeUndefined()
    expect(result).toMatchObject({ id, userId: '3', allowedActions: ['accept', 'cancel'] })
    adapter.mockClear()
    await getMerchantOrder('12/3')
    expect(config().url).toBe('/merchant/orders/12%2F3')
  })

  it('接单只发送expectedStatus，拒单取消只发送原因', async () => {
    await acceptMerchantOrder(id, 7)
    expect(config()).toMatchObject({ method: 'post', url: `/merchant/orders/${id}/accept` })
    expect(JSON.parse(config().data)).toEqual({ expectedStatus: 7 })
    adapter.mockClear()
    await cancelMerchantOrder(id, '今日无法制作')
    expect(config()).toMatchObject({ method: 'post', url: `/merchant/orders/${id}/cancel` })
    expect(JSON.parse(config().data)).toEqual({ reason: '今日无法制作' })
  })

  it('状态推进为PATCH且过滤非法附加字段', async () => {
    await updateMerchantOrderStatus(id, { expectedStatus: 1, status: 5, merchantId: '99', payTime: 'fake', phone: 'fake' })
    expect(config()).toMatchObject({ method: 'patch', url: `/merchant/orders/${id}/status` })
    expect(JSON.parse(config().data)).toEqual({ expectedStatus: 1, status: 5 })
  })
})
