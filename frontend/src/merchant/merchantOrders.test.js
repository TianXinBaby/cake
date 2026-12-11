import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const merchant = { id: '2', username: '13800138001', nickname: '店主', phone: '13800138001', role: 'MERCHANT', status: 1, merchantId: '5' }
const fixture = {
  id: '77', orderNo: 'ORDER77', userId: '3', merchantId: '5', merchantName: '甜甜蛋糕店', orderType: 1,
  status: 7, statusName: '待接单', totalAmount: '256.00', receiver: '小顾', phone: '13800138002',
  address: '测试路1号', remark: '少糖制作', cancelReason: null,
  createTime: '2026-12-08T09:00:00.000+08:00', expireTime: '2026-12-08T09:30:00.000+08:00',
  payTime: '2026-12-08T09:01:00.000+08:00', acceptTime: null, startTime: null, deliveryTime: null,
  readyTime: null, completeTime: null, cancelTime: null, updateTime: '2026-12-08T09:01:00.000+08:00',
  allowedActions: ['accept', 'cancel'],
  items: [
    { id: '1', productId: '21', productName: '草莓奶油蛋糕', productSpec: '6寸', price: '100.00', quantity: 2, subtotal: '200.00' },
    { id: '2', productId: '22', productName: '巧克力切块', productSpec: '标准份', price: '28.00', quantity: 2, subtotal: '56.00' },
  ],
}
const statusNames = { 0: '待付款', 7: '待接单', 1: '待制作', 5: '制作中', 2: '配送中', 6: '待自提', 3: '已完成', 4: '已取消' }
let app, router, store, requests, orders, server, currentUser, pageTotal

function ok(config, data) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config } }
function fail(config, code, status, msg, data = null) {
  throw new AxiosError('private error', 'ERR_BAD_RESPONSE', config, null, {
    data: { code, msg, data }, status, headers: {}, config,
  })
}
function body(config) { return JSON.parse(config.data) }
function setStatus(order, status) {
  order.status = status
  order.statusName = statusNames[status]
  order.allowedActions = { 0: ['cancel'], 7: ['accept', 'cancel'], 1: ['cancel', 'start'],
    5: [order.orderType === 2 ? 'ready' : 'dispatch'], 2: ['complete'], 6: ['complete'] }[status] || []
}
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, currentUser)
  if (config.url === '/merchant/orders') {
    if (config.params?.size === 100 && config.params?.status === 7) {
      const waiting = orders.filter((order) => order.status === 7)
      return ok(config, { records: waiting, total: waiting.length, page: 1, size: 100 })
    }
    return ok(config, { records: orders.map(({ items, address, remark, startTime, deliveryTime, readyTime, cancelReason, updateTime, ...summary }) => summary),
      total: pageTotal ?? orders.length, page: config.params.page, size: config.params.size })
  }
  const match = config.url.match(/^\/merchant\/orders\/(\d+)(?:\/(accept|cancel|status))?$/)
  if (match) {
    const order = orders.find((record) => record.id === match[1])
    if (!order) return fail(config, 40402, 404, '订单不存在')
    if (config.method === 'get') return ok(config, order)
    if (match[2] === 'accept') { setStatus(order, 1); order.acceptTime = '2026-12-08T09:02:00.000+08:00' }
    if (match[2] === 'cancel') { setStatus(order, 4); order.cancelReason = body(config).reason; order.cancelTime = '2026-12-08T09:03:00.000+08:00' }
    if (match[2] === 'status') {
      const next = body(config).status
      setStatus(order, next)
      order[{ 5: 'startTime', 2: 'deliveryTime', 6: 'readyTime', 3: 'completeTime' }[next]] = '2026-12-08T09:04:00.000+08:00'
    }
    return ok(config, order)
  }
  return ok(config, null)
}

async function setup({ authenticated = true, serverRole = 'MERCHANT', destination = '/merchant/orders' } = {}) {
  currentUser = { ...merchant, role: serverRole }
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  router = application.router
  store = useAuthStore(application.pinia)
  if (authenticated) store.saveLogin({ token: 'merchant-token', tokenType: 'Bearer', user: merchant })
  await router.isReady()
  await router.push(destination)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
}
async function ready() {
  await nextTick()
  await vi.waitFor(() => expect(document.querySelector('.merchant-order-filters button[type="submit"]')?.disabled).toBe(false))
}
function row(id = '77') { return document.querySelector(`tr[data-order-id="${id}"]`) }
function button(text) {
  const element = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === text)
  expect(element, `button: ${text}`).toBeTruthy()
  return element
}
async function input(selector, value, event = 'input') {
  const element = document.querySelector(selector)
  expect(element, selector).toBeTruthy()
  element.value = value
  element.dispatchEvent(new Event(event, { bubbles: true }))
  await nextTick()
}
async function submit(selector = '.merchant-order-confirm form') {
  document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await nextTick()
}
async function openAction(action, id = '77') {
  row(id).querySelector(`[data-action="${action}"]`).click()
  await nextTick()
  expect(document.querySelector('.merchant-order-confirm')).not.toBeNull()
}
function writes() { return requests.filter((config) => ['post', 'patch'].includes(config.method)) }
// 履约回归断言屏幕列表；独立待接单队列由 orderRefresh.test.js 专门验证。
function lists() { return requests.filter((config) => config.url === '/merchant/orders' && config.params?.size !== 100) }

beforeEach(() => {
  orders = [structuredClone(fixture)]
  requests = []
  pageTotal = undefined
  server = defaultServer
  currentUser = merchant
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('UI-05 商家订单查询与详情', () => {
  it('加载本店列表并从详情读取商品摘要，展示顾客与导航', async () => {
    await setup()
    await ready()
    expect(router.currentRoute.value.path).toBe('/merchant/orders')
    expect(row().textContent).toContain('ORDER77')
    expect(row().textContent).toContain('顾客ID 3')
    expect(row().textContent).toContain('13800138002')
    expect(row().textContent).toContain('草莓奶油蛋糕（6寸）× 2')
    expect(row().textContent).toContain('巧克力切块（标准份）× 2')
    expect(row().textContent).toContain('¥256.00')
    expect(document.querySelector('a[href="/merchant/orders"]').textContent).toBe('订单管理')
    expect(lists()).toHaveLength(1)
    expect(requests.some((config) => config.url === '/merchant/orders/77')).toBe(true)
  })

  it('全部筛选只发送QOrder与userId，日期使用下一日零点半开区间', async () => {
    await setup(); await ready()
    await input('#merchant-orders-no', ' ORDER77 ')
    await input('#merchant-orders-user', ' 18446744073709551615 ')
    await input('#merchant-orders-status', '0', 'change')
    await input('#merchant-orders-type', '2', 'change')
    await input('#merchant-orders-start', '2026-12-01')
    await input('#merchant-orders-end', '2026-12-08')
    await submit('.merchant-order-filters'); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 10, orderNo: 'ORDER77', userId: '18446744073709551615', status: '0', orderType: '2',
      startTime: '2026-12-01T00:00:00.000+08:00', endTime: '2026-12-09T00:00:00.000+08:00' })
    button('重置').click(); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 10 })
    expect(document.querySelector('#merchant-orders-user').value).toBe('')
  })

  it('分页与每页条数改变会重新查询并保留筛选', async () => {
    pageTotal = 21
    await setup(); await ready()
    button('下一页').click(); await ready()
    expect(lists().at(-1).params).toEqual({ page: 2, size: 10 })
    await input('.admin-pagination select', '20', 'change'); await ready()
    expect(lists().at(-1).params).toEqual({ page: 1, size: 20 })
  })

  it('无效顾客ID、成对日期和超过366天范围阻止发送查询', async () => {
    await setup(); await ready()
    await input('#merchant-orders-user', '18446744073709551616')
    await input('#merchant-orders-start', '2026-12-01')
    await submit('.merchant-order-filters')
    expect(document.body.textContent).toContain('顾客ID须为有效的正十进制整数')
    expect(document.body.textContent).toContain('开始日期与结束日期必须同时选择')
    expect(document.querySelector('#merchant-orders-user').getAttribute('aria-invalid')).toBe('true')
    expect(document.querySelector(`#${document.querySelector('#merchant-orders-user').getAttribute('aria-describedby')}`).textContent).toContain('顾客ID须为有效的正十进制整数')
    expect(document.querySelector('#merchant-orders-start').getAttribute('aria-invalid')).toBe('true')
    expect(lists()).toHaveLength(1)
    await input('#merchant-orders-user', '3')
    await input('#merchant-orders-start', '2025-01-01')
    await input('#merchant-orders-end', '2026-12-01')
    await submit('.merchant-order-filters')
    expect(document.body.textContent).toContain('日期范围不能超过366天')
    expect(lists()).toHaveLength(1)
  })

  it('起始日晚于结束日时不发送请求', async () => {
    await setup(); await ready()
    await input('#merchant-orders-start', '2026-12-09')
    await input('#merchant-orders-end', '2026-12-08')
    await submit('.merchant-order-filters')
    expect(document.body.textContent).toContain('日期范围无效')
    expect(lists()).toHaveLength(1)
  })

  it('展示完整详情、快照单价数量、地址备注与生命周期', async () => {
    orders[0].cancelReason = '已取消的原因示例'
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    const text = document.querySelector('.merchant-order-detail').textContent
    for (const value of ['ORDER77', '顾客ID', '小顾 · 13800138002', '测试路1号', '少糖制作', '已取消的原因示例',
      '¥100.00', '¥28.00', '¥256.00', '创建时间', '付款截止', '支付时间', '接单时间', '开始制作', '配送时间', '备妥时间', '完成时间', '取消时间', '更新时间']) expect(text).toContain(value)
    expect(requests.filter((config) => config.url === '/merchant/orders/77')).toHaveLength(2)
    button('关闭详情').click(); await nextTick()
    expect(document.querySelector('.merchant-order-detail')).toBeNull()
  })

  it('只按allowedActions显示按钮，不凭状态推断', async () => {
    orders[0].allowedActions = []
    await setup(); await ready()
    expect([...row().querySelectorAll('[data-action]')].map((item) => item.dataset.action)).toEqual(['detail'])
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    expect(document.querySelector('[data-detail-action]')).toBeNull()
  })

  it('切换订单详情失败时清除上一个订单及其可操作按钮', async () => {
    orders.push({ ...structuredClone(fixture), id: '88', orderNo: 'ORDER88' })
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')?.textContent).toContain('ORDER77'))
    server = (config) => config.url === '/merchant/orders/88'
      ? fail(config, 40402, 404, '订单不存在') : defaultServer(config)
    row('88').querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('订单不存在'))
    expect(document.querySelector('.merchant-order-detail')).toBeNull()
    expect(document.querySelector('[data-detail-action]')).toBeNull()
  })

  it('加载及无数据状态清晰展示', async () => {
    let release
    server = (config) => config.url === '/merchant/orders'
      ? new Promise((resolve) => { release = () => resolve(ok(config, { records: [], total: 0, page: 1, size: 10 })) })
      : defaultServer(config)
    await setup()
    await vi.waitFor(() => expect(document.body.textContent).toContain('正在加载订单…'))
    expect(button('查询中…').disabled).toBe(true)
    release(); await ready()
    expect(document.body.textContent).toContain('暂无符合条件的订单')
  })

  it('网络失败显示统一错误并支持重新加载', async () => {
    server = (config) => {
      if (config.url === '/merchant/orders') throw new AxiosError('private', 'ERR_NETWORK', config)
      return defaultServer(config)
    }
    await setup(); await ready()
    expect(document.body.textContent).toContain('网络连接异常，请稍后重试')
    expect(document.body.textContent).toContain('订单暂时不可用')
    server = defaultServer
    button('重新加载').click(); await ready()
    expect(row().textContent).toContain('ORDER77')
  })

  it('摘要读取失败显示重试入口，不伪造商品数据', async () => {
    server = (config) => config.url === '/merchant/orders/77' ? fail(config, 50001, 500, 'private') : defaultServer(config)
    await setup(); await ready()
    expect(row().textContent).toContain('操作失败，请稍后重试')
    expect(row().textContent).not.toContain('草莓奶油蛋糕')
    server = defaultServer
    button('重试摘要').click()
    await vi.waitFor(() => expect(row().textContent).toContain('草莓奶油蛋糕'))
  })

  it('后端筛选字段错误就地回填且保留已填内容', async () => {
    await setup(); await ready()
    await input('#merchant-orders-user', '3')
    server = (config) => config.url === '/merchant/orders'
      ? fail(config, 40001, 400, '参数错误', { fieldErrors: { userId: ['顾客ID不可用'], _global: ['不显示'] } }) : defaultServer(config)
    await submit('.merchant-order-filters'); await ready()
    expect(document.body.textContent).toContain('顾客ID不可用')
    expect(document.body.textContent).not.toContain('不显示')
    expect(document.querySelector('#merchant-orders-user').value).toBe('3')
  })
})

describe('UI-05 商家订单操作', () => {
  it('确认弹窗聚焦原因，Tab圈定，Escape返回并恢复打开按钮焦点', async () => {
    await setup(); await ready()
    const opener = row().querySelector('[data-action="cancel"]')
    opener.focus()
    await openAction('cancel')
    await nextTick()
    const first = document.querySelector('#merchant-order-reason')
    const last = document.querySelector('[data-confirm-action]')
    expect(document.activeElement).toBe(first)
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(last)
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(first)
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick(); await nextTick()
    expect(document.querySelector('.merchant-order-confirm')).toBeNull()
    expect(document.activeElement).toBe(opener)
    expect(writes()).toHaveLength(0)
  })

  it('接单必须确认，成功刷新列表及已打开详情', async () => {
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    await openAction('accept')
    expect(writes()).toHaveLength(0)
    button('返回').click(); await nextTick()
    expect(writes()).toHaveLength(0)
    await openAction('accept')
    await submit()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-confirm')).toBeNull())
    await ready()
    expect(writes()[0].url).toBe('/merchant/orders/77/accept')
    expect(body(writes()[0])).toEqual({ expectedStatus: 7 })
    expect(lists()).toHaveLength(2)
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('待制作')
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('09:02:00')
    expect(row().querySelector('[data-action="start"]')).not.toBeNull()
    expect(ElMessage.success).toHaveBeenCalledWith('接单成功')
  })

  it('尚未提交的无效筛选草稿不阻止操作后的列表和详情刷新', async () => {
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    await input('#merchant-orders-start', '2026-12-08')
    await openAction('accept'); await submit(); await ready()
    expect(lists()).toHaveLength(2)
    expect(lists().at(-1).params).toEqual({ page: 1, size: 10 })
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('待制作')
  })

  it('拒单原因空白或超过200字不会提交，有效原因裁剪后发送', async () => {
    await setup(); await ready(); await openAction('cancel')
    expect(document.querySelector('[role="dialog"]').textContent).toContain('拒单原因')
    await input('#merchant-order-reason', '   '); await submit()
    expect(document.body.textContent).toContain('原因须为1～200个字符')
    await input('#merchant-order-reason', '理'.repeat(201)); await submit()
    expect(writes()).toHaveLength(0)
    await input('#merchant-order-reason', '  今日无法制作  '); await submit(); await ready()
    expect(body(writes()[0])).toEqual({ reason: '今日无法制作' })
    expect(row().textContent).toContain('已取消')
    expect(ElMessage.success).toHaveBeenCalledWith('拒单成功')
  })

  it.each([0, 1])('状态%s的商家取消复用同一原因确认接口', async (status) => {
    setStatus(orders[0], status)
    await setup(); await ready(); await openAction('cancel')
    expect(document.querySelector('[role="dialog"]').textContent).toContain('取消原因')
    await input('#merchant-order-reason', '无法履约'); await submit(); await ready()
    expect(writes()[0].url).toBe('/merchant/orders/77/cancel')
    expect(body(writes()[0])).toEqual({ reason: '无法履约' })
    expect(row().textContent).toContain('已取消')
  })

  it.each([
    { current: 1, type: 1, action: 'start', next: 5, label: '开始制作' },
    { current: 5, type: 1, action: 'dispatch', next: 2, label: '确认配送' },
    { current: 2, type: 1, action: 'complete', next: 3, label: '确认送达' },
    { current: 5, type: 2, action: 'ready', next: 6, label: '准备自提' },
  ])('$label提交expectedStatus并刷新后端结果', async ({ current, type, action, next, label }) => {
    orders[0].orderType = type
    setStatus(orders[0], current)
    await setup(); await ready(); await openAction(action)
    expect(writes()).toHaveLength(0)
    expect(document.querySelector('#merchant-order-action-title').textContent).toBe(label)
    await submit(); await ready()
    expect(writes()[0]).toMatchObject({ method: 'patch', url: '/merchant/orders/77/status' })
    expect(body(writes()[0])).toEqual({ expectedStatus: current, status: next })
    expect(row().textContent).toContain(statusNames[next])
  })

  it('自提必须核对订单号和电话，两项匹配后才允许完成', async () => {
    orders[0].orderType = 2
    orders[0].address = null
    setStatus(orders[0], 6)
    await setup(); await ready(); await openAction('complete')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(true)
    await submit()
    expect(writes()).toHaveLength(0)
    expect(document.body.textContent).toContain('订单号核验不通过')
    expect(document.body.textContent).toContain('顾客电话核验不通过')
    await input('#merchant-pickup-no', 'ORDER77')
    await input('#merchant-pickup-phone', '13800138000')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(true)
    await submit()
    expect(writes()).toHaveLength(0)
    await input('#merchant-pickup-phone', '13800138002')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(false)
    expect(document.body.textContent).toContain('订单号与顾客电话核验通过')
    await submit(); await ready()
    expect(body(writes()[0])).toEqual({ expectedStatus: 6, status: 3 })
    expect(row().textContent).toContain('已完成')
  })

  it('写操作未完成时禁止重复提交和关闭确认', async () => {
    let release
    server = (config) => config.url.endsWith('/accept')
      ? new Promise((resolve) => { release = () => resolve(defaultServer(config)) }) : defaultServer(config)
    await setup(); await ready(); await openAction('accept')
    await submit(); await submit()
    await vi.waitFor(() => expect(writes()).toHaveLength(1))
    expect(button('返回').disabled).toBe(true)
    expect(document.querySelector('[data-confirm-action]').textContent).toBe('正在提交…')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(true)
    expect(row().querySelector('[data-action="accept"]').disabled).toBe(true)
    document.querySelector('.merchant-order-confirm').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(document.querySelector('.merchant-order-confirm')).not.toBeNull()
    release(); await ready()
    expect(writes()).toHaveLength(1)
  })

  it('409冲突提示保留，刷新列表和详情后不能继续过时动作', async () => {
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    server = (config) => {
      if (config.url.endsWith('/accept')) {
        setStatus(orders[0], 5)
        return fail(config, 40906, 409, '订单状态已变化')
      }
      return defaultServer(config)
    }
    await openAction('accept'); await submit(); await ready()
    expect(document.body.textContent).toContain('订单状态已变化')
    expect(document.querySelector('.merchant-order-confirm')).toBeNull()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('制作中')
    expect(row().querySelector('[data-action="accept"]')).toBeNull()
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it('500失败保留已填原因便于重试，字段错误按既有契约显示', async () => {
    await setup(); await ready(); await openAction('cancel')
    await input('#merchant-order-reason', '保留的拒单原因')
    server = (config) => config.url.endsWith('/cancel') ? fail(config, 50001, 500, 'private') : defaultServer(config)
    await submit(); await ready()
    expect(document.querySelector('.merchant-order-confirm')).not.toBeNull()
    expect(document.querySelector('#merchant-order-reason').value).toBe('保留的拒单原因')
    expect(document.body.textContent).toContain('操作失败，请稍后重试')
    expect(ElMessage.success).not.toHaveBeenCalled()
    server = (config) => config.url.endsWith('/cancel') ? fail(config, 40001, 400, '参数错误', { fieldErrors: { reason: ['原因需要补充'], _global: ['不显示'] } }) : defaultServer(config)
    await submit(); await ready()
    expect(document.body.textContent).toContain('原因需要补充')
    expect(document.body.textContent).not.toContain('不显示')
    server = defaultServer
    await submit(); await ready()
    expect(row().textContent).toContain('已取消')
  })

  it.each([0, 7, 1])('状态%s库存回补溢出时保留订单和详情、解除加载并允许重试', async (status) => {
    setStatus(orders[0], status)
    const original = structuredClone(orders[0])
    const message = '库存回补超出系统允许范围，本次取消未执行，订单及库存均未发生变化，请核实实际库存后重新尝试。'
    let rejectRequest
    await setup(); await ready()
    row().querySelector('[data-action="detail"]').click()
    await vi.waitFor(() => expect(document.querySelector('.merchant-order-detail')).not.toBeNull())
    const detailBefore = document.querySelector('.merchant-order-detail').textContent
    server = (config) => config.url.endsWith('/cancel')
      ? new Promise((resolve, reject) => {
        rejectRequest = () => reject(new AxiosError('private', 'ERR_BAD_RESPONSE', config, null, {
          data: { code: 50001, msg: message, data: { requestId: 'c8ea84da-63bf-4797-ad75-dfb2c610c41c' } }, status: 500, headers: {}, config,
        }))
      }) : defaultServer(config)
    await openAction('cancel')
    await input('#merchant-order-reason', '核实后仍需取消')
    await submit(); await submit()
    await vi.waitFor(() => expect(writes()).toHaveLength(1))
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(true)
    expect(row().querySelector('[data-action="cancel"]').disabled).toBe(true)
    expect(ElMessage.success).not.toHaveBeenCalled()
    rejectRequest(); await ready()
    expect(document.querySelector('.merchant-order-confirm').textContent).toContain(message)
    expect(document.querySelector('#merchant-order-reason').value).toBe('核实后仍需取消')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(false)
    expect(button('返回').disabled).toBe(false)
    expect(row().textContent).toContain(statusNames[status])
    expect(row().textContent).not.toContain('已取消')
    expect(document.querySelector('.merchant-order-detail').textContent).toBe(detailBefore)
    expect(orders[0]).toEqual(original)
    expect(lists()).toHaveLength(2)
    expect(requests.filter((config) => config.url === '/merchant/orders/77')).toHaveLength(3)
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(ElMessage.error).toHaveBeenCalledExactlyOnceWith(message)

    server = defaultServer
    await submit(); await ready()
    expect(writes()).toHaveLength(2)
    expect(document.querySelector('.merchant-order-confirm')).toBeNull()
    expect(row().textContent).toContain('已取消')
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('核实后仍需取消')
    expect(ElMessage.success).toHaveBeenCalledExactlyOnceWith(status === 7 ? '拒单成功' : '取消订单成功')
  })
})

describe('UI-05 商家路由权限', () => {
  it('修改URL merchantId等归属参数不会切换店铺或进入列表请求', async () => {
    await setup({ destination: '/merchant/orders?merchantId=999&userId=888&status=3' }); await ready()
    expect(lists()[0].params).toEqual({ page: 1, size: 10 })
    expect(row().textContent).toContain('ORDER77')
    expect(row().textContent).toContain('顾客ID 3')
    expect(document.querySelector('input[name="merchantId"]')).toBeNull()
    expect(requests.filter((config) => config.url.includes('/merchant/orders')).every((config) => !Object.hasOwn(config.params || {}, 'merchantId'))).toBe(true)
  })

  it('后端拒绝操作权限时保留原订单、不发成功提示且不伪造本地状态', async () => {
    await setup(); await ready(); await openAction('accept')
    server = (config) => config.url.endsWith('/accept') ? fail(config, 40302, 403, '无权限操作') : defaultServer(config)
    await submit(); await ready()
    expect(writes()).toHaveLength(1)
    expect(document.body.textContent).toContain('无权限操作')
    expect(row().textContent).toContain('待接单')
    expect(document.querySelector('[data-confirm-action]').disabled).toBe(false)
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it('未登录进入登录页并保留目标地址，不发送订单请求', async () => {
    await setup({ authenticated: false })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/merchant/orders')
    expect(requests).toHaveLength(0)
  })
  it.each(['ADMIN', 'CUSTOMER'])('%s无法进入商家订单页', async (serverRole) => {
    await setup({ serverRole })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问商家中心')
    expect(requests.map((config) => config.url)).toEqual(['/users/me'])
  })
})
