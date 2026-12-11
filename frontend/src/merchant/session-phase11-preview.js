// DEV-only acceptance fixture. Every HTTP response below is simulated; no backend or DB.
import 'element-plus/dist/index.css'
import '../styles/base.css'
import '../styles/catalog.css'
import '../styles/login.css'
import { createMemoryHistory } from 'vue-router'
import { AxiosError, CanceledError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

if (!import.meta.env.DEV) throw new Error('Development acceptance fixture only')
const params = new URLSearchParams(location.search)
let scenario = params.get('scenario') || 'normal'
const seen = [], merchantId = '9007199254740993'
const runtime = { pendingPolls: 0, maxPendingPolls: 0, audioContexts: 0, soundPlays: 0, detailCalls: {} }
const NativeAudio = globalThis.AudioContext || globalThis.webkitAudioContext
if (NativeAudio) {
  globalThis.AudioContext = class extends NativeAudio {
    constructor(...args) { super(...args); runtime.audioContexts += 1 }
    createOscillator(...args) {
      const oscillator = super.createOscillator(...args), start = oscillator.start.bind(oscillator)
      oscillator.start = (...values) => { runtime.soundPlays += 1; return start(...values) }
      return oscillator
    }
  }
}
if (scenario === 'sound-denied') globalThis.AudioContext = class { async resume() { throw new Error('Simulated browser audio permission denial') } }
const user = { id: '2', username: '13800138001', nickname: '奶油星球店主', role: params.get('role') || 'MERCHANT', status: 1, merchantId }
const categories = [{ id: '7', merchantId, name: '经典奶油', sort: 1, status: 1 }, { id: '8', merchantId, name: '节日限定', sort: 2, status: 0 }]
const products = [
  { id: '21', merchantId, merchantName: '奶油星球 · 当前商家名称', categoryId: '7', categoryName: '经典奶油', name: '新鲜草莓奶油生日蛋糕 · 长名称与独立规格展示', spec: '6寸 · 草莓奶油', price: '128.00', stock: 12, image: '/images/cake-01.png', description: '当日现做，规格分别维护库存。', status: 1 },
  { id: '22', merchantId, merchantName: '奶油星球 · 当前商家名称', categoryId: '7', categoryName: '经典奶油', name: '巧克力切块', spec: '标准份', price: '28.00', stock: 0, image: '/images/cake-02.png', description: '', status: 0 },
]
const when = '2026-12-10T09:00:00.000+08:00'
const base = { merchantId, merchantName: '历史店名 · 奶油星球', userId: '3', receiver: '顾客小林', phone: '13800138002', address: '校园生活区十二号', remark: '少糖制作', totalAmount: '256.00', createTime: when, expireTime: '2026-12-10T09:30:00.000+08:00', payTime: when, acceptTime: null, startTime: null, deliveryTime: null, readyTime: null, completeTime: null, cancelTime: null, cancelReason: null, updateTime: when, items: [{ id: '1', productId: '21', productName: '历史快照 · 草莓奶油蛋糕', productSpec: '6寸 · 历史规格', price: '128.00', quantity: 2, subtotal: '256.00' }] }
const orders = [
  { ...base, id: '77', orderNo: 'MOCK202612100077', orderType: 1, status: 7, statusName: '待接单', allowedActions: ['accept', 'cancel'] },
  { ...base, id: '78', orderNo: 'MOCK202612100078', orderType: 2, address: null, status: 6, statusName: '待自提', acceptTime: when, startTime: when, readyTime: when, allowedActions: ['complete'] },
]
if (scenario === 'queue-many') for (let id = 1000; id < 1102; id += 1) orders.push({ ...structuredClone(base), id: String(id), orderNo: `MOCKHISTORY${id}`, orderType: 1, status: 7, statusName: '待接单', allowedActions: ['accept', 'cancel'] })
function fail(config, code, status, msg, data = null) {
  throw new AxiosError('mock transport', 'ERR_BAD_RESPONSE', config, null, { config, status, headers: {}, data: { code, msg, data } })
}
function page(config, records) {
  const page = Number(config.params?.page || 1), size = Number(config.params?.size || 10)
  return { records: records.slice((page - 1) * size, page * size), total: records.length, page, size }
}
function advance(order, status) {
  Object.assign(order, { status, statusName: { 1: '待制作', 5: '制作中', 2: '配送中', 6: '待自提', 3: '已完成', 4: '已取消' }[status], updateTime: when })
  order.allowedActions = { 1: ['start', 'cancel'], 5: [order.orderType === 2 ? 'ready' : 'dispatch'], 2: ['complete'], 6: ['complete'] }[status] || []
  order[{ 1: 'acceptTime', 5: 'startTime', 2: 'deliveryTime', 6: 'readyTime', 3: 'completeTime', 4: 'cancelTime' }[status]] = when
}
http.defaults.adapter = async (config) => {
  const body = config.data ? JSON.parse(config.data) : null, query = config.params || {}
  const poll = config.url === '/merchant/orders' && Number(query.status) === 7 && Number(query.size) === 100
  seen.push({ method: config.method, url: config.url, params: query, body, at: performance.now() })
  if (poll) { runtime.pendingPolls += 1; runtime.maxPendingPolls = Math.max(runtime.maxPendingPolls, runtime.pendingPolls) }
  try {
  if (/^\/merchant\/orders\/\d+$/.test(config.url)) runtime.detailCalls[config.url] = (runtime.detailCalls[config.url] || 0) + 1
  const delay = scenario === 'loading' ? 1200 : scenario === 'slow-poll' && poll ? 4500
    : scenario === 'slow-summary' && config.url === '/merchant/orders/8100' && runtime.detailCalls[config.url] === 2 ? 5000 : 30
  await new Promise((resolve, reject) => {
    const finish = () => { config.signal?.removeEventListener('abort', abort); resolve() }
    const timer = setTimeout(finish, delay)
    const abort = () => { clearTimeout(timer); config.signal?.removeEventListener('abort', abort); reject(new CanceledError('mock request canceled', config)) }
    if (config.signal?.aborted) abort()
    else config.signal?.addEventListener('abort', abort, { once: true })
  })
  if (scenario === 'network-error' && config.url === '/merchant/orders') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
  let data = null, status = 200
  if (config.url === '/users/me') {
    if (scenario === 'unauthorized') return fail(config, 40102, 401, '登录已失效，请重新登录')
    data = user
  } else if (config.url === '/auth/logout') data = null
  else {
    if (user.role !== 'MERCHANT' || scenario === 'forbidden') return fail(config, 40302, 403, '无权执行此操作')
    if (scenario === 'disabled') return fail(config, 40301, 403, '账号已被禁用')
    if ('merchantId' in query || body && 'merchantId' in body) return fail(config, 40302, 403, '无权指定商家归属')
    if (scenario === 'server-error') return fail(config, 50001, 500, 'private SQL mock stack')
    if (config.url === '/merchant/categories' && config.method === 'get') data = scenario === 'empty' ? [] : categories.filter(x => query.status === undefined || x.status === Number(query.status))
    else if (config.url === '/merchant/categories' && config.method === 'post') {
      if (categories.some(x => x.name === body.name)) return fail(config, 40901, 409, '分类名称已存在')
      data = { id: '9', merchantId, status: 1, ...body }; categories.push(data); status = 201
    } else if (/^\/merchant\/categories\/\d+(?:\/status)?$/.test(config.url)) {
      const record = categories.find(x => x.id === config.url.split('/')[3])
      if (!record) return fail(config, 40403, 404, '分类不存在或无权访问')
      if (config.method === 'delete' || config.url.endsWith('/status') && body.status === 0) return fail(config, 40909, 409, '分类仍有商品，请先处理所属商品')
      Object.assign(record, body); data = record
    } else if (config.url === '/merchant/products' && config.method === 'get') data = page(config, scenario === 'empty' ? [] : products.filter(x => x.name.includes(query.keyword || '') && (!query.categoryId || x.categoryId === query.categoryId) && (query.status === undefined || x.status === Number(query.status))))
    else if (config.url === '/merchant/products' && config.method === 'post') { data = { id: '23', merchantId, status: 0, ...body }; products.push(data); status = 201 }
    else if (/^\/merchant\/products\/\d+(?:\/(?:stock|status))?$/.test(config.url)) {
      const record = products.find(x => x.id === config.url.split('/')[3])
      if (!record || scenario === 'not-found') return fail(config, 40401, 404, '商品不存在或无权访问')
      if (config.url.endsWith('/stock')) {
        if (scenario === 'stock-conflict' || body.expectedStock !== record.stock) { scenario = 'normal'; record.stock = 9; return fail(config, 40911, 409, '库存已变化，请刷新后重试') }
        record.stock += body.delta
      } else if (config.method === 'delete') return fail(config, 40910, 409, '商品已有历史订单，请使用下架')
      else if (body) Object.assign(record, body)
      data = { ...record }
    } else if (config.url === '/merchant/orders') data = page(config, scenario === 'empty' ? [] : orders.filter(x =>
      (query.status === undefined || x.status === Number(query.status)) && (!query.orderNo || x.orderNo === query.orderNo)
      && (!query.orderType || x.orderType === Number(query.orderType)) && (!query.userId || x.userId === query.userId)
      && (!query.startTime || x.createTime >= query.startTime) && (!query.endTime || x.createTime < query.endTime))
      .sort((a, b) => b.createTime.localeCompare(a.createTime) || (BigInt(a.id) > BigInt(b.id) ? -1 : 1)))
    else if (/^\/merchant\/orders\/\d+(?:\/(?:accept|cancel|status))?$/.test(config.url)) {
      const record = orders.find(x => x.id === config.url.split('/')[3])
      if (!record || scenario === 'not-found') return fail(config, 40402, 404, '订单不存在或无权访问')
      if (config.url.endsWith('/accept')) advance(record, 1)
      else if (config.url.endsWith('/status')) advance(record, body.status)
      else if (config.url.endsWith('/cancel')) {
        if (scenario === 'restore-error') return fail(config, 50001, 500, '库存回补超出系统允许范围，本次取消未执行，订单及库存均未发生变化，请核实实际库存后重新尝试。', { requestId: 'mock-request-no-secret' })
        advance(record, 4); record.cancelReason = body.reason
      }
      data = { ...record }
    } else if (config.url === '/merchant/stats/sales') {
      const series = [], date = new Date(`${query.startDate}T00:00:00Z`)
      while (date < new Date(`${query.endDate}T00:00:00Z`)) {
        const period = date.toISOString().slice(0, 10)
        series.push({ period: query.granularity === 'month' ? period.slice(0, 7) : period, salesAmount: series.length === 0 && scenario !== 'empty' ? '256.00' : '0.00', orderCount: series.length === 0 && scenario !== 'empty' ? 1 : 0 })
        if (query.granularity === 'month') date.setUTCMonth(date.getUTCMonth() + 1)
        else date.setUTCDate(date.getUTCDate() + 1)
      }
      data = { merchantId, ...query, totals: { salesAmount: scenario === 'empty' ? '0.00' : '256.00', orderCount: scenario === 'empty' ? 0 : 1 }, series }
    } else if (config.url === '/merchant/stats/hot-products') data = { merchantId, ...query, items: scenario === 'empty' ? [] : [{ rank: 1, merchantId, merchantName: '奶油星球 · 当前商家名称', productId: '21', productName: '历史快照 · 草莓奶油蛋糕', productSpec: '6寸 · 历史规格', quantity: 2, salesAmount: '256.00' }] }
    else return fail(config, 40401, 404, '未配置的模拟接口')
  }
  return { config, data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {} }
  } finally { if (poll) runtime.pendingPolls -= 1 }
}
const application = createApplication({ history: createMemoryHistory() })
const auth = useAuthStore(application.pinia)
if (params.get('anonymous') !== '1') auth.saveLogin({ token: 'mock-only-phase11-session', tokenType: 'Bearer', user })
await application.router.isReady()
await application.router.push(params.get('path') || '/merchant/dashboard')
application.app.mount('#app')
window.phase11Preview = {
  apiMode: 'MOCK; no backend/database', application, auth, seen, products, orders, categories, runtime,
  setScenario: value => { scenario = value },
  addOrder(id, status = 7, fields = {}) {
    const order = { ...structuredClone(base), id: String(id), orderNo: `MOCK20261211${id}`, orderType: 1,
      status, statusName: status === 7 ? '待接单' : '待付款', payTime: status === 7 ? when : null,
      allowedActions: status === 7 ? ['accept', 'cancel'] : ['cancel'], ...fields }
    orders.push(order)
    return order
  },
  payOrder(id) {
    const order = orders.find(item => item.id === String(id))
    Object.assign(order, { status: 7, statusName: '待接单', payTime: when, allowedActions: ['accept', 'cancel'] })
  },
}
