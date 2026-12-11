// Development acceptance fixture: all API responses are in memory; no backend or database.
import 'element-plus/dist/index.css'
import '../styles/base.css'
import '../styles/catalog.css'
import '../styles/login.css'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

if (!import.meta.env.DEV) throw new Error('Development acceptance fixture only')
const params = new URLSearchParams(location.search)
let scenario = params.get('scenario') || 'normal'
const seen = [], when = '2026-12-11T09:00:00.000+08:00'
const user = { id: '1', username: '13800138000', nickname: '平台管理员', phone: '13800138000', role: params.get('role') || 'ADMIN', status: 1 }
const merchants = Array.from({ length: 23 }, (_, i) => ({ id: String(9007199254740993n + BigInt(i)), userId: String(8000000000000000n + BigInt(i)), username: `13900000${String(i).padStart(3, '0')}`, name: i ? `商家${i + 1} · 多店经营` : '当前商家名称 · 草莓奶油星球与长店铺名称', phone: '13800138002', address: '校园生活区十二号商业街 · 长地址保护与换行验证', description: '每日现做，独立规格。', status: i === 1 ? 0 : 1, createTime: when, updateTime: when }))
const customers = Array.from({ length: 21 }, (_, i) => ({ id: String(7000000000000000n + BigInt(i)), username: `13700000${String(i).padStart(3, '0')}`, phone: `13700000${String(i).padStart(3, '0')}`, nickname: `顾客${i + 1}`, role: 'CUSTOMER', status: i ? 0 : 1, createTime: when, passwordHash: 'PRIVATE_PASSWORD_HASH', tokenVersion: 'PRIVATE_TOKEN_VERSION', loginFailCount: 'PRIVATE_FAIL_COUNT', lockUntil: 'PRIVATE_LOCK_CONTROL' }))
const base = { merchantId: merchants[0].id, merchantName: '下单历史店名 · 未被当前资料覆盖', userId: customers[0].id, receiver: '历史订单联系人', phone: '13600000001', address: '校园生活区二号', remark: '少糖', totalAmount: '256.00', createTime: when, expireTime: '2026-12-11T09:30:00.000+08:00', payTime: when, acceptTime: when, startTime: when, deliveryTime: when, readyTime: null, completeTime: when, cancelTime: null, cancelReason: null, updateTime: when, items: [{ id: '1', productId: '21', productName: '商品历史快照 · 草莓蛋糕', productSpec: '6寸 · 历史规格', price: '128.00', quantity: 2, subtotal: '256.00' }], allowedActions: [] }
const orders = Array.from({ length: 25 }, (_, i) => ({ ...base, id: String(5000000000000000n + BigInt(i)), orderNo: `MOCK20261211${String(i).padStart(4, '0')}`, merchantId: merchants[i % 2].id, orderType: i % 2 ? 2 : 1, status: i === 2 ? 4 : 3, cancelTime: i === 2 ? when : null, cancelReason: i === 2 ? '订单取消历史原因' : null, completeTime: i === 2 ? null : when }))
function fail(config, code, status, msg, data = null) { throw new AxiosError('mock transport', 'ERR_BAD_RESPONSE', config, null, { config, status, headers: {}, data: { code, msg, data } }) }
function page(query, records) { const page = Number(query.page || 1), size = Number(query.size || 10); return { records: records.slice((page - 1) * size, page * size), total: records.length, page, size } }
http.defaults.adapter = async config => {
  const body = config.data ? JSON.parse(config.data) : null, query = config.params || {}
  seen.push({ method: config.method, url: config.url, params: query, body: body ? { ...body, ...(body.password ? { password: '[mock only]' } : {}) } : null })
  await new Promise(resolve => setTimeout(resolve, scenario === 'loading' ? 1100 : 25))
  if (config.signal?.aborted) { const error = new Error('canceled'); error.code = 'ERR_CANCELED'; throw error }
  let data = null, status = 200
  if (config.url === '/users/me') {
    if (scenario === 'unauthorized') return fail(config, 40102, 401, '登录已失效，请重新登录')
    data = user
  } else if (config.url === '/auth/logout') data = null
  else {
    if (user.role !== 'ADMIN' || scenario === 'forbidden') return fail(config, 40302, 403, '无权执行此操作')
    if (scenario === 'network-error') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    if (scenario === 'server-error') return fail(config, 50001, 500, 'PRIVATE_SQL_STACK')
    if (config.url === '/admin/merchants' && config.method === 'get') data = page(query, scenario === 'empty' ? [] : merchants.filter(row => row.name.includes(query.keyword || '') && (query.status === undefined || row.status === Number(query.status))))
    else if (config.url === '/admin/merchants' && config.method === 'post') {
      if (scenario === 'duplicate') return fail(config, 40901, 409, '手机号已注册', { fieldErrors: { accountPhone: ['手机号已注册'] } })
      data = { id: '999', userId: '998', username: body.accountPhone, ...body, status: 1, createTime: when, updateTime: when }; delete data.password; delete data.accountPhone; merchants.unshift(data); status = 201
    } else if (/^\/admin\/merchants\/\d+(?:\/status)?$/.test(config.url)) {
      const row = merchants.find(row => row.id === config.url.split('/')[3]); if (!row) return fail(config, 40404, 404, '商家不存在')
      Object.assign(row, body); data = row
    } else if (config.url === '/admin/users' && config.method === 'get') data = page(query, scenario === 'empty' ? [] : customers.filter(row => (row.nickname.includes(query.keyword || '') || row.phone.includes(query.keyword || '')) && (query.status === undefined || row.status === Number(query.status))))
    else if (/^\/admin\/users\/\d+\/status$/.test(config.url) && config.method === 'patch') {
      const row = customers.find(row => row.id === config.url.split('/')[3]); if (!row) return fail(config, 40405, 404, '用户不存在'); Object.assign(row, body); data = row
    } else if (config.url === '/admin/orders' && config.method === 'get') data = page(query, scenario === 'empty' ? [] : orders.filter(row => (!query.merchantId || row.merchantId === query.merchantId) && (!query.userId || row.userId === query.userId) && (!query.orderNo || row.orderNo === query.orderNo) && (query.status === '' || query.status === undefined || row.status === Number(query.status)) && (!query.orderType || row.orderType === Number(query.orderType))))
    else if (/^\/admin\/orders\/\d+$/.test(config.url) && config.method === 'get') {
      if (scenario === 'not-found') return fail(config, 40402, 404, '订单不存在或无权访问')
      data = orders.find(row => row.id === config.url.split('/')[3]); if (!data) return fail(config, 40402, 404, '订单不存在或无权访问')
      if (scenario === 'rogue-actions') data = { ...data, allowedActions: ['accept', 'cancel', 'pay', 'complete', 'dispatch'] }
    } else if (config.url === '/admin/stats/sales' && config.method === 'get') {
      const empty = scenario === 'empty', monthly = query.granularity === 'month'
      data = { ...query, merchantId: query.merchantId || null, totals: { salesAmount: empty ? '0.00' : '123456789012345.67', orderCount: empty ? 0 : 3 }, series: [ { period: monthly ? query.startDate.slice(0, 7) : query.startDate, salesAmount: empty ? '0.00' : '123456789012345.67', orderCount: empty ? 0 : 3 }, { period: monthly ? '2026-12' : '2026-12-02', salesAmount: '0.00', orderCount: 0 } ] }
    } else if (config.url === '/admin/stats/hot-products' && config.method === 'get') data = { ...query, merchantId: query.merchantId || null, items: scenario === 'empty' ? [] : [{ rank: 1, merchantId: merchants[0].id, merchantName: merchants[0].name, productId: '21', productName: '排行商品历史快照', productSpec: '6寸 · 成交历史规格', quantity: 6, salesAmount: '768.00' }] }
    else throw new Error(`Unmocked request: ${config.method} ${config.url}`)
  }
  return { status, headers: {}, config, data: JSON.stringify({ code: 200, msg: 'success', data }) }
}
const application = createApplication({ history: createMemoryHistory() })
const store = useAuthStore(application.pinia)
if (params.get('role') !== 'anonymous') store.saveLogin({ token: 'phase12-mock-session', tokenType: 'Bearer', user })
await application.router.isReady()
await application.router.push(params.get('path') || '/admin/merchants')
application.app.mount('#app')
window.phase12Preview = { seen, store, router: application.router, setScenario(value) { scenario = value } }
