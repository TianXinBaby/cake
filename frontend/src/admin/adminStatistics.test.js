import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import ElementPlus, { ElMessage } from 'element-plus'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'
import { createStatisticsChart } from '../merchant/statisticsCharts.js'
import AdminDashboardView from '../views/admin/AdminDashboardView.vue'

vi.mock('../merchant/statisticsCharts.js', async (importOriginal) => ({
  ...await importOriginal(),
  createStatisticsChart: vi.fn(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() })),
}))

const originalAdapter = http.defaults.adapter
const admin = { id: '1', username: '13800138000', nickname: '平台管理员', role: 'ADMIN', status: 1 }
const merchants = [{ id: '5', name: '当前新店名', status: 1 }, { id: '18446744073709551615', name: '停用店铺', status: 0 }]
const sales = {
  merchantId: null, granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-03',
  totals: { salesAmount: '120.10', orderCount: 2 },
  series: [{ period: '2026-12-01', salesAmount: '120.10', orderCount: 2 }, { period: '2026-12-02', salesAmount: '0.00', orderCount: 0 }],
}
const hot = { merchantId: null, startDate: '2026-12-01', endDate: '2026-12-03', items: [{ rank: 1, merchantId: '5', merchantName: '当前新店名', productId: '21', productName: '<b>成交旧名称</b>', productSpec: '历史6寸', quantity: 3, salesAmount: '120.10' }] }
let app, router, store, requests, server, currentUser
function ok(config, data) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config } }
function fail(config, code, status, data = null) {
  throw new AxiosError('private database detail', 'ERR_BAD_RESPONSE', config, null, { data: { code, msg: '请求失败', data }, status, headers: {}, config })
}
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, currentUser)
  if (config.url === '/admin/merchants') return ok(config, { records: merchants, total: 2, page: 1, size: 10 })
  if (config.url === '/admin/stats/sales') return ok(config, { ...sales, ...config.params })
  if (config.url === '/admin/stats/hot-products') return ok(config, { ...hot, ...config.params })
  return ok(config, null)
}
async function setup({ authenticated = true, role = 'ADMIN', serverRole = 'ADMIN', path = '/admin/dashboard' } = {}) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; store = useAuthStore(application.pinia)
  if (authenticated) store.saveLogin({ token: 'admin-statistics-session', tokenType: 'Bearer', user: { ...admin, role } })
  currentUser = { ...admin, role: serverRole }
  await router.isReady(); await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app'); await nextTick()
}
async function setupStandalone({ role = 'ADMIN', status = 1 } = {}) {
  const pinia = createPinia()
  app = createApp(AdminDashboardView)
  app.use(pinia); app.use(ElementPlus)
  store = useAuthStore(pinia)
  store.saveLogin({ token: 'admin-statistics-session', tokenType: 'Bearer', user: { ...admin, role, status } })
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app'); await nextTick()
}
async function ready(text = '成交旧名称') { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function statsRequests(url = '/admin/stats/sales') { return requests.filter((request) => request.url === url) }
async function input(name, value) {
  const control = document.querySelector(`input[name="${name}"]`)
  expect(control).toBeTruthy(); control.value = value
  control.dispatchEvent(new Event('input', { bubbles: true })); await nextTick()
}
async function submit() {
  document.querySelector('.cake-statistics-range').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
  await nextTick()
}
function button(text) {
  const found = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent.trim() === text)
  expect(found, text).toBeTruthy(); return found
}
async function choose(control, label) {
  control.click(); await nextTick()
  const option = [...document.querySelectorAll('.el-select-dropdown__item')].find((item) => item.textContent === label)
  expect(option, label).toBeTruthy(); option.click(); await nextTick()
}
async function monthly() { await choose(document.querySelector('.cake-statistics-range [role="combobox"]'), '按月') }
async function merchant(label) { await choose(document.querySelector('#admin-statistics-merchant'), label) }

beforeEach(() => {
  requests = []; server = defaultServer; currentUser = admin
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; router = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })

describe('UI-17 平台统计与后端口径', () => {
  it('默认全平台，直接展示totals、后端零桶和两个ECharts趋势，不累计排行或创造数量指标', async () => {
    await setup(); await ready()
    expect(statsRequests()[0].params).not.toHaveProperty('merchantId')
    expect(statsRequests('/admin/stats/hot-products')[0].params).not.toHaveProperty('merchantId')
    expect(document.querySelectorAll('.cake-stat-card')).toHaveLength(2)
    expect(document.querySelector('.admin-statistics-cards').textContent).toContain('120.10')
    expect(document.querySelector('.admin-statistics-cards').textContent).not.toContain('240.20')
    expect(document.querySelector('.admin-statistics-period').textContent).toContain('全平台')
    expect(document.body.textContent).not.toMatch(/商家数量|顾客数量/)
    expect(createStatisticsChart).toHaveBeenCalledTimes(2)
    const options = createStatisticsChart.mock.results.map(({ value }) => value.setOption.mock.calls[0][0])
    expect(options.map((option) => option.series[0].type)).toEqual(['line', 'bar'])
    expect(options[0].series[0].data).toEqual(['120.10', '0.00'])
    expect(document.querySelector('.admin-statistics-details').textContent).toContain('2026-12-02')
  })
  it('可查询停用商家，两个统计请求使用相同完整字符串ID并支持返回全平台', async () => {
    await setup(); await ready()
    await merchant('停用店铺（已停用）'); await submit()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(2))
    expect(statsRequests()[1].params.merchantId).toBe('18446744073709551615')
    expect(statsRequests('/admin/stats/hot-products')[1].params.merchantId).toBe('18446744073709551615')
    expect(document.querySelector('.admin-statistics-period').textContent).toContain('18446744073709551615')
    expect(requests.find((request) => request.url === '/admin/merchants').params).not.toHaveProperty('status', 1)
    await vi.waitFor(() => expect(button('返回全平台统计').disabled).toBe(false))
    button('返回全平台统计').click()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(3))
    expect(statsRequests()[2].params).not.toHaveProperty('merchantId')
    expect(statsRequests('/admin/stats/hot-products')[2].params).not.toHaveProperty('merchantId')
  })
  it('日范围遵循公共组件包含止日的转换，两接口发送相同北京时间半开日期', async () => {
    await setup(); await ready()
    await input('startDate', '2026-11-30'); await input('endDate', '2026-12-02'); await submit()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(2))
    expect(statsRequests()[1].params).toEqual({ granularity: 'day', startDate: '2026-11-30', endDate: '2026-12-03' })
    expect(statsRequests('/admin/stats/hot-products')[1].params).toEqual({ startDate: '2026-11-30', endDate: '2026-12-03' })
    expect(document.querySelector('.admin-statistics-period').textContent).toContain('2026-11-30 至 2026-12-02')
  })
  it('月范围选择整月、止月转下月1日，图表直接读取后端月序列', async () => {
    const months = [{ period: '2026-10', salesAmount: '0.00', orderCount: 0 }, { period: '2026-11', salesAmount: '120.10', orderCount: 2 }]
    server = (config) => config.url === '/admin/stats/sales' && config.params.granularity === 'month' ? ok(config, { ...sales, ...config.params, series: months }) : defaultServer(config)
    await setup(); await ready(); await monthly()
    expect(document.querySelector('input[name="startDate"]').type).toBe('month')
    await input('startDate', '2026-10'); await input('endDate', '2026-11'); await submit()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(2))
    expect(statsRequests()[1].params).toEqual({ granularity: 'month', startDate: '2026-10-01', endDate: '2026-12-01' })
    expect(document.body.textContent).toContain('月销售额趋势')
    expect(document.body.textContent).toContain('月订单量趋势')
    await vi.waitFor(() => expect(document.querySelector('.admin-statistics-details').textContent).toContain('2026-10'))
    expect(createStatisticsChart.mock.results.slice(-2)[0].value.setOption.mock.lastCall[0].series[0].data).toEqual(['0.00', '120.10'])
  })
  it('倒置、超过366天和超过12个月均就地拒绝，不发新请求', async () => {
    await setup(); await ready()
    await input('startDate', '2026-12-03'); await input('endDate', '2026-12-01'); await submit()
    expect(document.body.textContent).toContain('结束日期必须晚于开始日期')
    await input('startDate', '2025-01-01'); await input('endDate', '2026-12-01'); await submit()
    expect(document.body.textContent).toContain('统计范围不能超过366天')
    await monthly(); await input('startDate', '2025-11'); await input('endDate', '2026-11'); await submit()
    expect(document.body.textContent).toContain('按月统计跨度不能超过12个月')
    expect(statsRequests()).toHaveLength(1)
  })
  it('完整显示服务器TOP10排序、当前商家名和独立历史规格，纯文本不执行HTML', async () => {
    const ranking = Array.from({ length: 10 }, (_, index) => ({ ...hot.items[0], rank: index + 1, productId: String(21 + index), productSpec: `${index + 1}寸历史规格`, quantity: 20 - index }))
    server = (config) => config.url === '/admin/stats/hot-products' ? ok(config, { ...hot, items: ranking }) : defaultServer(config)
    await setup(); await ready()
    const table = document.querySelector('.admin-statistics-ranking')
    const rows = [...table.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(10)
    expect(rows.map((row) => row.cells[0].textContent)).toEqual(ranking.map((item) => String(item.rank)))
    expect(table.textContent).toContain('当前新店名')
    expect(table.textContent).toContain('<b>成交旧名称</b>')
    expect(table.textContent).toContain('10寸历史规格')
    expect(table.querySelector('b')).toBeNull()
    expect(requests.some((request) => request.url.includes('/products'))).toBe(false)
  })
  it('空数据保留后端零汇总和全部零桶，热销独立空态', async () => {
    server = (config) => config.url === '/admin/stats/sales'
      ? ok(config, { ...sales, totals: { salesAmount: '0.00', orderCount: 0 }, series: sales.series.map((row) => ({ ...row, salesAmount: '0.00', orderCount: 0 })) })
      : config.url === '/admin/stats/hot-products' ? ok(config, { ...hot, items: [] }) : defaultServer(config)
    await setup(); await ready('所选范围暂无热销商品')
    expect(document.body.textContent).toContain('所选范围暂无已完成订单')
    expect(document.querySelector('.admin-statistics-cards').textContent).toContain('0.00')
    expect(document.querySelectorAll('.admin-statistics-details tbody tr')).toHaveLength(2)
    expect(createStatisticsChart).toHaveBeenCalledTimes(2)
  })
  it('大额金额以服务端十进制字符串显示，统计不受图表数值转换影响', async () => {
    server = (config) => config.url === '/admin/stats/sales' ? ok(config, { ...sales, totals: { salesAmount: '9007199254740993.19', orderCount: 2 }, series: [{ period: '2026-12-01', salesAmount: '9007199254740993.19', orderCount: 2 }] }) : defaultServer(config)
    await setup(); await ready()
    expect(document.querySelector('.admin-statistics-cards').textContent).toContain('9,007,199,254,740,993.19')
    expect(document.querySelector('.admin-statistics-details').textContent).toContain('9,007,199,254,740,993.19')
  })
  it('加载中禁用查询、商家切换和刷新，重复提交不产生重复请求', async () => {
    let finish
    server = (config) => config.url === '/admin/stats/sales' ? new Promise((resolve) => { finish = () => resolve(ok(config, sales)) }) : defaultServer(config)
    await setup(); await ready()
    expect(button('查询中…').disabled).toBe(true)
    expect(button('刷新统计').disabled).toBe(true)
    expect(document.querySelector('#admin-statistics-merchant').disabled).toBe(true)
    await submit(); await submit()
    expect(statsRequests()).toHaveLength(1)
    finish(); await vi.waitFor(() => expect(button('应用范围').disabled).toBe(false))
  })
  it('字段错误只展示白名单，失败移除销售旧值并保留已成功排行', async () => {
    await setup(); await ready()
    server = (config) => config.url === '/admin/stats/sales' ? fail(config, 40001, 400, { fieldErrors: { endDate: ['日期超出允许范围'], merchantId: ['请选择有效商家'], password: ['内部敏感字段'] } }) : defaultServer(config)
    button('刷新统计').click(); await ready('日期超出允许范围')
    expect(document.body.textContent).toContain('请选择有效商家')
    expect(document.querySelector('input[name="endDate"]').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).not.toContain('内部敏感字段')
    expect(document.body.textContent).not.toContain('private database detail')
    expect(document.querySelector('.admin-statistics-cards').textContent).not.toContain('120.10')
    expect(document.querySelector('.admin-statistics-details')).toBeNull()
    expect(document.querySelector('.admin-statistics-ranking').textContent).toContain('当前新店名')
  })
  it.each([[40302, 403, '无权限访问'], [40404, 404, '内容不存在'], [50001, 500, '操作失败']])('统计失败%s保留安全错误，不伪造零汇总', async (code, status, message) => {
    server = (config) => config.url === '/admin/stats/sales' ? fail(config, code, status) : defaultServer(config)
    await setup(); await ready(message)
    expect(document.querySelector('.admin-statistics-cards').textContent).toContain('—')
    expect(document.querySelector('.admin-statistics-details')).toBeNull()
    expect(document.body.textContent).not.toContain('private database detail')
  })
  it('热销失败重试和刷新冻结已应用日期及商家，不读取未提交筛选草稿', async () => {
    let failed = false
    server = (config) => config.url === '/admin/stats/hot-products' && failed ? fail(config, 50001, 500) : defaultServer(config)
    await setup(); await ready(); await merchant('停用店铺（已停用）')
    failed = true; await submit(); await ready('操作失败')
    const appliedSales = { ...statsRequests()[1].params }, appliedHot = { ...statsRequests('/admin/stats/hot-products')[1].params }
    await input('startDate', '2026-01-01'); await merchant('当前新店名')
    failed = false; document.querySelector('.admin-statistics-ranking button').click(); await ready()
    expect(statsRequests('/admin/stats/hot-products')[2].params).toEqual(appliedHot)
    button('刷新统计').click()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(3))
    expect(statsRequests()[2].params).toEqual(appliedSales)
  })
  it.each(['success', 'failure'])('会话切换清除结果，迟到%s不污染后来会话', async (outcome) => {
    let finish
    server = (config) => config.url === '/admin/stats/sales' ? new Promise((resolve, reject) => {
      finish = () => {
        if (outcome === 'success') resolve(ok(config, sales))
        else { try { fail(config, 40001, 400, { fieldErrors: { startDate: ['旧会话日期错误'] } }) } catch (error) { reject(error) } }
      }
    }) : defaultServer(config)
    await setupStandalone(); await ready()
    store.saveLogin({ token: 'new-admin-session', tokenType: 'Bearer', user: { ...admin, id: '99' } })
    await nextTick(); finish(); await nextTick(); await nextTick()
    expect(document.querySelector('.admin-statistics-ranking').textContent).not.toContain('当前新店名')
    expect(document.querySelector('.admin-statistics-cards').textContent).not.toContain('120.10')
    expect(document.body.textContent).not.toContain('旧会话日期错误')
    expect(createStatisticsChart).not.toHaveBeenCalled()
  })
  it.each(['signed-out', 'CUSTOMER', 'MERCHANT', 'disabled'])('会话变为%s后，刷新和重试不再发送平台请求', async (session) => {
    await setupStandalone(); await ready()
    const before = requests.length
    if (session === 'signed-out') store.clearAuthentication()
    else store.saveLogin({ token: 'changed-session', tokenType: 'Bearer', user: { ...admin, role: session === 'disabled' ? 'ADMIN' : session, status: session === 'disabled' ? 0 : 1 } })
    await nextTick()
    expect(button('刷新统计').disabled).toBe(true)
    expect(document.querySelector('.admin-statistics-ranking button')).toBeNull()
    document.querySelector('.admin-statistics-charts button').click()
    await nextTick(); await nextTick()
    expect(requests).toHaveLength(before)
    expect(document.querySelector('.admin-statistics-cards').textContent).not.toContain('120.10')
  })
  it('卸载后迟到统计结果不重新创建图表', async () => {
    let finish
    server = (config) => config.url === '/admin/stats/sales' ? new Promise((resolve) => { finish = () => resolve(ok(config, sales)) }) : defaultServer(config)
    await setup(); await ready(); await router.push('/')
    finish(); await nextTick(); await nextTick()
    expect(document.querySelector('.admin-dashboard')).toBeNull()
    expect(createStatisticsChart).not.toHaveBeenCalled()
  })
})

describe('UI-17 权限与只读请求', () => {
  it('未登录不发送平台统计或商家筛选请求', async () => {
    await setup({ authenticated: false })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(requests).toHaveLength(0)
  })
  it.each(['CUSTOMER', 'MERCHANT'])('服务器当前角色%s不能用客户端伪造ADMIN进入', async (role) => {
    await setup({ serverRole: role })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问平台管理')
    expect(requests.map((request) => request.url)).toEqual(['/users/me'])
  })
  it('URL额外参数不改变统计范围，所有页面请求均为GET', async () => {
    await setup({ path: '/admin/dashboard?merchantId=99&userId=88&status=4' }); await ready()
    for (const request of requests.filter((item) => item.url.startsWith('/admin/stats/'))) {
      expect(request.params).not.toHaveProperty('merchantId')
      expect(request.params).not.toHaveProperty('userId')
      expect(request.params).not.toHaveProperty('status')
    }
    expect(requests.every((request) => request.method === 'get')).toBe(true)
    expect(document.body.textContent).not.toMatch(/接单|退款|取消订单|开始制作/)
  })
  it('统计401清除失效会话并回登录，不展示旧统计', async () => {
    server = (config) => config.url.startsWith('/admin/stats/') ? fail(config, 40102, 401) : defaultServer(config)
    await setup(); await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(store.isAuthenticated).toBe(false)
    expect(document.querySelector('.admin-dashboard')).toBeNull()
  })
})
