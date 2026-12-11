import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const huge = '18446744073709551615'
const admin = { id: '1', username: '13800138000', nickname: '平台管理员', role: 'ADMIN', status: 1 }
const fixture = {
  id: huge, orderNo: 'PLATFORM-ORDER-01', merchantId: '5', merchantName: '下单旧店名', userId: '9007199254740993',
  receiver: '历史联系人', phone: '13800138009', orderType: 1, status: 4, totalAmount: '198.02',
  createTime: '2026-12-01T10:00:00.000+08:00', expireTime: '2026-12-01T10:30:00.000+08:00',
  payTime: '2026-12-01T10:01:00.000+08:00', acceptTime: '2026-12-01T10:02:00.000+08:00',
  startTime: null, deliveryTime: null, readyTime: null, completeTime: null,
  cancelTime: '2026-12-01T10:03:00.000+08:00', updateTime: '2026-12-01T10:03:00.000+08:00',
  address: '下单历史地址', remark: '<script>历史备注</script>', cancelReason: '历史取消原因', allowedActions: [],
  items: [{ id: '10', productId: '21', productName: '<b>历史商品</b>', productSpec: '历史6寸', price: '99.01', quantity: 2, subtotal: '198.02' }],
}
let app, router, store, requests, currentUser, server, records, pageTotal
function ok(config, data) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config } }
function fail(config, status, code, data = null, msg = '请求失败') {
  throw new AxiosError('private SQL detail', 'ERR_BAD_RESPONSE', config, null, { status, data: { code, msg, data }, headers: {}, config })
}
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, currentUser)
  if (config.url === '/admin/merchants') return ok(config, { records: [{ id: '5', name: '当前新店名', status: 0 }, { id: '6', name: '另一家商家', status: 1 }], total: 2, page: 1, size: 10 })
  if (config.url === '/admin/orders') return ok(config, { records: records.map(({ items, ...summary }) => summary), total: pageTotal ?? records.length, ...config.params })
  const id = config.url.match(/^\/admin\/orders\/(\d+)$/)?.[1]
  if (id) return records.find(row => row.id === id) ? ok(config, records.find(row => row.id === id)) : fail(config, 404, 40402)
  throw new Error(`Unexpected request: ${config.method} ${config.url}`)
}
async function setup({ authenticated = true, serverRole = 'ADMIN', path = '/admin/orders' } = {}) {
  currentUser = { ...admin, role: serverRole }
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; store = useAuthStore(application.pinia)
  if (authenticated) store.saveLogin({ token: 'admin-orders-session', tokenType: 'Bearer', user: admin })
  await router.isReady(); await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app'); await nextTick()
}
const lists = () => requests.filter(config => config.url === '/admin/orders')
const page = () => document.querySelector('.admin-orders-page')
function button(text, scope = document) {
  const found = [...scope.querySelectorAll('button')].find(item => item.textContent.trim() === text)
  expect(found, text).toBeTruthy()
  return found
}
async function click(text, scope) { button(text, scope).click(); await nextTick() }
async function input(selector, value, event = 'input') {
  const element = document.querySelector(selector)
  expect(element, selector).toBeTruthy()
  element.value = value; element.dispatchEvent(new Event(event, { bubbles: true })); await nextTick()
}
async function submit() { document.querySelector('.admin-order-filters').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await nextTick() }
async function ready() { await vi.waitFor(() => expect(button('查询订单').disabled).toBe(false)) }
async function open(id = huge) { document.querySelector(`[data-order-detail="${id}"]`).click(); await nextTick() }
async function detailReady(text = fixture.orderNo) { await vi.waitFor(() => expect(document.querySelector('.admin-order-detail')?.textContent).toContain(text)) }
async function chooseMerchant(label = '当前新店名（已停用）') {
  await vi.waitFor(() => expect(document.querySelector('.admin-merchant-filter [role="combobox"]')?.disabled).toBe(false))
  document.querySelector('.admin-merchant-filter .el-select').click(); await nextTick()
  const option = [...document.querySelectorAll('.el-select-dropdown__item')].find(item => item.textContent === label)
  expect(option, label).toBeTruthy(); option.click(); await nextTick()
}

beforeEach(() => {
  requests = []; currentUser = admin; server = defaultServer; records = [structuredClone(fixture)]; pageTotal = undefined
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async config => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })

describe('UI-16 平台订单列表与筛选', () => {
  it('加载全平台Summary，商家与顾客快照、金额、状态、创建及完成时间可读', async () => {
    records[0].status = 3; records[0].completeTime = '2026-12-02T11:30:00.000+08:00'
    await setup(); await ready()
    expect(router.currentRoute.value.path).toBe('/admin/orders')
    expect(lists()[0].params).toEqual({ page: 1, size: 10 })
    const text = document.querySelector('.admin-order-list').textContent
    for (const value of [fixture.orderNo, '下单旧店名', '商家ID 5', '历史联系人', fixture.phone, fixture.userId, '¥198.02', '已完成', '11:30:00', '10:00:00']) expect(text).toContain(value)
    expect(requests.every(config => config.method === 'get')).toBe(true)
    expect(requests.some(config => config.url.startsWith('/products'))).toBe(false)
  })

  it('全部筛选按AND发送，大顾客ID与北京时间半开端点保持不变，停用店也可选择', async () => {
    await setup(); await ready(); await chooseMerchant()
    await input('#admin-orders-no', ' PLATFORM-ORDER-01 ')
    await input('#admin-orders-user', ` ${huge} `)
    await input('#admin-orders-status', '0', 'change'); await input('#admin-orders-type', '2', 'change')
    await input('#admin-orders-start', '2026-12-01T10:30:00'); await input('#admin-orders-end', '2026-12-02T10:30:00')
    await submit(); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 10, orderNo: 'PLATFORM-ORDER-01', merchantId: '5', userId: huge, status: '0', orderType: '2',
      startTime: '2026-12-01T10:30:00+08:00', endTime: '2026-12-02T10:30:00+08:00' })
    await click('重置'); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 10 })
    expect(document.querySelector('#admin-orders-user').value).toBe('')
  })

  it('订单分页与size保留已应用筛选，未提交草稿不混入分页', async () => {
    pageTotal = 21
    await setup(); await ready()
    await input('#admin-orders-user', fixture.userId); await submit(); await ready()
    await input('#admin-orders-no', '尚未提交')
    await click('下一页', document.querySelector('.admin-order-list')); await ready()
    expect(lists().at(-1).params).toEqual({ page: 2, size: 10, userId: fixture.userId })
    await input('.admin-order-list .admin-pagination select', '20', 'change'); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 20, userId: fixture.userId })
  })

  it.each([
    ['2026-12-01T10:00:00', '', '开始时间与结束时间必须同时选择'],
    ['2026-12-02T10:00:00', '2026-12-01T10:00:00', '结束时间必须晚于开始时间'],
    ['2026-12-01T10:00:00', '2026-12-01T10:00:00', '结束时间必须晚于开始时间'],
    ['2025-01-01T00:00:00', '2026-01-03T00:00:00', '时间范围不能超过366天'],
  ])('无效时间%s/%s阻止查询并提供字段错误', async (start, end, message) => {
    await setup(); await ready()
    await input('#admin-orders-start', start); await input('#admin-orders-end', end); await submit()
    expect(page().textContent).toContain(message)
    expect(lists()).toHaveLength(1)
    expect(document.querySelector('#admin-orders-end').getAttribute('aria-invalid')).toBe('true')
  })

  it('恰好366天允许，结束时间不加一天；错误顾客ID阻止请求', async () => {
    await setup(); await ready()
    await input('#admin-orders-user', '18446744073709551616'); await submit()
    expect(page().textContent).toContain('顾客ID须为有效的正十进制整数'); expect(lists()).toHaveLength(1)
    await input('#admin-orders-user', '')
    await input('#admin-orders-start', '2025-01-01T00:00:00'); await input('#admin-orders-end', '2026-01-02T00:00:00')
    await submit(); await ready()
    expect(lists().at(-1).params.endTime).toBe('2026-01-02T00:00:00+08:00')
  })

  it('加载、空态、后端字段错误与失败重试不伪造数据', async () => {
    let finish
    server = config => config.url === '/admin/orders' ? new Promise(resolve => { finish = () => resolve(ok(config, { records: [], total: 0, page: 1, size: 10 })) }) : defaultServer(config)
    await setup(); await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    expect(button('查询中…').disabled).toBe(true)
    expect(page().textContent).toContain('正在加载')
    finish(); await ready(); expect(page().textContent).toContain('暂无符合条件的订单')
    server = config => config.url === '/admin/orders' ? fail(config, 400, 40001, { fieldErrors: { userId: ['后端顾客ID错误'], _global: ['不显示内部字段'] } }) : defaultServer(config)
    await input('#admin-orders-user', '3'); await submit(); await ready()
    expect(page().textContent).toContain('后端顾客ID错误'); expect(page().textContent).not.toContain('不显示内部字段')
    expect(document.querySelector('#admin-orders-user').value).toBe('3')
    server = defaultServer; await click('重新加载'); await ready()
    expect(page().textContent).toContain(fixture.orderNo)
  })
})

describe('UI-16 详情快照与强制只读', () => {
  it('详情只读历史店名商品名规格价格联系方式及已发生时间线，不请求当前商品', async () => {
    await setup(); await ready(); await open(); await detailReady()
    const text = document.querySelector('.admin-order-detail').textContent
    for (const value of [fixture.orderNo, '下单旧店名', fixture.userId, '历史联系人', fixture.phone, '下单历史地址', '<script>历史备注</script>',
      '历史取消原因', '<b>历史商品</b>', '历史6寸', '¥99.01', '¥198.02', '商家接单', '10:02:00', '最后更新时间', '付款截止']) expect(text).toContain(value)
    expect(text).not.toContain('当前新店名')
    expect(document.querySelector('.admin-order-detail script, .admin-order-detail b')).toBeNull()
    expect(requests.filter(config => config.url.includes('/products'))).toHaveLength(0)
    await click('关闭详情'); expect(document.querySelector('.admin-order-detail')).toBeNull()
  })

  it('即使列表详情恶意返回全部动作，页面始终只有查看控件且所有请求均为GET', async () => {
    records[0].allowedActions = ['pay', 'accept', 'cancel', 'start', 'dispatch', 'ready', 'complete', 'refund']
    await setup(); await ready(); await open(); await detailReady()
    const labels = [...page().querySelectorAll('button')].map(item => item.textContent.trim())
    for (const action of ['接单', '拒单', '开始制作', '确认配送', '完成', '取消订单', '支付', '退款', '修改订单状态']) expect(labels).not.toContain(action)
    expect(document.querySelector('[data-action], [data-detail-action], [data-confirm-action]')).toBeNull()
    expect([...document.querySelectorAll('.admin-order-list table button')].map(item => item.textContent)).toEqual(['查看详情'])
    expect(requests.every(config => config.method === 'get')).toBe(true)
  })

  it('自提订单展示自提说明，不把空地址当配送；缺失事件不推断', async () => {
    records[0].orderType = 2; records[0].address = null; records[0].acceptTime = null
    await setup(); await ready(); await open(); await detailReady()
    expect(document.querySelector('.admin-order-detail').textContent).toContain('到订单所属店铺自提')
    expect(document.querySelector('.cake-order-timeline').textContent).not.toContain('商家接单')
  })

  it('新详情404清除旧订单，错误可重试；关闭详情取消未完成读取', async () => {
    records.push({ ...structuredClone(fixture), id: '88', orderNo: 'ORDER88' })
    await setup(); await ready(); await open(); await detailReady()
    server = config => config.url === '/admin/orders/88' ? fail(config, 404, 40402) : defaultServer(config)
    await open('88'); await detailReady('内容不存在')
    expect(document.querySelector('.admin-order-detail').textContent).not.toContain(fixture.orderNo)
    server = defaultServer; await click('重新加载', document.querySelector('.admin-order-detail')); await detailReady('ORDER88')
    let finish
    server = config => config.url === `/admin/orders/${huge}` ? new Promise(resolve => { finish = () => resolve(ok(config, records[0])) }) : defaultServer(config)
    await open(); await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await click('关闭详情'); finish(); await nextTick(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.querySelector('.admin-order-detail')).toBeNull()
  })

  it('切换筛选或详情时旧响应不会回灌到新结果', async () => {
    records.push({ ...structuredClone(fixture), id: '88', orderNo: 'ORDER88' })
    await setup(); await ready()
    let oldDetail
    server = config => config.url === `/admin/orders/${huge}` ? new Promise(resolve => { oldDetail = () => resolve(ok(config, records[0])) }) : defaultServer(config)
    await open(); await vi.waitFor(() => expect(oldDetail).toBeTypeOf('function'))
    await open('88'); await detailReady('ORDER88'); oldDetail(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.querySelector('.admin-order-detail').textContent).not.toContain(fixture.orderNo)
    let oldList
    server = config => config.url === '/admin/orders' && config.params.orderNo === '旧查询'
      ? new Promise(resolve => { oldList = () => resolve(ok(config, { records: [{ ...fixture, orderNo: '旧查询结果' }], total: 1 })) })
      : config.url === '/admin/orders' ? ok(config, { records: [{ ...fixture, orderNo: '新查询结果' }], total: 1 }) : defaultServer(config)
    await input('#admin-orders-no', '旧查询'); await submit(); await vi.waitFor(() => expect(oldList).toBeTypeOf('function'))
    await input('#admin-orders-no', '新查询'); await submit(); await ready()
    oldList(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(page().textContent).toContain('新查询结果'); expect(page().textContent).not.toContain('旧查询结果')
    expect(document.querySelector('.admin-order-detail')).toBeNull()
  })
})

describe('UI-16 权限、会话和错误', () => {
  it('匿名不发管理请求并保留目标地址', async () => {
    await setup({ authenticated: false })
    expect(router.currentRoute.value.path).toBe('/login'); expect(router.currentRoute.value.query.redirect).toBe('/admin/orders')
    expect(requests).toHaveLength(0)
  })
  it.each(['MERCHANT', 'CUSTOMER'])('服务器角色%s无法通过伪造内存ADMIN访问平台订单', async serverRole => {
    await setup({ serverRole })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问平台管理')
    expect(requests.map(config => config.url)).toEqual(['/users/me'])
  })
  it.each([[403, 40302, '无权限访问'], [500, 50001, '操作失败']])('列表%s安全反馈保留筛选且不展示内部异常', async (status, code, text) => {
    await setup(); await ready(); await input('#admin-orders-user', '3')
    server = config => config.url === '/admin/orders' ? fail(config, status, code, null, 'private SQL detail') : defaultServer(config)
    await submit(); await ready()
    expect(page().textContent).toContain(text); expect(page().textContent).not.toContain('private SQL detail')
    expect(document.querySelector('#admin-orders-user').value).toBe('3')
    expect(page().textContent).not.toContain(fixture.orderNo)
  })
  it('401沿用统一认证失效处理，退出后旧详情响应不能恢复数据', async () => {
    await setup(); await ready()
    let finish
    server = config => config.url.startsWith('/admin/orders/') ? new Promise(resolve => { finish = () => resolve(ok(config, fixture)) }) : defaultServer(config)
    await open(); await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    store.clearAuthentication(); await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    finish(); await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
    expect(page()).toBeNull(); expect(document.body.textContent).not.toContain('下单旧店名')
  })
  it('订单接口返回401时跳转登录并清除现有订单', async () => {
    await setup(); await ready()
    server = config => config.url === '/admin/orders' ? fail(config, 401, 40102) : defaultServer(config)
    await submit(); await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(store.isAuthenticated).toBe(false); expect(page()).toBeNull()
  })
})
