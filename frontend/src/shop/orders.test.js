import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import { useCartStore } from '../stores/cart.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const customer = {
  id: '3', username: '13800138002', nickname: '小顾', phone: '13800138002', role: 'CUSTOMER', status: 1,
}
const product = {
  id: '21', merchantId: '5', merchantName: '甜甜蛋糕店', categoryId: '9', categoryName: '生日蛋糕',
  name: '草莓奶油蛋糕', spec: '6寸', price: '128.00', stock: 10, image: '', description: '', status: 1,
}
const order = {
  id: '77', orderNo: 'ORDER77', merchantId: '5', merchantName: '甜甜蛋糕店', orderType: 1, status: 0,
  statusName: '待付款', totalAmount: '256.00', receiver: '小顾', phone: '13800138002',
  createTime: '2026-12-06T13:00:00.000+08:00', expireTime: '2099-12-06T13:30:00.000+08:00',
  payTime: null, acceptTime: null, completeTime: null, cancelTime: null, allowedActions: ['pay', 'cancel'],
  address: '测试路1号', remark: null, startTime: null, deliveryTime: null, readyTime: null,
  cancelReason: null, updateTime: '2026-12-06T13:00:00.000+08:00',
  items: [{ id: '1', productId: '21', productName: '草莓奶油蛋糕', productSpec: '6寸', price: '128.00', quantity: 2, subtotal: '256.00' }],
}

let app, router, pinia, requests, server, successMessage, errorMessage

function ok(config, data, status = 200) {
  return { data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {}, config }
}
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('private internal detail', 'ERR_BAD_RESPONSE', config, null, {
    data: { code, msg, data }, status, headers: {}, config,
  })
}
function page(records, total = records.length) { return { records, total, page: 1, size: 10 } }
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, customer)
  if (config.url === '/orders' && config.method === 'get') return ok(config, page([]))
  if (config.url === '/orders' && config.method === 'post') return ok(config, order, 201)
  if (config.url === '/orders/1') return ok(config, { ...order, id: '1' })
  if (config.url === '/orders/1/payment') return ok(config, { ...order, id: '1', status: 7, statusName: '待接单', allowedActions: [] })
  return ok(config, null)
}
async function setup(path, { authenticated = true, cartItems = 0, orderType = 1 } = {}) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  router = application.router
  pinia = application.pinia
  if (authenticated) {
    const store = useAuthStore(pinia)
    store.saveLogin({ token: 'customer-token', tokenType: 'Bearer',
      expiresAt: '2026-12-31T18:00:00.000+08:00', user: customer })
  }
  if (cartItems > 0) useCartStore(pinia).add(product, cartItems)
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
  if (orderType === 2) {
    const pickup = document.querySelector('input[type="radio"][value="2"]')
    pickup.checked = true
    pickup.dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
  }
}
async function ready(text) { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function button(text) {
  const found = Array.from(document.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, `button: ${text}`).toBeTruthy()
  return found
}
async function input(selector, value) {
  const field = document.querySelector(selector)
  expect(field, selector).toBeTruthy()
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}
async function submit() {
  const form = document.querySelector('.checkout-card form, form.checkout-card')
  expect(form).toBeTruthy()
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await nextTick()
}
async function choose(selector, value) {
  const field = document.querySelector(selector)
  expect(field, selector).toBeTruthy()
  field.value = value
  field.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
}

beforeEach(() => {
  requests = []
  server = defaultServer
  successMessage = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  errorMessage = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('UI-09 确认订单页', () => {
  it('显示选购商品并提交后端计价的下单请求', async () => {
    await setup('/checkout', { cartItems: 2 })
    await ready('确认订单')
    expect(document.body.textContent).toContain('草莓奶油蛋糕')
    expect(document.body.textContent).toContain('¥256.00')
    expect(document.querySelector('#checkout-receiver').value).toBe('小顾')
    await input('#checkout-phone', '13800138002')
    await input('#checkout-address', '测试路1号')
    await submit()

    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/orders/mine'))
    const created = requests.find((item) => item.url === '/orders' && item.method === 'post')
    expect(created).toBeTruthy()
    const body = JSON.parse(created.data)
    expect(body).toMatchObject({
      merchantId: '5', orderType: 1, receiver: '小顾', phone: '13800138002',
      address: '测试路1号', items: [{ productId: '21', quantity: 2 }],
    })
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(successMessage).toHaveBeenCalledWith('订单已提交，请完成模拟支付')
  })

  it('自提隐藏地址；网络失败重试复用同一请求号，服务端处理中重试也不换号', async () => {
    let attempts = 0
    server = (config) => {
      if (config.url === '/orders' && config.method === 'post') {
        attempts += 1
        return fail(config, 40912, 409, null, '请求处理中，请稍后重试')
      }
      return defaultServer(config)
    }
    await setup('/checkout', { cartItems: 1, orderType: 2 })
    expect(document.querySelector('#checkout-address')).toBeNull()
    await input('#checkout-receiver', '自提人')
    await input('#checkout-phone', '13900139000')
    await submit()
    await vi.waitFor(() => expect(attempts).toBe(1))
    await vi.waitFor(() => expect(document.querySelector('.checkout-submit').disabled).toBe(false))
    await submit()
    await vi.waitFor(() => expect(attempts).toBe(2))
    const bodies = requests.filter((item) => item.url === '/orders' && item.method === 'post')
      .map((item) => JSON.parse(item.data))
    expect(bodies[0].address).toBeNull()
    expect(bodies[1].requestId).toBe(bodies[0].requestId)
    expect(errorMessage).toHaveBeenCalled()
  })

  it('空选购显示提示而不发请求', async () => {
    await setup('/checkout', { cartItems: 0 })
    await ready('还没有选购商品')
    expect(requests.filter((item) => item.url === '/orders')).toHaveLength(0)
  })
})

describe('UI-03 我的订单页', () => {
  it('按 allowedActions 显示支付/取消，并携带查询条件', async () => {
    let paid = false
    server = (config) => {
      const current = { ...order, id: '1' }
      if (config.url === '/orders' && config.method === 'get') {
        return ok(config, page([paid ? { ...current, status: 7, statusName: '待接单', allowedActions: [] } : current]))
      }
      if (config.url === '/orders/1/payment') {
        paid = true
        return ok(config, { ...current, status: 7, statusName: '待接单', allowedActions: [] })
      }
      if (config.url === '/orders/1') return ok(config, paid ? { ...current, status: 7, statusName: '待接单', allowedActions: [] } : current)
      return defaultServer(config)
    }
    await setup('/orders/mine')
    await ready('ORDER77')
    expect(document.body.textContent).toContain('待付款')
    await choose('#orders-status', '0')
    document.querySelector('.orders-filter').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders')).toHaveLength(2))
    expect(requests.filter((item) => item.url === '/orders' && item.method === 'get').at(-1).params).toEqual({ page: 1, size: 10, status: '0' })

    button('模拟支付').click()
    await ready('模拟支付，不发生真实扣款')
    button('确认模拟支付').click()
    await vi.waitFor(() => expect(requests.some((item) => item.url === '/orders/1/payment')).toBe(true))
    expect(JSON.parse(requests.find((item) => item.url === '/orders/1/payment').data)).toEqual({ result: 'success' })
    await ready('待接单')
  })

  it('未登录访问我的订单跳转登录并保留 redirect', async () => {
    await setup('/orders/mine', { authenticated: false })
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.redirect).toBe('/orders/mine')
  })

  it('非顾客角色被拒绝', async () => {
    server = (config) => config.url === '/users/me'
      ? ok(config, { ...customer, id: '2', role: 'MERCHANT', merchantId: '5' })
      : defaultServer(config)
    await setup('/orders/mine')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(router.currentRoute.value.query.notice).toBe('customer-forbidden')
  })
})
