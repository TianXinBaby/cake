// DEV-only browser acceptance fixture. No backend or database request is made.
import 'element-plus/dist/index.css'
import '../styles/base.css'
import '../styles/catalog.css'
import '../styles/login.css'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import { useCartStore } from '../stores/cart.js'
import http from '../api/http.js'

if (!import.meta.env.DEV) throw new Error('Development acceptance fixture only')
const params = new URLSearchParams(location.search)
const role = params.get('role') || 'CUSTOMER'
let scenario = params.get('scenario') || 'normal'
const route = params.get('path') || '/merchants'
const seen = []
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const merchants = [
  { id: '9007199254740993', name: '奶油星球 · 每日现做的手作蛋糕工坊', phone: '13800138001', address: '校园生活区十二号 · 手作甜品街东侧', description: '每天现做，精选当季草莓与柔软奶油，让生日与平常的一天都多一点甜。', status: 1 },
  { id: '9007199254740994', name: '莓好时光 · 第二家独立店铺', phone: '13800138003', address: '校园北门二十六号', description: '独立店铺、独立商品与库存。', status: 1 },
]
const categories = merchants.map((merchant, index) => ({ id: String(index + 7), merchantId: merchant.id, name: index ? '手作慕斯' : '经典奶油', status: 1, sort: 1 }))
const longName = '草莓奶油生日蛋糕与新鲜水果手作甜蜜祝福'.repeat(3)
const products = [
  { id: '18446744073709551611', merchantId: merchants[0].id, merchantName: merchants[0].name, categoryId: '7', categoryName: '经典奶油', name: longName, spec: '6寸 · 草莓奶油', price: '128.00', stock: 12, image: '/images/cake-01.png', description: '柔软蛋糕搭配新鲜草莓。规格、库存和价格均以服务器下单结果为准。', status: 1 },
  { id: '18446744073709551612', merchantId: merchants[0].id, merchantName: merchants[0].name, categoryId: '7', categoryName: '经典奶油', name: '今日售罄 · 蓝莓奶油蛋糕', spec: '8寸', price: '188.00', stock: 0, image: '/images/cake-02.png', description: '售罄仍可查看，不可下单。', status: 1 },
  { id: '18446744073709551613', merchantId: merchants[1].id, merchantName: merchants[1].name, categoryId: '8', categoryName: '手作慕斯', name: '第二店 · 芒果慕斯蛋糕', spec: '6寸', price: '138.00', stock: 8, image: '/images/cake-03.png', description: '第二店商品。', status: 1 },
]
let user = { id: '9007199254740900', username: '13800138002', phone: '13800138002', nickname: '浏览器模拟顾客', role, status: 1, ...(role === 'MERCHANT' ? { merchantId: merchants[0].id } : {}) }
const date = (offset) => new Date(Date.now() + offset).toISOString()
const orderBase = { merchantId: merchants[0].id, merchantName: '历史店名 · 奶油星球', userId: user.id, orderType: 1, totalAmount: '128.00', receiver: '模拟顾客', phone: user.phone, address: '校园生活区12号', remark: '少糖，请保持蛋糕完整。', createTime: date(-300000), expireTime: date(1800000), allowedActions: ['pay', 'cancel'], status: 0, items: [{ id: '8', productId: products[0].id, productName: '历史商品快照 · 草莓奶油蛋糕', productSpec: '6寸 · 原始规格', quantity: 1, price: '128.00', subtotal: '128.00' }] }
const orders = [
  { ...orderBase, id: '77', orderNo: 'MOCK202612100077', ...(scenario === 'expired' ? { expireTime: date(-1000) } : scenario === 'countdown' ? { expireTime: date(2500) } : {}) },
  { ...orderBase, id: '78', orderNo: 'MOCK202612100078', status: 7, payTime: date(-240000), allowedActions: [] },
  { ...orderBase, id: '79', orderNo: 'MOCK202612100079', status: 3, orderType: 2, address: null, payTime: date(-240000), acceptTime: date(-200000), productionTime: date(-160000), readyTime: date(-120000), completeTime: date(-60000), allowedActions: [] },
]
const requestOrders = new Map()
function fail(config, code, status, msg, data = null) {
  throw new AxiosError('mock transport detail', 'ERR_BAD_RESPONSE', config, null, { config, data: { code, msg, data }, status, headers: {} })
}
const page = (config, records, total = records.length) => ({ records, page: Number(config.params?.page || 1), size: Number(config.params?.size || 10), total })
http.defaults.adapter = async (config) => {
  const body = config.data ? JSON.parse(config.data) : null
  seen.push({ method: config.method, url: config.url, params: config.params, body, at: Date.now() })
  await wait(scenario === 'loading' ? 1100 : 35)
  if (scenario === 'server-error') return fail(config, 50001, 500, 'private SQL mock stack')
  if (scenario === 'unauthorized' && config.url === '/users/me') return fail(config, 40102, 401, '登录已失效，请重新登录')
  let data = null, status = 200
  if (config.url === '/auth/login') data = { token: 'mock-only-session', tokenType: 'Bearer', expiresAt: date(7200000), user }
  else if (config.url === '/auth/register') {
    if (body.phone === '13800138002') return fail(config, 40901, 409, '手机号已注册', { fieldErrors: { phone: ['手机号已注册'] } })
    data = { ...user, phone: body.phone, username: body.phone, nickname: body.nickname, role: 'CUSTOMER' }; status = 201
  } else if (config.url === '/auth/logout') data = null
  else if (config.url === '/users/me/password') {
    if (body.oldPassword === 'wrong-pass') return fail(config, 40101, 401, '原密码错误', { fieldErrors: { oldPassword: ['原密码错误'] } })
  } else if (config.url === '/users/me') {
    if (config.method === 'patch') {
      if (body.nickname === '字段错误') return fail(config, 40001, 400, '参数错误', { fieldErrors: { nickname: ['该昵称格式不正确', '请重新输入昵称'] } })
      user = { ...user, nickname: body.nickname }
    }
    data = user
  } else if (config.url === '/merchants') {
    const matches = scenario === 'empty' ? [] : merchants.filter((merchant) => merchant.name.includes(config.params?.keyword || ''))
    data = page(config, Number(config.params?.page || 1) === 1 ? matches : [merchants[1]], matches.length ? 22 : 0)
  } else if (config.url.startsWith('/merchants/')) {
    data = merchants.find((merchant) => merchant.id === config.url.split('/').at(-1))
    if (!data) return fail(config, 40404, 404, '店铺不存在或已停用')
  } else if (config.url === '/categories') data = categories.filter((category) => category.merchantId === config.params.merchantId)
  else if (config.url === '/products') data = page(config, scenario === 'empty' ? [] : products.filter((product) => product.merchantId === config.params.merchantId && (!config.params.categoryId || product.categoryId === config.params.categoryId) && product.name.includes(config.params.keyword || '')))
  else if (config.url.startsWith('/products/')) {
    data = products.find((product) => product.id === config.url.split('/').at(-1))
    if (!data) return fail(config, 40401, 404, '商品不存在或已下架')
  } else if (config.url === '/orders' && config.method === 'get') data = page(config, scenario === 'empty' ? [] : orders.filter((order) => !config.params?.status || String(order.status) === config.params.status), 23)
  else if (config.url === '/orders' && config.method === 'post') {
    if (scenario === 'network-retry') { scenario = 'normal'; throw new AxiosError('mock network timeout', 'ERR_NETWORK') }
    data = requestOrders.get(body.requestId)
    if (!data) { data = { ...orderBase, id: '80', orderNo: 'MOCK202612100080', orderType: body.orderType, receiver: body.receiver, phone: body.phone, address: body.address, remark: body.remark, totalAmount: '129.00' }; requestOrders.set(body.requestId, data); orders.unshift(data); status = 201 }
  } else if (/^\/orders\/\d+(?:\/(?:payment|cancel))?$/.test(config.url)) {
    const id = config.url.split('/')[2], order = orders.find((order) => order.id === id)
    if (!order) return fail(config, 40402, 404, '订单不存在或无权访问')
    if (config.url.endsWith('/payment')) {
      if (body.result === 'fail') return fail(config, 40914, 409, '模拟支付失败，订单状态未改变')
      if (order.status !== 0) return fail(config, 40904, 409, '订单已支付或状态已变化')
      Object.assign(order, { status: 7, payTime: date(0), allowedActions: [] })
    } else if (config.url.endsWith('/cancel')) Object.assign(order, { status: 4, cancelTime: date(0), cancelReason: body.reason, allowedActions: [] })
    data = { ...order }
  } else if (config.url.startsWith('/admin/')) data = page(config, [])
  else if (config.url === '/merchant/categories') data = []
  else if (config.url.startsWith('/merchant/')) data = page(config, [])
  else return fail(config, 40401, 404, '未配置的模拟接口')
  return { config, data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {} }
}
const application = createApplication({ history: createMemoryHistory() })
const auth = useAuthStore(application.pinia), cart = useCartStore(application.pinia)
if (params.get('anonymous') !== '1' && !['/login', '/register'].includes(route)) auth.saveLogin({ token: 'mock-only-session', tokenType: 'Bearer', expiresAt: date(7200000), user })
if (route === '/checkout' || params.get('cart') === '1') cart.add(products[0], 1)
await application.router.isReady()
await application.router.push(route)
application.app.mount('#app')
window.phase10Preview = { apiMode: 'mock Axios adapter; no backend/database', application, auth, cart, seen, merchants, products, orders, setScenario: (value) => { scenario = value } }
