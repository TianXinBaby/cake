import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const customer = {
  id: '3', username: '13800138002', nickname: '小顾', phone: '13800138002', role: 'CUSTOMER', status: 1,
}

function freshOrder(overrides = {}) {
  return {
    id: '77', orderNo: 'ORDER77', merchantId: '5', merchantName: '实时联调店', orderType: 1,
    status: 0, statusName: '待付款', totalAmount: '256.00', receiver: '小顾', phone: '13800138002',
    createTime: '2026-12-11T13:00:00.000+08:00', expireTime: '2099-12-11T13:30:00.000+08:00',
    payTime: null, acceptTime: null, completeTime: null, cancelTime: null, allowedActions: ['pay', 'cancel'],
    address: '实时联调配送地址', remark: null, startTime: null, deliveryTime: null, readyTime: null,
    cancelReason: null, updateTime: '2026-12-11T13:00:00.000+08:00',
    items: [{ id: '1', productId: '21', productName: '实时联调6寸蛋糕', productSpec: '6寸', price: '128.00', quantity: 2, subtotal: '256.00' }],
    ...overrides,
  }
}

let app, router, pinia, requests, server, records, totalOverride, adapterActive, adapterMax
let successSpy, errorSpy

function ok(config, data, status = 200) {
  return { data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {}, config }
}
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('private internal detail', 'ERR_BAD_RESPONSE', config, null, {
    data: { code, msg, data }, status, headers: {}, config,
  })
}
function page(list, total = list.length) { return { records: list, total, page: 1, size: 10 } }

function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, customer)
  if (config.url === '/orders' && config.method === 'get') return ok(config, page(records, totalOverride ?? records.length))
  if (config.url === '/orders' && config.method === 'post') return ok(config, records[0] ?? freshOrder(), 201)
  if (/^\/orders\/\d+\/payment$/.test(config.url)) return ok(config, records[0] ?? freshOrder())
  if (/^\/orders\/\d+\/cancel$/.test(config.url)) return ok(config, records[0] ?? freshOrder())
  if (/^\/orders\/\d+$/.test(config.url)) {
    const id = config.url.split('/').at(-1)
    const found = records.find((order) => String(order.id) === id)
    return ok(config, found || freshOrder({ id }))
  }
  return ok(config, null)
}

function deferred() {
  let resolve, reject
  const promise = new Promise((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}
async function flush(times = 40) { for (let index = 0; index < times; index += 1) { await Promise.resolve(); await nextTick() } }
async function advance(ms, times = 48) { await vi.advanceTimersByTimeAsync(ms); await flush(times) }
async function ready(text) {
  for (let index = 0; index < 80; index += 1) {
    if (document.body.textContent.includes(text)) return
    await flush(2)
  }
  for (let index = 0; index < 800; index += 1) {
    if (document.body.textContent.includes(text)) return
    await vi.advanceTimersByTimeAsync(1)
    await flush(1)
  }
  expect(document.body.textContent, `等待文本：${text}`).toContain(text)
}
async function setup(path = '/orders/mine') {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  router = application.router
  pinia = application.pinia
  useAuthStore(pinia).saveLogin({ token: 'customer-token', tokenType: 'Bearer', user: customer })
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await flush()
}
function button(text, scope = document) {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, `button: ${text}`).toBeTruthy()
  return found
}
function listRequests() { return requests.filter((item) => item.url === '/orders' && item.method === 'get') }
function detailRequests(id = '77') { return requests.filter((item) => item.url === `/orders/${id}`) }
function card(id = '77') { return document.querySelector(`article.order-card[data-order-id="${id}"]`) }
function statusOf(id = '77') { return card(id)?.querySelector('[data-order-status]')?.getAttribute('data-order-status') }
function noticesFor(id = '77') { return Array.from(document.querySelectorAll(`[data-order-notice="${id}"]`)) }
async function change(selector, value) {
  const field = document.querySelector(selector)
  expect(field, selector).toBeTruthy()
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
}
function setVisibility(value) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  requests = []
  records = [freshOrder()]
  totalOverride = undefined
  server = defaultServer
  adapterActive = 0
  adapterMax = 0
  successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  errorSpy = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => {
    requests.push(config)
    adapterActive += 1
    adapterMax = Math.max(adapterMax, adapterActive)
    try { return await server(config) } finally { adapterActive -= 1 }
  }
  vi.useFakeTimers()
})

afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
  delete document.visibilityState
  vi.useRealTimers()
})

describe('Phase 13 补充：我的订单自动刷新与状态提醒', () => {
  it('1. 首次进入以历史订单为基线：已有状态不误报为状态变化', async () => {
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
    await setup()
    await ready('ORDER77')
    expect(document.body.textContent).toContain('待接单')
    expect(noticesFor()).toHaveLength(0)
    await advance(3000)
    await advance(3000)
    expect(noticesFor()).toHaveLength(0)
    expect(document.querySelector('[data-order-notice]')).toBeNull()
  })

  it('2. 每 3 秒自动刷新一次，未到周期不额外请求', async () => {
    await setup()
    await ready('ORDER77')
    expect(listRequests()).toHaveLength(1)
    await advance(2999)
    expect(listRequests()).toHaveLength(1)
    await advance(1)
    expect(listRequests()).toHaveLength(2)
    await advance(3000)
    expect(listRequests()).toHaveLength(3)
    expect(document.querySelector('[data-last-updated]').textContent).toContain('最近刷新：')
  })

  it('3. 商家接单后顾客自动看到待制作并只提醒一次（使用后端 statusName）', async () => {
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [], payTime: '2026-12-11T13:10:00+08:00' })]
    await setup()
    await ready('待接单')
    records = [freshOrder({
      status: 1, statusName: '待制作', allowedActions: [], payTime: '2026-12-11T13:10:00+08:00',
      acceptTime: '2026-12-11T13:11:00+08:00',
    })]
    await advance(3000)
    await ready('待制作')
    expect(statusOf()).toBe('1')
    expect(card().querySelector('[data-status-name]').getAttribute('data-status-name')).toBe('待制作')
    const notices = noticesFor()
    expect(notices).toHaveLength(1)
    expect(notices[0].textContent).toContain('待制作')
    expect(notices[0].textContent).toContain('商家已接单')
    expect(notices[0].textContent).toContain('ORDER77')
    expect(requests.some((item) => item.method === 'post')).toBe(false)
  })

  it('4. 制作状态更新：商家开始制作后顾客自动看到制作中', async () => {
    records = [freshOrder({ status: 1, statusName: '待制作', allowedActions: [] })]
    await setup()
    await ready('待制作')
    records = [freshOrder({ status: 5, statusName: '制作中', allowedActions: [] })]
    await advance(3000)
    await ready('制作中')
    expect(statusOf()).toBe('5')
    expect(noticesFor()[0].textContent).toContain('制作中')
    expect(noticesFor()[0].textContent).toContain('商家开始制作')
  })

  it('5. 配送与自提状态分别自动更新', async () => {
    records = [
      freshOrder({ status: 1, statusName: '待制作', allowedActions: [] }),
      freshOrder({ id: '78', orderNo: 'ORDER78', orderType: 2, status: 1, statusName: '待制作', allowedActions: [] }),
    ]
    await setup()
    await ready('ORDER78')
    records = [
      freshOrder({ status: 2, statusName: '配送中', allowedActions: [] }),
      freshOrder({ id: '78', orderNo: 'ORDER78', orderType: 2, status: 6, statusName: '待自提', allowedActions: [] }),
    ]
    await advance(3000)
    await ready('配送中')
    await ready('待自提')
    expect(statusOf('77')).toBe('2')
    expect(statusOf('78')).toBe('6')
    expect(noticesFor('77')[0].textContent).toContain('配送中')
    expect(noticesFor('77')[0].textContent).toContain('订单开始配送')
    expect(noticesFor('78')[0].textContent).toContain('待自提')
    expect(noticesFor('78')[0].textContent).toContain('商品已备妥')
  })

  it('6. 订单完成状态自动更新', async () => {
    records = [freshOrder({ status: 2, statusName: '配送中', allowedActions: [] })]
    await setup()
    await ready('配送中')
    records = [freshOrder({ status: 3, statusName: '已完成', allowedActions: [] })]
    await advance(3000)
    await ready('已完成')
    expect(statusOf()).toBe('3')
    expect(noticesFor()[0].textContent).toContain('订单已完成')
  })

  it('7. 订单取消/拒绝状态自动更新且只提醒一次', async () => {
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
    await setup()
    await ready('待接单')
    records = [freshOrder({ status: 4, statusName: '已取消', allowedActions: [], cancelTime: '2026-12-11T13:20:00+08:00', cancelReason: '商家拒单' })]
    await advance(3000)
    await ready('已取消')
    expect(statusOf()).toBe('4')
    expect(noticesFor()[0].textContent).toContain('已取消')
    expect(noticesFor()[0].textContent).toContain('订单已取消或被拒绝')
  })

  it('8. 同一笔订单的同一次状态变化只提醒一次', async () => {
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
    await setup()
    await ready('待接单')
    records = [freshOrder({ status: 1, statusName: '待制作', allowedActions: [] })]
    await advance(3000)
    await ready('待制作')
    expect(noticesFor()).toHaveLength(1)
    await advance(3000)
    await advance(3000)
    await advance(3000)
    expect(noticesFor()).toHaveLength(1)
  })

  it('9. 页面隐藏时暂停轮询，行内状态提示已暂停', async () => {
    await setup()
    await ready('ORDER77')
    const before = listRequests().length
    setVisibility('hidden')
    await flush(4)
    expect(document.querySelector('[data-refresh-status]').textContent).toContain('自动刷新已暂停')
    await advance(9000)
    expect(listRequests()).toHaveLength(before)
  })

  it('10. 页面恢复可见时立即刷新（不等下一个 3 秒周期）', async () => {
    await setup()
    await ready('ORDER77')
    await advance(3000)
    const before = listRequests().length
    setVisibility('hidden')
    await flush(4)
    setVisibility('visible')
    await vi.advanceTimersByTimeAsync(0)
    await flush(6)
    expect(listRequests().length).toBeGreaterThan(before)
    expect(document.querySelector('[data-refresh-status]').textContent).toContain('自动刷新中')
  })

  it('11. 请求竞争保护：旧轮询响应不能覆盖新查询，轮询不重叠', async () => {
    await setup()
    await ready('ORDER77')
    const stale = deferred()
    server = (config) => {
      if (config.url === '/orders' && config.method === 'get') {
        if (config.params?.status === '0') return ok(config, page([freshOrder({ id: '78', orderNo: 'NEW-ORDER' })]))
        return stale.promise.then(() => ok(config, page([freshOrder({ id: '79', orderNo: 'OLD-ORDER' })])))
      }
      if (config.url === '/users/me') return ok(config, customer)
      if (/^\/orders\/\d+$/.test(config.url)) {
        const id = config.url.split('/').at(-1)
        return ok(config, freshOrder({ id, orderNo: id === '78' ? 'NEW-ORDER' : 'OLD-ORDER' }))
      }
      return ok(config, null)
    }
    const before = listRequests().length
    await advance(3000)
    expect(listRequests()).toHaveLength(before + 1)
    // 轮询请求在途时，再跨越多个周期也不能产生重叠的第二个轮询请求。
    await advance(6000)
    expect(listRequests()).toHaveLength(before + 1)
    await change('#orders-status', '0')
    document.querySelector('.orders-filter').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await ready('NEW-ORDER')
    stale.resolve()
    await flush(10)
    expect(document.body.textContent).toContain('NEW-ORDER')
    expect(document.body.textContent).not.toContain('OLD-ORDER')
  })

  it('12. 网络失败只显示一个行内提示，恢复后继续轮询且不重复弹窗', async () => {
    await setup()
    await ready('ORDER77')
    let failures = 1
    server = (config) => {
      if (config.url === '/orders' && config.method === 'get' && failures > 0) {
        failures -= 1
        throw new AxiosError('network down', 'ERR_NETWORK', config)
      }
      return defaultServer(config)
    }
    await advance(3000)
    await ready('自动刷新失败')
    const errorLine = document.querySelector('[data-refresh-error]')
    expect(errorLine).toBeTruthy()
    expect(errorLine.textContent).toContain('网络连接异常')
    expect(errorSpy).not.toHaveBeenCalled()
    await advance(3000)
    expect(document.querySelector('[data-refresh-error]')).toBeNull()
    const refreshed = document.querySelector('[data-last-updated]').textContent
    await advance(3000)
    expect(document.querySelector('[data-last-updated]').textContent).not.toBe('')
    expect(refreshed).toContain('最近刷新：')
  })

  it('13. 自动刷新不重置分页与筛选，也不覆盖未提交的筛选草稿', async () => {
    totalOverride = 12
    await setup()
    await ready('ORDER77')
    await change('#orders-status', '0')
    document.querySelector('.orders-filter').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await ready('共 12 条')
    for (let index = 0; index < 40 && document.querySelector('.order-list').getAttribute('aria-busy') === 'true'; index += 1) { await vi.advanceTimersByTimeAsync(0); await flush(2) }
    button('下一页').click()
    await flush(6)
    await ready('第 2 页')
    await change('#orders-no', 'DRAFT-ONLY')
    const countBefore = listRequests().length
    await advance(3000)
    const last = listRequests().at(-1)
    expect(last.params).toMatchObject({ page: 2, size: 10, status: '0' })
    expect(document.querySelector('#orders-status').value).toBe('0')
    expect(document.querySelector('#orders-no').value).toBe('DRAFT-ONLY')
    expect(listRequests().length).toBe(countBefore + 1)
    expect(document.body.textContent).toContain('第 2 页')
  })

  it('14. 打开的订单详情自动刷新且保持打开，生命周期时间线自动更新', async () => {
    records = [freshOrder({ status: 1, statusName: '待制作', allowedActions: [] })]
    await setup()
    await ready('待制作')
    button('查看明细').click()
    await ready('后端金额合计 ¥256.00')
    expect(document.querySelector('.order-detail')).toBeTruthy()
    records = [freshOrder({
      status: 2, statusName: '配送中', allowedActions: [],
      startTime: '2026-12-11T13:15:00+08:00', deliveryTime: '2026-12-11T13:20:00+08:00',
    })]
    await advance(3000)
    await ready('配送中')
    expect(document.querySelector('.order-detail')).toBeTruthy()
    expect(statusOf()).toBe('2')
    const timeline = document.querySelector('.order-detail .cake-timeline')
    expect(timeline.textContent).toContain('开始配送')
    expect(timeline.textContent).toContain('2026/12/11 13:20:00')
  })

  it('15. 退出登录后清理定时器并停止订单轮询', async () => {
    await setup()
    await ready('ORDER77')
    const before = listRequests().length
    useAuthStore(pinia).clearAuthentication()
    await flush(8)
    await advance(9000)
    expect(listRequests()).toHaveLength(before)
  })

  it('16. 40908 超时：不重试支付，刷新为服务器取消状态', async () => {
    records = [freshOrder({ status: 0, statusName: '待付款', allowedActions: ['pay', 'cancel'] })]
    server = (config) => {
      if (/^\/orders\/\d+\/payment$/.test(config.url)) {
        records = [freshOrder({
          status: 4, statusName: '已取消', allowedActions: [], cancelTime: '2026-12-11T13:31:00+08:00',
          cancelReason: 'UNPAID_TIMEOUT', payTime: null,
        })]
        return fail(config, 40908, 409, null, '订单已超时，系统已取消订单')
      }
      return defaultServer(config)
    }
    await setup()
    await ready('ORDER77')
    button('模拟支付').click()
    await ready('确认模拟支付')
    button('确认模拟支付').click()
    await ready('订单已超时')
    await advance(3000)
    await ready('已取消')
    expect(statusOf()).toBe('4')
    expect(requests.filter((item) => item.url.endsWith('/payment')).length).toBe(1)
    expect(card().textContent).not.toContain('模拟支付')
    expect(card().textContent).not.toContain('取消订单')
    await advance(6000)
    expect(requests.filter((item) => item.url.endsWith('/payment')).length).toBe(1)
  })

  it('17. allowedActions 由服务器决定，不推断支付或取消权限', async () => {
    records = [freshOrder({ allowedActions: [] })]
    await setup()
    await ready('ORDER77')
    expect(card().textContent).not.toContain('模拟支付')
    expect(card().textContent).not.toContain('取消订单')
    records = [freshOrder({ status: 0, statusName: '待付款', allowedActions: ['cancel'] })]
    await advance(3000)
    await ready('取消订单')
    expect(card().textContent).not.toContain('模拟支付')
    expect(card().textContent).toContain('取消订单')
  })

  it('18. 请求边界：查询只使用本人参数，不发送 customerId/userId，非本人订单错误安全展示', async () => {
    await setup()
    await ready('ORDER77')
    for (const request of listRequests()) {
      expect(request.params ?? {}).not.toHaveProperty('userId')
      expect(request.params ?? {}).not.toHaveProperty('customerId')
    }
    server = (config) => /^\/orders\/\d+$/.test(config.url)
      ? fail(config, 40402, 404, null, '订单不存在')
      : defaultServer(config)
    button('查看明细').click()
    await ready('订单不存在')
    expect(document.body.textContent).not.toContain('OTHER-SECRET-CUSTOMER')
  })

  it('19. 自动刷新不覆盖用户正在填写的取消原因，状态变化也不关闭确认弹窗', async () => {
    records = [freshOrder({ allowedActions: ['cancel'] })]
    await setup()
    await ready('ORDER77')
    button('取消订单').click()
    await ready('确认取消')
    const textarea = document.querySelector('#customer-cancel-reason')
    textarea.value = '行程发生变化，取消订单'
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
    await advance(3000)
    expect(document.querySelector('#customer-cancel-reason')).toBeTruthy()
    expect(document.querySelector('#customer-cancel-reason').value).toBe('行程发生变化，取消订单')
    expect(document.querySelector('[role="dialog"]')).toBeTruthy()
    button('保留订单').click()
    await flush(4)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('20. 支付/取消操作期间由忙碌门禁暂停轮询，写结果不被旧状态覆盖', async () => {
    const pending = deferred()
    records = [freshOrder({ status: 0, statusName: '待付款', allowedActions: ['pay', 'cancel'] })]
    server = (config) => {
      if (/^\/orders\/\d+\/payment$/.test(config.url)) {
        return pending.promise.then(() => {
          records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
          return ok(config, records[0])
        })
      }
      return defaultServer(config)
    }
    await setup()
    await ready('ORDER77')
    const before = listRequests().length
    button('模拟支付').click()
    await ready('确认模拟支付')
    button('确认模拟支付').click()
    await flush(6)
    await advance(3000)
    expect(listRequests()).toHaveLength(before)
    pending.resolve()
    await ready('待接单')
    await advance(3000)
    expect(statusOf()).toBe('7')
    expect(requests.filter((item) => item.url.endsWith('/payment')).length).toBe(1)
    expect(successSpy).toHaveBeenCalledWith('模拟支付成功，等待商家接单')
  })

  it('21. 本次提交订单（?created=）进入列表后，后续状态更新仍只提醒一次', async () => {
    records = [freshOrder({ status: 7, statusName: '待接单', allowedActions: [] })]
    await setup('/orders/mine?created=77')
    await ready('ORDER77')
    records = [freshOrder({ status: 1, statusName: '待制作', allowedActions: [] })]
    await advance(3000)
    await ready('待制作')
    expect(statusOf()).toBe('1')
    expect(noticesFor()).toHaveLength(1)
    expect(noticesFor()[0].textContent).toContain('商家已接单')
    records = [freshOrder({ status: 5, statusName: '制作中', allowedActions: [] })]
    await advance(3000)
    await ready('制作中')
    expect(noticesFor()).toHaveLength(2)
    expect(noticesFor().some((item) => item.textContent.includes('商家开始制作'))).toBe(true)
  })
})


