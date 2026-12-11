import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import MerchantLayout from '../layouts/MerchantLayout.vue'
import http from '../api/http.js'

// 会话测试只验证数据归属和挂载生命周期，图表渲染在统计专项中独立验证。
vi.mock('./statisticsCharts.js', () => ({
  createStatisticsChart: () => ({ setOption() {}, resize() {}, dispose() {} }),
  salesChartOptions: () => ({}),
}))

const originalAdapter = http.defaults.adapter
const originalUser = { id: '2', username: '13800138001', nickname: '旧店店主', phone: '13800138001', role: 'MERCHANT', status: 1, merchantId: '5' }
const nextUser = { ...originalUser, id: '8', nickname: '新店店主', merchantId: '6' }
let app, requests, held, holdOld

function ok(config, data) { return { config, status: 200, headers: {}, data: JSON.stringify({ code: 200, msg: 'success', data }) } }
function response(config) {
  const fresh = config.headers.Authorization === 'Bearer next-session'
  const label = fresh ? '新店' : '旧店'
  const user = fresh ? nextUser : originalUser
  const category = { id: '9', merchantId: user.merchantId, name: `${label}分类`, sort: 0, status: 1 }
  const product = { id: '21', merchantId: user.merchantId, categoryId: '9', categoryName: category.name,
    name: `${label}商品`, spec: '6寸', price: '100.00', stock: 3, status: 0, image: null, description: '' }
  const order = { id: '77', orderNo: `${label}订单`, userId: '3', merchantId: user.merchantId, orderType: 1,
    receiver: '顾客', phone: '13800138002', status: 7, statusName: '待接单', totalAmount: '100.00',
    allowedActions: ['accept', 'cancel'], createTime: '2026-12-10T09:00:00.000+08:00',
    items: [{ id: '1', productId: '21', productName: product.name, productSpec: '6寸', price: '100.00', quantity: 1, subtotal: '100.00' }] }
  const page = (records) => ({ records, page: 1, size: 10, total: records.length })
  if (config.url === '/users/me') return ok(config, user)
  if (config.url === '/merchant/products') return ok(config, page([product]))
  if (config.url === '/merchant/categories') return ok(config, [category])
  if (config.url === '/merchant/orders') return ok(config, page([order]))
  if (config.url === '/merchant/orders/77') return ok(config, order)
  if (config.url === '/merchant/stats/sales') return ok(config, { ...config.params,
    totals: { salesAmount: fresh ? '200.00' : '100.00', orderCount: 1 },
    series: [{ period: config.params.startDate, salesAmount: fresh ? '200.00' : '100.00', orderCount: 1 }] })
  if (config.url === '/merchant/stats/hot-products') return ok(config, { items: [{ rank: 1, productId: '21',
    productName: `${label}热销`, productSpec: '6寸', merchantName: `${label}当前店名`, quantity: 1, salesAmount: '100.00' }] })
  throw new Error(`Unexpected request: ${config.url}`)
}

beforeEach(() => {
  requests = []; held = []; holdOld = false
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => {
    requests.push(config)
    if (holdOld && config.headers.Authorization === 'Bearer original-session' && config.url.startsWith('/merchant/')) {
      return new Promise((resolve) => held.push(() => resolve(response(config))))
    }
    return response(config)
  }
})
afterEach(() => {
  app?.unmount(); app = undefined
  held.forEach((release) => release())
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

async function setupPage(path) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  const store = useAuthStore(application.pinia)
  store.saveLogin({ token: 'original-session', tokenType: 'Bearer', user: originalUser })
  await application.router.isReady()
  await application.router.push(path)
  document.body.innerHTML = '<div id="session-test"></div>'
  app.mount('#session-test')
  await nextTick()
  return { store, router: application.router }
}

async function setupSlot(path = '/merchant/orders?status=7') {
  const pinia = createPinia()
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: { render: () => null } },
    { path: '/login', component: { render: () => h('p', '登录入口') } },
    { path: '/merchant/orders', component: { render: () => null } },
  ] })
  const store = useAuthStore(pinia)
  store.saveLogin({ token: 'original-session', tokenType: 'Bearer', user: originalUser })
  app = createApp({ render: () => h(MerchantLayout, {}, { default: () => h('p', { class: 'private-slot' }, '旧店插槽数据') }) })
  app.use(pinia).use(router)
  await router.isReady(); await router.push(path)
  document.body.innerHTML = '<div id="session-test"></div>'
  app.mount('#session-test')
  await nextTick()
  return { store, router }
}

describe('Phase 11 商家布局会话隔离', () => {
  it.each([
    ['/merchant/products', '商品', '.admin-filters'],
    ['/merchant/categories', '分类', '.admin-filters'],
    ['/merchant/orders', '订单', '.merchant-order-filters'],
    ['/merchant/dashboard', '热销', '.cake-statistics-range'],
  ])('%s 切换商家先卸载旧页，重验新会话后不显示迟到的旧数据', async (path, marker, filter) => {
    const { store, router } = await setupPage(path)
    await vi.waitFor(() => expect(document.body.textContent).toContain(`旧店${marker}`))
    await vi.waitFor(() => expect(document.querySelector(`${filter} button[type="submit"]`).disabled).toBe(false))
    holdOld = true
    document.querySelector(filter).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(held.length).toBeGreaterThan(0))
    store.saveLogin({ token: 'next-session', tokenType: 'Bearer', user: nextUser })
    await nextTick()
    expect(document.body.textContent).not.toContain(`旧店${marker}`)
    // LoginView 沿用既有自动重验；更新的新会话不被布局清除。
    await vi.waitFor(() => expect(document.body.textContent).toContain(`新店${marker}`))
    held.splice(0).forEach((release) => release())
    await nextTick(); await new Promise((resolve) => setTimeout(resolve, 0)); await nextTick()
    expect(document.body.textContent).not.toContain(`旧店${marker}`)
    expect(document.body.textContent).toContain(`新店${marker}`)
    expect(store.token).toBe('next-session')
    expect(store.user.merchantId).toBe('6')
    expect(router.currentRoute.value.path).toBe(path)
    expect(requests.some((config) => config.url === '/users/me' && config.headers.Authorization === 'Bearer next-session')).toBe(true)
  })

  it.each([
    ['token', (store) => { store.token = 'next-session' }],
    ['id', (store) => store.setCurrentUser({ ...originalUser, id: '8' })],
    ['merchantId', (store) => store.setCurrentUser({ ...originalUser, merchantId: '6' })],
    ['role', (store) => store.setCurrentUser({ ...originalUser, role: 'ADMIN' })],
    ['status', (store) => store.setCurrentUser({ ...originalUser, status: 0 })],
  ])('%s变化同步失效插槽，保留目标路径且不清除当前会话', async (field, mutate) => {
    const { store, router } = await setupSlot()
    expect(router.currentRoute.value.path).toBe('/merchant/orders')
    expect(document.querySelector('.private-slot')).not.toBeNull()
    mutate(store)
    const tokenAfterChange = store.token
    await nextTick()
    expect(document.querySelector('.private-slot')).toBeNull()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.redirect).toBe('/merchant/orders?status=7')
    expect(store.token).toBe(tokenAfterChange)
  })

  it('清除会话后停留登录页，旧商家页面不可继续操作', async () => {
    const { store, router } = await setupPage('/merchant/orders?merchantId=999')
    await vi.waitFor(() => expect(document.body.textContent).toContain('旧店订单'))
    store.clearAuthentication()
    await nextTick()
    expect(document.querySelector('.merchant-orders-page')).toBeNull()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.redirect).toBe('/merchant/orders?merchantId=999')
    expect(store.isAuthenticated).toBe(false)
    expect(document.body.textContent).not.toContain('旧店订单')
  })

  it('首次挂载和只更新昵称不会使当前经营页失效', async () => {
    const { store, router } = await setupSlot()
    store.setCurrentUser({ ...originalUser, nickname: '新的店主显示名' })
    await nextTick()
    expect(router.currentRoute.value.path).toBe('/merchant/orders')
    expect(document.querySelector('.private-slot').textContent).toBe('旧店插槽数据')
  })
})
