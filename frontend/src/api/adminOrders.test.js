import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../stores/auth.js'
import http from './http.js'
import * as orders from './adminOrders.js'

const originalAdapter = http.defaults.adapter
const huge = '18446744073709551615'
let adapter, data
beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().saveLogin({ token: 'admin-orders-test', tokenType: 'Bearer', user: { id: '1', role: 'ADMIN', status: 1 } })
  data = { records: [{ id: huge, allowedActions: [] }], total: 1, page: 1, size: 10 }
  adapter = vi.fn(async config => ({ data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config }))
  http.defaults.adapter = adapter
})
afterEach(() => { http.defaults.adapter = originalAdapter })
const request = () => adapter.mock.calls.at(-1)[0]

describe('平台订单 API-42/43 只读契约', () => {
  it('仅导出两个GET入口，白名单保留所有AND筛选、0状态、大ID及原半开时间', async () => {
    expect(Object.keys(orders).sort()).toEqual(['getAdminOrder', 'listAdminOrders'])
    const params = { page: 2, size: 100, merchantId: huge, userId: '9007199254740993', orderNo: 'ORDER01', status: 0,
      orderType: 2, startTime: '2026-12-01T10:30:00.000+08:00', endTime: '2026-12-02T10:30:00.000+08:00' }
    await orders.listAdminOrders({ ...params, keyword: '不支持', phone: '13800138000', role: 'MERCHANT', allowedActions: ['cancel'], completeTime: 'fake' })
    expect(request()).toMatchObject({ method: 'get', url: '/admin/orders', baseURL: '/api', params })
    expect(request().headers.Authorization).toBe('Bearer admin-orders-test')
    expect(request().data).toBeUndefined()
  })

  it('空筛选不发送，读取支持取消信号', async () => {
    const controller = new AbortController()
    await orders.listAdminOrders({ merchantId: '', userId: null, orderNo: undefined, status: '' }, { signal: controller.signal })
    expect(request().params).toEqual({})
    expect(request().signal).toBe(controller.signal)
    data = { id: huge, allowedActions: [] }
    await orders.getAdminOrder(huge, { signal: controller.signal })
    expect(request()).toMatchObject({ url: `/admin/orders/${huge}`, method: 'get', signal: controller.signal })
    expect(request().data).toBeUndefined()
    expect(request().params).toBeUndefined()
  })

  it('详情路径编码且不丢大整数精度', async () => {
    data = { id: huge, userId: huge, merchantId: huge, totalAmount: '9007199254740993.19', allowedActions: [] }
    expect(await orders.getAdminOrder(huge)).toEqual(data)
    await orders.getAdminOrder('1/2')
    expect(request().url).toBe('/admin/orders/1%2F2')
  })

  it('恶意经营动作始终归为空数组，快照和金额原样保留', async () => {
    const snapshot = { id: huge, merchantName: '下单旧店名', allowedActions: ['pay', 'accept', 'cancel', 'complete'] }
    data.records = [snapshot]
    expect((await orders.listAdminOrders()).records).toEqual([{ ...snapshot, allowedActions: [] }])
    data = { ...snapshot, items: [{ productName: '历史商品', productSpec: '历史6寸', price: '98.01' }] }
    expect(await orders.getAdminOrder(huge)).toEqual({ ...data, allowedActions: [] })
    expect(adapter.mock.calls.every(([config]) => config.method === 'get')).toBe(true)
  })
})
