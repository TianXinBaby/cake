import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import ElementPlus, { ElMessage } from 'element-plus'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'
import { createStatisticsChart } from './statisticsCharts.js'
import DashboardView from '../views/merchant/DashboardView.vue'

vi.mock('./statisticsCharts.js', async (importOriginal) => ({
  ...await importOriginal(),
  createStatisticsChart: vi.fn(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() })),
}))

const originalAdapter = http.defaults.adapter
const user = { id: '2', username: '13800138001', nickname: '店主', role: 'MERCHANT', status: 1, merchantId: '5' }
const sales = {
  merchantId: '5', granularity: 'day', startDate: '2026-12-01', endDate: '2026-12-03',
  totals: { salesAmount: '120.10', orderCount: 2 },
  series: [{ period: '2026-12-01', salesAmount: '120.10', orderCount: 2 }, { period: '2026-12-02', salesAmount: '0.00', orderCount: 0 }],
}
const hot = { merchantId: '5', startDate: '2026-12-01', endDate: '2026-12-03', items: [{ rank: 1, merchantId: '5', merchantName: '当前新店名', productId: '21', productName: '<b>成交旧名称</b>', productSpec: '历史6寸', quantity: 3, salesAmount: '120.10' }] }
let app, router, store, requests, server, currentUser
function ok(config, data) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config } }
function fail(config, code, status, data = null) {
  throw new AxiosError('private database detail', 'ERR_BAD_RESPONSE', config, null, { data: { code, msg: '请求失败', data }, status, headers: {}, config })
}
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, currentUser)
  if (config.url === '/merchant/stats/sales') return ok(config, { ...sales, ...config.params })
  if (config.url === '/merchant/stats/hot-products') return ok(config, { ...hot, ...config.params })
  if (config.url === '/merchant/categories') return ok(config, [])
  return ok(config, null)
}
async function setup({ authenticated = true, role = 'MERCHANT', serverRole = 'MERCHANT', path = '/merchant/dashboard' } = {}) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; store = useAuthStore(application.pinia)
  if (authenticated) store.saveLogin({ token: 'merchant-statistics-session', tokenType: 'Bearer', user: { ...user, role } })
  currentUser = { ...user, role: serverRole }
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
}
async function setupStandalone() {
  const pinia = createPinia()
  app = createApp(DashboardView)
  app.use(pinia); app.use(ElementPlus)
  store = useAuthStore(pinia)
  store.saveLogin({ token: 'merchant-statistics-session', tokenType: 'Bearer', user })
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
}
async function ready(text = '成交旧名称') { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function statsRequests(url) { return requests.filter((request) => request.url === (url || '/merchant/stats/sales')) }
async function input(name, value) {
  const control = document.querySelector(`input[name="${name}"]`)
  expect(control).toBeTruthy()
  control.value = value
  control.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}
async function submit() {
  document.querySelector('.cake-statistics-range').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
  await nextTick()
}
function button(text) {
  const found = [...document.querySelectorAll('button')].find((candidate) => candidate.textContent.trim() === text)
  expect(found, text).toBeTruthy()
  return found
}
async function monthly() {
  document.querySelector('.cake-statistics-range [role="combobox"]').click()
  await nextTick()
  const option = [...document.querySelectorAll('.el-select-dropdown__item')].find((item) => item.textContent === '按月')
  expect(option).toBeTruthy()
  option.click()
  await nextTick()
}

beforeEach(() => {
  requests = []; server = defaultServer; currentUser = user
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })

describe('UI-06 本店统计页面', () => {
  it('复用统计卡和双图表，展示后端 totals 而不把排行金额再累计', async () => {
    await setup(); await ready()
    expect(document.querySelectorAll('.cake-stat-card')).toHaveLength(2)
    expect(document.querySelector('.merchant-statistics-cards').textContent).toContain('120.10')
    expect(document.querySelector('.merchant-statistics-cards').textContent).not.toContain('240.20')
    expect(document.querySelectorAll('.cake-chart')).toHaveLength(2)
    expect(createStatisticsChart).toHaveBeenCalledTimes(2)
    const options = createStatisticsChart.mock.results.map(({ value }) => value.setOption.mock.calls[0][0])
    expect(options.map((option) => option.series[0].type)).toEqual(['line', 'bar'])
    expect(options[0].series[0].data).toEqual(['120.10', '0.00'])
    expect(document.querySelector('.merchant-statistics-details').textContent).toContain('2026-12-02')
  })
  it('排行原样展示服务端当前商家名及产品历史快照，标签不执行HTML', async () => {
    await setup(); await ready()
    const ranking = document.querySelector('.merchant-statistics-ranking')
    expect(ranking.textContent).toContain('当前新店名')
    expect(ranking.textContent).toContain('<b>成交旧名称</b>')
    expect(ranking.textContent).toContain('历史6寸')
    expect(ranking.querySelector('b')).toBeNull()
    expect(requests.some((request) => request.url.includes('/products'))).toBe(false)
  })
  it('按日日期范围把所选结束日转为次日，两接口使用相同半开参数', async () => {
    await setup(); await ready()
    await input('startDate', '2026-11-30'); await input('endDate', '2026-12-02'); await submit()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(2))
    expect(statsRequests()[1].params).toEqual({ granularity: 'day', startDate: '2026-11-30', endDate: '2026-12-03' })
    expect(statsRequests('/merchant/stats/hot-products')[1].params).toEqual({ startDate: '2026-11-30', endDate: '2026-12-03' })
    expect(document.querySelector('.merchant-statistics-period').textContent).toContain('2026-11-30 至 2026-12-02')
  })
  it('按月选择整月，结束月转为下月1日并展示月图表', async () => {
    const months = Array.from({ length: 11 }, (_, index) => ({ period: `2026-${String(index + 1).padStart(2, '0')}`, salesAmount: index ? '0.00' : '120.10', orderCount: index ? 0 : 2 }))
    server = (config) => config.url === '/merchant/stats/sales' && config.params.granularity === 'month'
      ? ok(config, { ...sales, ...config.params, series: months })
      : defaultServer(config)
    await setup(); await ready(); await monthly()
    expect(document.querySelector('input[name="startDate"]').type).toBe('month')
    await input('startDate', '2026-01'); await input('endDate', '2026-11'); await submit()
    await vi.waitFor(() => expect(statsRequests()).toHaveLength(2))
    expect(statsRequests()[1].params).toEqual({ granularity: 'month', startDate: '2026-01-01', endDate: '2026-12-01' })
    expect(document.body.textContent).toContain('月销售额趋势')
    expect(document.body.textContent).toContain('月订单量趋势')
    await vi.waitFor(() => expect(document.querySelector('.merchant-statistics-details').textContent).toContain('2026-02'))
    const lastOptions = createStatisticsChart.mock.results.slice(-2).map(({ value }) => value.setOption.mock.lastCall[0])
    expect(lastOptions[0].xAxis.data).toEqual(months.map((row) => row.period))
    expect(lastOptions[0].series[0].data).toEqual(months.map((row) => row.salesAmount))
    expect(lastOptions[1].series[0].data).toEqual(months.map((row) => row.orderCount))
  })
  it('倒置和超过366天的范围就地提示，不发新请求', async () => {
    await setup(); await ready()
    await input('startDate', '2026-12-03'); await input('endDate', '2026-12-01'); await submit()
    expect(document.body.textContent).toContain('结束日期必须晚于开始日期')
    expect(statsRequests()).toHaveLength(1)
    await input('startDate', '2025-01-01'); await input('endDate', '2026-12-01'); await submit()
    expect(document.body.textContent).toContain('统计范围不能超过366天')
    expect(statsRequests()).toHaveLength(1)
  })
  it('按月超过12个月不得发请求', async () => {
    await setup(); await ready(); await monthly()
    await input('startDate', '2025-11'); await input('endDate', '2026-11'); await submit()
    expect(document.body.textContent).toContain('按月统计跨度不能超过12个月')
    expect(statsRequests()).toHaveLength(1)
  })
  it('加载中禁用查询和刷新，重复提交不产生重复请求', async () => {
    let finish
    server = (config) => config.url === '/merchant/stats/sales' ? new Promise((resolve) => { finish = () => resolve(ok(config, sales)) }) : defaultServer(config)
    await setup(); await ready()
    expect(button('查询中…').disabled).toBe(true)
    expect(button('刷新统计').disabled).toBe(true)
    await submit(); await submit()
    expect(statsRequests()).toHaveLength(1)
    finish(); await vi.waitFor(() => expect(button('应用范围').disabled).toBe(false))
  })
  it('无数据时展示真实零汇总、完整零周期和空排行', async () => {
    server = (config) => config.url === '/merchant/stats/sales'
      ? ok(config, { ...sales, totals: { salesAmount: '0.00', orderCount: 0 }, series: sales.series.map((row) => ({ ...row, salesAmount: '0.00', orderCount: 0 })) })
      : config.url === '/merchant/stats/hot-products' ? ok(config, { ...hot, items: [] }) : defaultServer(config)
    await setup(); await ready('所选范围暂无热销商品')
    expect(document.body.textContent).toContain('所选范围暂无已完成订单')
    expect(document.querySelector('.merchant-statistics-cards').textContent).toContain('0.00')
    expect(document.querySelectorAll('.merchant-statistics-details tbody tr')).toHaveLength(2)
    expect(createStatisticsChart).toHaveBeenCalledTimes(2)
  })
  it('完整展示服务端TOP 10次序与各商品独立规格，不用当前商品替换快照', async () => {
    const ranking = Array.from({ length: 10 }, (_, index) => ({ ...hot.items[0], rank: index + 1, productId: String(21 + index), productName: `成交商品${index + 1}`, productSpec: `${index + 1}寸历史规格`, quantity: 20 - index }))
    server = (config) => config.url === '/merchant/stats/hot-products' ? ok(config, { ...hot, items: ranking }) : defaultServer(config)
    await setup(); await ready('成交商品10')
    const rows = [...document.querySelectorAll('.merchant-statistics-ranking tbody tr')]
    expect(rows).toHaveLength(10)
    expect(rows.map((row) => row.cells[0].textContent)).toEqual(ranking.map((item) => String(item.rank)))
    expect(rows[9].textContent).toContain('10寸历史规格')
    expect(requests.some((request) => request.url.includes('/products'))).toBe(false)
  })
  it('大额销售额按服务端十进制字符串展示，图表不会覆盖卡片金额', async () => {
    server = (config) => config.url === '/merchant/stats/sales'
      ? ok(config, { ...sales, totals: { salesAmount: '9007199254740993.19', orderCount: 2 }, series: [{ period: '2026-12-01', salesAmount: '9007199254740993.19', orderCount: 2 }] })
      : defaultServer(config)
    await setup(); await ready()
    expect(document.querySelector('.merchant-statistics-cards').textContent).toContain('9,007,199,254,740,993.19')
    expect(document.querySelector('.merchant-statistics-details').textContent).toContain('9,007,199,254,740,993.19')
  })
  it('后端字段错误就地显示，仅映射允许的日期字段', async () => {
    server = (config) => config.url === '/merchant/stats/sales' ? fail(config, 40001, 400, { fieldErrors: { endDate: ['日期超出允许范围'], merchantId: ['内部敏感归属'] } }) : defaultServer(config)
    await setup(); await ready('日期超出允许范围')
    expect(document.querySelector('input[name="endDate"]').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).not.toContain('内部敏感归属')
    expect(document.querySelector('.merchant-statistics-cards').textContent).toContain('—')
    expect(document.body.textContent).not.toContain('private database detail')
  })
  it('热销接口失败保留销售汇总；重试使用已应用范围，忽略未提交日期草稿', async () => {
    let failed = true
    server = (config) => config.url === '/merchant/stats/hot-products' && failed ? fail(config, 50001, 500) : defaultServer(config)
    await setup(); await ready('操作失败')
    const appliedParams = { ...statsRequests('/merchant/stats/hot-products')[0].params }
    expect(document.querySelector('.merchant-statistics-cards').textContent).toContain('120.10')
    await input('startDate', '2026-01-01')
    failed = false
    document.querySelector('.merchant-statistics-ranking button').click()
    await ready()
    expect(statsRequests('/merchant/stats/hot-products')[1].params).toEqual(appliedParams)
    expect(statsRequests()).toHaveLength(1)
  })
  it('刷新销售失败立即移除旧值并显示权限反馈，成功排行仍可读取', async () => {
    await setup(); await ready()
    server = (config) => config.url === '/merchant/stats/sales' ? fail(config, 40302, 403) : defaultServer(config)
    button('刷新统计').click()
    await ready('无权限访问')
    expect(document.querySelector('.merchant-statistics-cards').textContent).not.toContain('120.10')
    expect(document.querySelector('.merchant-statistics-details')).toBeNull()
    expect(document.querySelector('.merchant-statistics-ranking').textContent).toContain('当前新店名')
  })
  it('组件卸载后迟到响应不重新创建图表或污染新页面', async () => {
    let finish
    server = (config) => config.url === '/merchant/stats/sales' ? new Promise((resolve) => { finish = () => resolve(ok(config, sales)) }) : defaultServer(config)
    await setup(); await ready()
    await router.push('/merchant/categories'); await nextTick()
    finish(); await nextTick(); await nextTick()
    expect(document.querySelector('.merchant-dashboard')).toBeNull()
    expect(createStatisticsChart).not.toHaveBeenCalled()
  })
  it.each(['success', 'failure'])('独立挂载时切换会话清除旧店铺结果，迟到%s不得写回', async (outcome) => {
    let finish
    server = (config) => config.url === '/merchant/stats/sales' ? new Promise((resolve, reject) => {
      finish = () => {
        if (outcome === 'success') resolve(ok(config, sales))
        else {
          try { fail(config, 40001, 400, { fieldErrors: { startDate: ['旧会话日期错误'] } }) } catch (error) { reject(error) }
        }
      }
    }) : defaultServer(config)
    await setupStandalone(); await ready()
    store.saveLogin({ token: 'another-merchant-session', tokenType: 'Bearer', user: { ...user, id: '99', merchantId: '88' } })
    await nextTick()
    expect(document.querySelector('.merchant-statistics-ranking').textContent).not.toContain('当前新店名')
    finish(); await nextTick(); await nextTick()
    expect(document.querySelector('.merchant-statistics-cards').textContent).not.toContain('120.10')
    expect(createStatisticsChart).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain('旧会话日期错误')
  })
  it.each(['signed-out', 'CUSTOMER', 'ADMIN', 'disabled'])('会话变为%s后，统计重试和刷新不得继续发请求', async (session) => {
    await setupStandalone(); await ready()
    const before = requests.length
    if (session === 'signed-out') store.clearAuthentication()
    else store.saveLogin({ token: 'changed-session', tokenType: 'Bearer', user: { ...user, role: session === 'disabled' ? 'MERCHANT' : session, status: session === 'disabled' ? 0 : 1 } })
    await nextTick()
    expect(button('刷新统计').disabled).toBe(true)
    expect(document.querySelector('.merchant-statistics-ranking button')).toBeNull()
    document.querySelector('.merchant-statistics-charts button').click()
    await nextTick(); await nextTick()
    expect(requests).toHaveLength(before)
    expect(document.querySelector('.merchant-statistics-cards').textContent).not.toContain('120.10')
  })
})

describe('UI-06 权限边界', () => {
  it('未登录不发送统计请求', async () => {
    await setup({ authenticated: false })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(statsRequests()).toHaveLength(0)
  })
  it.each(['CUSTOMER', 'ADMIN'])('服务器当前角色%s无法因内存伪造商家角色进入', async (role) => {
    await setup({ serverRole: role })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问商家中心')
    expect(requests.map((request) => request.url)).toEqual(['/users/me'])
  })
  it('URL merchantId 和额外参数不会影响本店统计请求', async () => {
    await setup({ path: '/merchant/dashboard?merchantId=99&userId=88&status=4' }); await ready()
    for (const request of requests.filter((item) => item.url.startsWith('/merchant/stats/'))) {
      expect(request.params).not.toHaveProperty('merchantId')
      expect(request.params).not.toHaveProperty('userId')
      expect(request.params).not.toHaveProperty('status')
    }
    expect(document.querySelector('[name="merchantId"]')).toBeNull()
  })
  it('统计401清除失效会话并返回登录，不展示旧统计', async () => {
    server = (config) => config.url.startsWith('/merchant/stats/') ? fail(config, 40102, 401) : defaultServer(config)
    await setup(); await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(store.isAuthenticated).toBe(false)
    expect(document.querySelector('.merchant-dashboard')).toBeNull()
  })
})
