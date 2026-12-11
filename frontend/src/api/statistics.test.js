import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { useAuthStore } from '../stores/auth.js'
import http from './http.js'
import { getAdminHotProducts, getAdminSales, getMerchantHotProducts, getMerchantSales } from './statistics.js'

const originalAdapter = http.defaults.adapter
let adapter
beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().saveLogin({ token: 'merchant-statistics-test', tokenType: 'Bearer', user: { id: '2', role: 'MERCHANT', status: 1, merchantId: '5' } })
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  adapter = vi.fn(async (config) => ({ data: JSON.stringify({ code: 200, msg: 'success', data: { merchantId: '5' } }), status: 200, headers: {}, config }))
  http.defaults.adapter = adapter
})

describe('API-44/45 平台统计请求契约', () => {
  beforeEach(() => {
    useAuthStore().saveLogin({ token: 'admin-statistics-test', tokenType: 'Bearer', user: { id: '1', role: 'ADMIN', status: 1 } })
  })
  it.each([undefined, null, ''])('全平台 merchantId=%s 时省略商家参数，销售仅带粒度和半开日期', async (merchantId) => {
    await getAdminSales({ granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-11', merchantId, userId: '88', status: 3, total: 99 })
    expect(adapter.mock.calls[0][0]).toMatchObject({ method: 'get', url: '/admin/stats/sales', baseURL: '/api' })
    expect(adapter.mock.calls[0][0].params).toEqual({ granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-11' })
    expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer admin-statistics-test')
    expect(adapter.mock.calls[0][0].data).toBeUndefined()
  })
  it('指定商家保留完整字符串ID，排行不发送粒度、limit或订单字段', async () => {
    await getAdminHotProducts({ granularity: 'month', startDate: '2026-11-01', endDate: '2026-12-01', merchantId: '18446744073709551615', limit: 100, orderNo: 'ignored' })
    expect(adapter.mock.calls[0][0]).toMatchObject({ method: 'get', url: '/admin/stats/hot-products', params: { startDate: '2026-11-01', endDate: '2026-12-01', merchantId: '18446744073709551615' } })
    expect(Object.keys(adapter.mock.calls[0][0].params)).toEqual(['startDate', 'endDate', 'merchantId'])
  })
  it('平台响应原样保留金额、当前店名及商品历史快照，不自行增加指标', async () => {
    const data = { merchantId: null, totals: { salesAmount: '9007199254740993.19', orderCount: 4 }, series: [] }
    adapter.mockImplementation(async (config) => ({ data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config }))
    expect(await getAdminSales({ granularity: 'day', startDate: '2026-11-01', endDate: '2026-12-01' })).toEqual(data)
  })
  it('指定商家不存在保留40404错误，不降级为全平台查询', async () => {
    adapter.mockImplementation(async (config) => { throw new AxiosError('internal', 'ERR_BAD_RESPONSE', config, null, { data: { code: 40404, msg: '商家不存在', data: null }, status: 404, headers: {}, config }) })
    await expect(getAdminSales({ granularity: 'day', startDate: '2026-11-01', endDate: '2026-12-01', merchantId: '99' })).rejects.toMatchObject({ code: 40404, status: 404 })
    expect(adapter).toHaveBeenCalledTimes(1)
  })
})
afterEach(() => { http.defaults.adapter = originalAdapter })

describe('API-09/32 本店统计请求契约', () => {
  it('销售额接口仅发送粒度和半开日期，不允许客户端 merchantId/账号覆盖', async () => {
    await getMerchantSales({ granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-11', merchantId: '99', userId: '88', status: 4 })
    const config = adapter.mock.calls[0][0]
    expect(config).toMatchObject({ method: 'get', url: '/merchant/stats/sales', baseURL: '/api' })
    expect(config.params).toEqual({ granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-11' })
    expect(config.headers.Authorization).toBe('Bearer merchant-statistics-test')
    expect(config.data).toBeUndefined()
  })
  it('热销接口固定前十，只发送同一日期范围', async () => {
    await getMerchantHotProducts({ granularity: 'month', startDate: '2026-11-01', endDate: '2026-12-01', merchantId: '99', limit: 100 })
    expect(adapter.mock.calls[0][0]).toMatchObject({ method: 'get', url: '/merchant/stats/hot-products', params: { startDate: '2026-11-01', endDate: '2026-12-01' } })
    expect(Object.keys(adapter.mock.calls[0][0].params)).toEqual(['startDate', 'endDate'])
  })
  it('响应保留金额字符串、大整数ID、当前店名和产品历史快照', async () => {
    const data = { merchantId: '18446744073709551615', items: [{ productId: '18446744073709551614', merchantName: '当前店名', productName: '历史商品名', productSpec: '历史6寸', salesAmount: '9007199254740993.19' }] }
    adapter.mockImplementation(async (config) => ({ data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config }))
    expect(await getMerchantHotProducts({ startDate: '2026-11-01', endDate: '2026-12-01' })).toEqual(data)
  })
  it('403 保留错误码供权限反馈，不伪造空统计', async () => {
    adapter.mockImplementation(async (config) => { throw new AxiosError('internal', 'ERR_BAD_RESPONSE', config, null, { data: { code: 40302, msg: '无权限', data: null }, status: 403, headers: {}, config }) })
    await expect(getMerchantSales({ granularity: 'day', startDate: '2026-11-01', endDate: '2026-12-01' })).rejects.toMatchObject({ code: 40302, status: 403 })
  })
})
