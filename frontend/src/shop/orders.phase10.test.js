import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import { useCartStore } from '../stores/cart.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const huge = '18446744073709551615'
const customer = { id: '3', username: '13800138002', nickname: '小顾', phone: '13800138002', role: 'CUSTOMER', status: 1 }
const product = { id: '21', merchantId: '5', merchantName: '当前蛋糕店', name: '当前商品名', spec: '6寸', price: '128.00', stock: 10, image: '', status: 1 }
function freshOrder(overrides = {}) {
  return { id: '77', orderNo: 'ORDER77', merchantId: '5', merchantName: '下单时的旧店名', orderType: 1, status: 0, statusName: '待付款',
    totalAmount: '256.00', receiver: '小顾', phone: '13800138002', createTime: '2026-12-06T13:00:00.000+08:00',
    expireTime: new Date(Date.now() + 1800000).toISOString(), payTime: null, acceptTime: null, completeTime: null, cancelTime: null,
    allowedActions: ['pay', 'cancel'], address: '旧地址1号', remark: '历史订单备注', startTime: null, deliveryTime: null, readyTime: null,
    cancelReason: null, updateTime: '2026-12-06T13:00:00.000+08:00',
    items: [{ id: '1', productId: '21', productName: '下单时的商品名', productSpec: '旧6寸规格', price: '128.00', quantity: 2, subtotal: '256.00' }], ...overrides }
}
let app, router, pinia, requests, server, current
function ok(config, data, status = 200) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {}, config } }
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('internal detail', 'ERR_BAD_RESPONSE', config, null, { data: { code, msg, data }, status, headers: {}, config })
}
function page(records, total = records.length) { return { records, total, page: 1, size: 10 } }
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, customer)
  if (config.url === '/orders' && config.method === 'get') return ok(config, page([current]))
  if (config.url === '/orders' && config.method === 'post') return ok(config, current, 201)
  if (/^\/orders\/\d+$/.test(config.url)) return ok(config, current)
  if (config.url === '/products/22') return ok(config, { ...product, id: '22', merchantId: '6' })
  if (config.url.startsWith('/products/')) return ok(config, product)
  if (config.url.startsWith('/merchants/')) return ok(config, { id: config.url.split('/').at(-1), name: config.url === '/merchants/5' ? product.merchantName : '新店铺', status: 1 })
  if (config.url === '/categories') return ok(config, [])
  if (config.url === '/products' || config.url === '/merchants') return ok(config, page([]))
  return ok(config, null)
}
async function setup(path, { authenticated = true, cartItems = 0 } = {}) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; pinia = application.pinia
  if (authenticated) useAuthStore(pinia).saveLogin({ token: 'customer-token', tokenType: 'Bearer', user: customer })
  if (cartItems) useCartStore(pinia).add(product, cartItems)
  await router.isReady(); await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'; app.mount('#app'); await nextTick()
}
async function ready(text) { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function button(text) {
  const found = Array.from(document.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, text).toBeTruthy(); return found
}
async function input(selector, value, event = 'input') {
  const field = document.querySelector(selector); expect(field, selector).toBeTruthy()
  field.value = value; field.dispatchEvent(new Event(event, { bubbles: true })); await nextTick()
}
async function submit(selector = 'form.checkout-card') {
  const form = document.querySelector(selector); expect(form, selector).toBeTruthy()
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await nextTick()
}
async function checkoutReady() { await ready('商品明细'); await input('#checkout-address', '配送地址1号') }
function posts() { return requests.filter((request) => request.url === '/orders' && request.method === 'post') }
function bodies() { return posts().map((request) => JSON.parse(request.data)) }
function deferred() { let resolve; const promise = new Promise((done) => { resolve = done }); return { promise, resolve } }

beforeEach(() => {
  requests = []; current = freshOrder(); server = defaultServer
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter; vi.useRealTimers() })

describe('Phase 10 选购归属、金额及切店路由', () => {
  it('store保留大整数ID与两位小数估价，并拒绝异店追加', () => {
    setActivePinia(createPinia()); const cart = useCartStore()
    expect(cart.add({ ...product, id: huge, merchantId: huge, price: '0.10' }, 3)).toBe(true)
    expect(cart.add({ ...product, id: '22', merchantId: huge, price: '0.20' }, 1)).toBe(true)
    expect(cart.totalAmount).toBe('0.50')
    const snapshot = JSON.stringify(cart.$state)
    expect(cart.add({ ...product, id: '23', merchantId: '6' }, 1)).toBe(false)
    expect(JSON.stringify(cart.$state)).toBe(snapshot)
    expect(cart.items[0]).toMatchObject({ productId: huge, merchantId: huge, price: '0.10' })
  })
  it('售罄无法选购、单种最多99件且最多20种，金额不受二进制小数影响', () => {
    setActivePinia(createPinia()); const cart = useCartStore()
    expect(cart.add({ ...product, stock: 0 })).toBe(false)
    cart.add({ ...product, stock: 999, price: '99999999.99' }, 99)
    expect(cart.totalAmount).toBe('9899999999.01')
    for (let index = 1; index < 20; index++) expect(cart.add({ ...product, id: String(index + 30) })).toBe(true)
    expect(cart.add({ ...product, id: '1000' })).toBe(false)
    expect(cart.items).toHaveLength(20)
  })
  it('重新加入已有商品会更新最新库存和价格，后续数量不能沿用旧库存上限', () => {
    setActivePinia(createPinia()); const cart = useCartStore()
    cart.add(product, 4)
    cart.add({ ...product, stock: 2, price: '100.00', name: '新名称' }, 1)
    expect(cart.items[0]).toMatchObject({ quantity: 2, stock: 2, price: '100.00', name: '新名称' })
    cart.setQuantity(product.id, 9)
    expect(cart.items[0].quantity).toBe(2)
    expect(cart.totalAmount).toBe('200.00')
  })
  it.each(['/shop/6', '/merchants/6', '/shop/products/22'])('取消切换%s保留原路由及选购，商品目标使用公开API', async (path) => {
    await setup('/shop/5', { cartItems: 1 }); await ready('当前蛋糕店')
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
    const snapshot = JSON.stringify(useCartStore(pinia).$state)
    await router.push(path)
    expect(confirm).toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/shop/5')
    expect(JSON.stringify(useCartStore(pinia).$state)).toBe(snapshot)
    if (path.includes('/products/')) expect(requests.some((item) => item.url === '/products/22')).toBe(true)
    expect(requests.some((item) => item.url.startsWith('/merchant/'))).toBe(false)
  })
  it('确认切店后清空选购并进入新店，同店导航不弹确认', async () => {
    await setup('/shop/5', { cartItems: 1 }); await ready('当前蛋糕店')
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await router.push('/merchants/5')
    expect(confirm).not.toHaveBeenCalled()
    await router.push('/merchants/6')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/merchants/6')
    expect(useCartStore(pinia).hasItems).toBe(false)
    expect(useCartStore(pinia).merchantId).toBeNull()
  })
  it('切店确认等待时有更新导航，旧确认不得清空原选购或覆盖新路由', async () => {
    await setup('/shop/5', { cartItems: 1 }); await ready('当前蛋糕店')
    const pending = deferred()
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockImplementation(() => pending.promise)
    const firstNavigation = router.push('/merchants/6')
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    await router.push('/merchants')
    pending.resolve('confirm'); await firstNavigation
    expect(router.currentRoute.value.path).toBe('/merchants')
    expect(useCartStore(pinia).merchantId).toBe('5')
    expect(useCartStore(pinia).items[0].quantity).toBe(1)
  })
  it('切店确认等待时选购内容变化，旧确认不得清空变化后的内容', async () => {
    await setup('/shop/5', { cartItems: 1 }); await ready('当前蛋糕店')
    const pending = deferred()
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockImplementation(() => pending.promise)
    const navigation = router.push('/merchants/6')
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    useCartStore(pinia).setQuantity(product.id, 2)
    pending.resolve('confirm'); await navigation
    expect(router.currentRoute.value.path).toBe('/shop/5')
    expect(useCartStore(pinia).items[0].quantity).toBe(2)
  })
})

describe('Phase 10 下单请求与幂等重试', () => {
  it('必填手机号及配送地址校验失败不得提交，篡改选购归属也被拦截', async () => {
    await setup('/checkout', { cartItems: 1 }); await ready('商品明细')
    await input('#checkout-phone', '123'); await submit()
    await ready('请输入有效的大陆手机号'); await ready('配送地址须为1～120个字符')
    expect(posts()).toHaveLength(0)
    await input('#checkout-phone', customer.phone); await input('#checkout-address', '配送地址1号')
    useCartStore(pinia).items[0].merchantId = '6'
    await submit(); await ready('选购内容包含不同店铺')
    expect(posts()).toHaveLength(0)
  })
  it('配送请求只含原始白名单，最终商家快照和金额使用后端结果', async () => {
    current = freshOrder({ totalAmount: '12.34' })
    await setup('/checkout', { cartItems: 2 }); await checkoutReady()
    await input('#checkout-remark', '  少糖  '); await submit()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/orders/mine'))
    const body = bodies()[0]
    expect(Object.keys(body).sort()).toEqual(['requestId', 'merchantId', 'items', 'orderType', 'receiver', 'phone', 'address', 'remark'].sort())
    expect(body).toMatchObject({ merchantId: '5', items: [{ productId: '21', quantity: 2 }], orderType: 1, receiver: customer.nickname, phone: customer.phone, address: '配送地址1号', remark: '少糖' })
    expect(body.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
    await ready('¥12.34'); await ready('下单时的旧店名')
    expect(useCartStore(pinia).hasItems).toBe(false)
  })
  it('自提请求address为null，不发送配送草稿或客户端价格', async () => {
    server = (config) => config.url === '/orders' && config.method === 'post' ? fail(config, 40912, 409, null, '请求处理中') : defaultServer(config)
    await setup('/checkout', { cartItems: 1 }); await checkoutReady()
    const pickup = document.querySelector('input[type="radio"][value="2"]')
    pickup.checked = true; pickup.dispatchEvent(new Event('change', { bubbles: true })); await nextTick()
    expect(document.querySelector('#checkout-address')).toBeNull()
    await submit(); await vi.waitFor(() => expect(posts()).toHaveLength(1))
    expect(bodies()[0]).toMatchObject({ orderType: 2, address: null, items: [{ productId: '21', quantity: 1 }] })
    expect(bodies()[0]).not.toHaveProperty('price')
    expect(bodies()[0]).not.toHaveProperty('totalAmount')
  })
  it('网络、40912与500同内容重试复用原requestId，保留输入', async () => {
    let attempt = 0
    server = (config) => {
      if (config.url === '/orders' && config.method === 'post') {
        attempt++
        if (attempt === 1) throw new AxiosError('network', 'ERR_NETWORK', config)
        if (attempt === 2) return fail(config, 40912, 409, null, '请求处理中，请稍后重试')
        return fail(config, 50001, 500, null, 'internal SQL detail')
      }
      return defaultServer(config)
    }
    await setup('/checkout', { cartItems: 1 }); await checkoutReady()
    for (let index = 1; index <= 3; index++) {
      await submit(); await vi.waitFor(() => expect(posts()).toHaveLength(index))
      await vi.waitFor(() => expect(document.querySelector('.checkout-submit').disabled).toBe(false))
    }
    expect(new Set(bodies().map((body) => body.requestId)).size).toBe(1)
    expect(document.querySelector('#checkout-address').value).toBe('配送地址1号')
    expect(document.body.textContent).not.toContain('internal SQL detail')
    expect(useCartStore(pinia).hasItems).toBe(true)
  })
  it('实际业务内容变化生成新requestId，双提交只发送一次', async () => {
    const pending = deferred()
    server = (config) => config.url === '/orders' && config.method === 'post'
      ? pending.promise.then(() => fail(config, 40912, 409, null, '请求处理中')) : defaultServer(config)
    await setup('/checkout', { cartItems: 1 }); await checkoutReady()
    await submit(); await submit(); await vi.waitFor(() => expect(posts()).toHaveLength(1))
    expect(document.querySelector('form.checkout-card fieldset').disabled).toBe(true)
    pending.resolve(); await vi.waitFor(() => expect(document.querySelector('.checkout-submit').disabled).toBe(false))
    await input('#checkout-remark', '新增备注'); await submit()
    await vi.waitFor(() => expect(posts()).toHaveLength(2))
    expect(bodies()[0].requestId).not.toBe(bodies()[1].requestId)
  })
  it('离开确认页再回来，同内容重试保留Store中的requestId', async () => {
    server = (config) => config.url === '/orders' && config.method === 'post' ? fail(config, 40912, 409) : defaultServer(config)
    await setup('/checkout', { cartItems: 1 }); await checkoutReady(); await submit()
    await vi.waitFor(() => expect(document.querySelector('.checkout-submit').disabled).toBe(false))
    const first = bodies()[0].requestId
    await router.push('/orders/mine'); await ready('ORDER77')
    await router.push('/checkout'); await checkoutReady(); await submit()
    await vi.waitFor(() => expect(posts()).toHaveLength(2))
    expect(bodies()[1].requestId).toBe(first)
  })
  it('离开页面后的下单成功响应不能清空后来店铺的选购或强行跳转', async () => {
    const pending = deferred()
    server = (config) => config.url === '/orders' && config.method === 'post'
      ? pending.promise.then(() => ok(config, current, 201)) : defaultServer(config)
    await setup('/checkout', { cartItems: 1 }); await checkoutReady(); await submit()
    await vi.waitFor(() => expect(posts()).toHaveLength(1))
    await router.push('/merchants')
    const cart = useCartStore(pinia); cart.clear(); cart.add({ ...product, id: '22', merchantId: '6' })
    pending.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(router.currentRoute.value.path).toBe('/merchants')
    expect(cart.merchantId).toBe('6'); expect(cart.items[0].productId).toBe('22')
  })
  it('同一商品重新加入后使用最新库存限制确认页数量', () => {
    setActivePinia(createPinia()); const cart = useCartStore()
    cart.add(product, 5); cart.add({ ...product, stock: 2 }, 1)
    expect(cart.items[0].stock).toBe(2); expect(cart.items[0].quantity).toBe(2)
    cart.setQuantity(product.id, 9); expect(cart.items[0].quantity).toBe(2)
  })
})

describe('Phase 10 本人订单动作、时间与快照', () => {
  it('幂等重放的旧订单不在当前分页时仍独立展示后端结果及合法动作', async () => {
    current = freshOrder({ totalAmount: '12.34', replayed: true })
    server = (config) => config.url === '/orders' && config.method === 'get' ? ok(config, page([])) : defaultServer(config)
    await setup('/orders/mine?created=77')
    await ready('已提交订单 ORDER77'); await ready('后端金额合计 ¥12.34')
    expect(document.querySelector('[aria-label="本次提交订单结果"]').textContent).toContain('下单时的商品名')
    expect(button('模拟支付')).toBeTruthy(); expect(button('取消订单')).toBeTruthy()
  })
  it('独立创建结果首次网络失败后可通过重新加载恢复，不依赖当前分页', async () => {
    let attempts = 0
    server = (config) => {
      if (config.url === '/orders' && config.method === 'get') return ok(config, page([]))
      if (config.url === '/orders/77' && ++attempts === 1) throw new AxiosError('network', 'ERR_NETWORK', config)
      return defaultServer(config)
    }
    await setup('/orders/mine?created=77'); await ready('网络连接异常，请稍后重试')
    button('重新加载').click(); await ready('已提交订单 ORDER77')
    expect(attempts).toBe(2)
  })
  it('离开订单页面后的支付响应不触发新会话查询或成功提示', async () => {
    const pending = deferred()
    server = (config) => config.url === '/orders/77/payment' ? pending.promise.then(() => ok(config, current)) : defaultServer(config)
    await setup('/orders/mine'); await ready('下单时的商品名')
    button('模拟支付').click(); await ready('确认模拟支付'); button('确认模拟支付').click()
    await vi.waitFor(() => expect(requests.some((item) => item.url.endsWith('/payment'))).toBe(true))
    await router.push('/merchants')
    const before = requests.filter((request) => request.url.startsWith('/orders')).length
    pending.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(router.currentRoute.value.path).toBe('/merchants')
    expect(requests.filter((request) => request.url.startsWith('/orders'))).toHaveLength(before)
    expect(ElMessage.success).not.toHaveBeenCalled()
  })
  it('公开页面收到当前会话40102也清理并跳登录，保留原目标', async () => {
    server = (config) => config.url === '/merchants' ? fail(config, 40102, 401, null, '登录已失效，请重新登录') : defaultServer(config)
    await setup('/merchants')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(useAuthStore(pinia).token).toBeNull()
    expect(router.currentRoute.value.query.redirect).toBe('/merchants')
  })
  it('首次超时刷新仍待付款时继续受控拉取，最终状态只采用服务器结果', async () => {
    const fixedNow = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(fixedNow)
    current = freshOrder({ expireTime: new Date(fixedNow - 1000).toISOString() })
    await setup('/orders/mine'); await ready('已超时')
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders/77').length).toBeGreaterThanOrEqual(2))
    const before = requests.filter((item) => item.url === '/orders/77').length
    current = freshOrder({ status: 4, allowedActions: [], cancelReason: 'UNPAID_TIMEOUT', cancelTime: new Date(fixedNow).toISOString() })
    clock.mockReturnValue(fixedNow + 6000)
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders/77').length).toBeGreaterThan(before), { timeout: 2000 })
    await ready('已取消')
    expect(requests.some((item) => item.url.endsWith('/payment'))).toBe(false)
  })
  it('新订单不在分页结果时独立读取本次提交结果，金额及动作仍来自后端', async () => {
    current = freshOrder({ id: huge, totalAmount: '12.34' })
    server = (config) => config.url === '/orders' && config.method === 'get' ? ok(config, page([])) : defaultServer(config)
    await setup(`/orders/mine?created=${huge}`)
    await ready('后端金额合计 ¥12.34')
    const result = document.querySelector('[aria-label="本次提交订单结果"]')
    expect(result).toBeTruthy()
    expect(result.textContent).toContain('下单时的旧店名')
    expect(result.textContent).toContain('旧6寸规格')
    expect(result.textContent).toContain('模拟支付')
    expect(result.textContent).toContain('取消订单')
    expect(requests.some((item) => item.url === `/orders/${huge}`)).toBe(true)
  })
  it('模拟支付必须确认，可演示失败并刷新实际待付款状态', async () => {
    server = (config) => config.url === '/orders/77/payment' ? fail(config, 40914, 409, null, '模拟支付失败，可在截止前重试') : defaultServer(config)
    await setup('/orders/mine'); await ready('下单时的商品名')
    button('模拟支付').click(); await ready('模拟支付，不发生真实扣款')
    expect(requests.filter((item) => item.url.endsWith('/payment'))).toHaveLength(0)
    const radio = document.querySelector('input[type="radio"][value="fail"]')
    radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); await nextTick()
    button('确认模拟支付').click(); await ready('模拟支付失败，可在截止前重试')
    const payment = requests.find((item) => item.url.endsWith('/payment'))
    expect(JSON.parse(payment.data)).toEqual({ result: 'fail' })
    expect(requests.filter((item) => item.url === '/orders/77').length).toBeGreaterThanOrEqual(2)
    expect(document.body.textContent).toContain('待付款')
  })
  it('成功支付只有一次请求并以服务器actions隐藏支付取消', async () => {
    const pending = deferred()
    server = (config) => config.url === '/orders/77/payment' ? pending.promise.then(() => {
      current = freshOrder({ status: 7, statusName: '待接单', allowedActions: [], payTime: new Date().toISOString() })
      return ok(config, current)
    }) : defaultServer(config)
    await setup('/orders/mine'); await ready('下单时的商品名')
    button('模拟支付').click(); await ready('确认模拟支付')
    const confirm = button('确认模拟支付'); confirm.click(); confirm.click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url.endsWith('/payment'))).toHaveLength(1))
    expect(JSON.parse(requests.find((item) => item.url.endsWith('/payment')).data)).toEqual({ result: 'success' })
    pending.resolve(); await ready('待接单')
    await vi.waitFor(() => expect(document.querySelector('.order-actions').textContent).not.toContain('取消订单'))
    expect(document.querySelector('.order-actions').textContent).not.toContain('模拟支付')
  })
  it('取消订单须填写原因并二次确认，空原因不请求；成功显示历史取消记录', async () => {
    server = (config) => {
      if (config.url === '/orders/77/cancel') {
        current = freshOrder({ status: 4, statusName: '已取消', allowedActions: [], cancelTime: new Date().toISOString(), cancelReason: '行程变化' })
        return ok(config, current)
      }
      return defaultServer(config)
    }
    await setup('/orders/mine'); await ready('下单时的商品名')
    button('取消订单').click(); await ready('确认取消')
    button('确认取消').click(); await ready('取消原因须为1～200个字符')
    expect(requests.some((item) => item.url.endsWith('/cancel'))).toBe(false)
    await input('#customer-cancel-reason', '  行程变化  ')
    button('确认取消').click(); await ready('已取消')
    expect(JSON.parse(requests.find((item) => item.url.endsWith('/cancel')).data)).toEqual({ reason: '行程变化' })
    button('查看明细').click(); await ready('行程变化')
    expect(document.querySelector('.cake-timeline')).toBeTruthy()
    expect(document.querySelector('.order-actions').textContent).not.toContain('取消订单')
  })
  it('allowedActions为空时待付款也不推断支付或取消权限', async () => {
    current = freshOrder({ allowedActions: [] })
    await setup('/orders/mine'); await ready('下单时的商品名')
    expect(document.querySelector('.order-actions').textContent).not.toContain('模拟支付')
    expect(document.querySelector('.order-actions').textContent).not.toContain('取消订单')
  })
  it('列表旧待付款但最新详情已支付时同步状态并移除所有顾客经营动作', async () => {
    const paid = freshOrder({ status: 7, allowedActions: [], payTime: new Date().toISOString() })
    server = (config) => config.url === '/orders/77' ? ok(config, paid) : defaultServer(config)
    await setup('/orders/mine'); await ready('下单时的商品名'); await ready('待接单')
    expect(document.querySelector('.order-actions').textContent).not.toContain('取消订单')
    expect(document.querySelector('.order-actions').textContent).not.toContain('模拟支付')
  })
  it('到期订单禁用支付并主动刷新，不自行将状态改成已取消', async () => {
    current = freshOrder({ expireTime: new Date(Date.now() - 1000).toISOString() })
    await setup('/orders/mine'); await ready('已超时')
    expect(button('模拟支付').disabled).toBe(true)
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders/77').length).toBeGreaterThanOrEqual(2))
    expect(document.querySelector('.order-status-block').textContent).toContain('待付款')
    expect(requests.some((item) => item.url.endsWith('/payment'))).toBe(false)
  })
  it('支付409竞争即使有未完成筛选草稿也读取真实状态', async () => {
    server = (config) => {
      if (config.url === '/orders/77/payment') {
        current = freshOrder({ status: 7, allowedActions: [], payTime: new Date().toISOString() })
        return fail(config, 40904, 409, null, '订单已支付，请刷新查看')
      }
      return defaultServer(config)
    }
    await setup('/orders/mine'); await ready('下单时的商品名')
    await input('#orders-start', '2026-12-01')
    button('模拟支付').click(); await ready('确认模拟支付'); button('确认模拟支付').click()
    await ready('订单已支付，请刷新查看'); await ready('待接单')
    expect(document.querySelector('.order-actions').textContent).not.toContain('模拟支付')
    expect(requests.filter((item) => item.url === '/orders/77').length).toBeGreaterThanOrEqual(2)
  })
  it('订单明细与时间线使用历史快照，不请求当前商品资料', async () => {
    current = freshOrder({ status: 7, allowedActions: [], payTime: '2026-12-06T13:10:00.000+08:00' })
    await setup('/orders/mine'); await ready('下单时的商品名')
    button('查看明细').click(); await ready('后端金额合计 ¥256.00')
    expect(document.body.textContent).toContain('下单时的旧店名')
    expect(document.body.textContent).toContain('旧6寸规格')
    expect(document.querySelector('.cake-timeline').textContent).toContain('2026/12/06 13:10:00')
    expect(requests.some((item) => item.url.startsWith('/products'))).toBe(false)
  })
  it('日期筛选按北京时间发送结束日次日零点半开边界，单日合法', async () => {
    await setup('/orders/mine'); await ready('下单时的商品名')
    await input('#orders-start', '2026-12-10'); await input('#orders-end', '2026-12-10')
    await input('#orders-status', '0', 'change'); await input('#orders-type', '2', 'change')
    await submit('.orders-filter')
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders' && item.method === 'get')).toHaveLength(2))
    const request = requests.filter((item) => item.url === '/orders' && item.method === 'get').at(-1)
    expect(request.params).toEqual({ page: 1, size: 10, status: '0', orderType: '2', startTime: '2026-12-10T00:00:00.000+08:00', endTime: '2026-12-11T00:00:00.000+08:00' })
  })
  it('旧查询迟到不能覆盖新筛选结果或其商品摘要', async () => {
    await setup('/orders/mine'); await ready('下单时的商品名')
    const old = deferred()
    server = (config) => config.url === '/orders' && config.method === 'get'
      ? config.params.status === '0' ? old.promise.then(() => ok(config, page([freshOrder({ orderNo: 'OLD-ORDER' })])))
        : ok(config, page([freshOrder({ id: '78', orderNo: 'NEW-ORDER' })]))
      : config.url === '/orders/78' ? ok(config, freshOrder({ id: '78', orderNo: 'NEW-ORDER' })) : defaultServer(config)
    await input('#orders-status', '0', 'change'); await submit('.orders-filter')
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/orders' && item.method === 'get')).toHaveLength(2))
    await input('#orders-status', '7', 'change'); await submit('.orders-filter'); await ready('NEW-ORDER')
    old.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(document.body.textContent).not.toContain('OLD-ORDER')
  })
})
