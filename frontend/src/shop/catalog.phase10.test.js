import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useCartStore } from '../stores/cart.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const huge = '18446744073709551615'
const shop = { id: '5', name: '莓果蛋糕店', phone: '13800000002', address: '草莓街1号', description: '每天新鲜制作', status: 1 }
const category = { id: '9', merchantId: '5', name: '生日蛋糕', status: 1, sort: 0 }
const product = { id: '21', merchantId: '5', merchantName: shop.name, categoryId: '9', categoryName: category.name,
  name: '草莓千层', spec: '6寸', price: '128.00', stock: 5, image: '', description: '新鲜草莓', status: 1 }
let app, router, pinia, requests, server
function ok(config, data) { return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, headers: {}, config } }
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('internal detail', 'ERR_BAD_RESPONSE', config, null, { data: { code, msg, data }, status, headers: {}, config })
}
function page(records, total = records.length) { return { records, total, page: 1, size: 10 } }
function defaultServer(config) {
  if (config.url === '/merchants') return ok(config, page([shop]))
  if (config.url.startsWith('/merchants/')) return ok(config, { ...shop, id: config.url.split('/').at(-1) })
  if (config.url === '/categories') return ok(config, [{ ...category, merchantId: config.params.merchantId }])
  if (config.url === '/products') return ok(config, page([{ ...product, merchantId: config.params.merchantId }]))
  if (config.url.startsWith('/products/')) return ok(config, { ...product, id: config.url.split('/').at(-1) })
  return ok(config, null)
}
async function setup(path) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; pinia = application.pinia
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
}
async function ready(text) { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function button(text) {
  const found = Array.from(document.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, text).toBeTruthy(); return found
}
async function input(selector, value) {
  const element = document.querySelector(selector)
  expect(element, selector).toBeTruthy()
  element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })); await nextTick()
}
function submit(selector) { document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }
function deferred() { let resolve; const promise = new Promise((done) => { resolve = done }); return { promise, resolve } }

beforeEach(() => {
  requests = []; server = defaultServer
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })

describe('Phase 10 商家列表与店铺详情', () => {
  it('公开列表复用店铺卡片并只展示可用商家，不暴露账号字段', async () => {
    server = (config) => config.url === '/merchants' ? ok(config, page([shop, { ...shop, id: '6', name: '停用店铺', status: 0 }])) : defaultServer(config)
    await setup('/merchants'); await ready(shop.name)
    expect(document.body.textContent).toContain(shop.description)
    expect(document.body.textContent).not.toContain('停用店铺')
    expect(document.querySelector('.cake-merchant-card')).toBeTruthy()
    expect(document.querySelector('a[href="/merchants/5"]')).toBeTruthy()
    expect(requests[0].params).toEqual({ page: 1, size: 10 })
    expect(requests[0].headers.Authorization).toBeUndefined()
  })
  it('店铺名称搜索去空白并重置分页，分页大小沿用公共分页', async () => {
    server = (config) => config.url === '/merchants' ? ok(config, page([shop], 31)) : defaultServer(config)
    await setup('/merchants'); await ready(shop.name)
    button('下一页').click()
    await vi.waitFor(() => expect(requests.at(-1).params.page).toBe(2))
    await ready(shop.name)
    await input('#merchant-keyword', '  莓果  '); button('搜索').click()
    await vi.waitFor(() => expect(requests.at(-1).params).toEqual({ page: 1, size: 10, keyword: '莓果' }))
    await ready(shop.name)
    const select = document.querySelector('select[aria-label="每页条数"]')
    select.value = '20'; select.dispatchEvent(new Event('change', { bubbles: true }))
    await vi.waitFor(() => expect(requests.at(-1).params).toEqual({ page: 1, size: 20, keyword: '莓果' }))
  })
  it('本地及后端字段错误可见，500重试保留店铺搜索词', async () => {
    await setup('/merchants'); await ready(shop.name)
    await input('#merchant-keyword', '店'.repeat(61)); button('搜索').click()
    await ready('关键字长度不能超过60个字符')
    expect(requests).toHaveLength(1)
    server = (config) => fail(config, 40001, 400, { fieldErrors: { keyword: ['店名输入不正确'], role: ['不应显示的字段'] } })
    await input('#merchant-keyword', '保留店名'); button('搜索').click()
    await ready('店名输入不正确')
    expect(document.body.textContent).not.toContain('不应显示的字段')
    expect(document.querySelector('#merchant-keyword').value).toBe('保留店名')
    server = (config) => fail(config, 50001, 500, null, 'private SQL detail')
    button('重新加载').click(); await ready('操作失败，请稍后重试')
    expect(document.body.textContent).not.toContain('private SQL detail')
    server = defaultServer
    button('重新加载').click(); await ready(shop.name)
    expect(requests.at(-1).params.keyword).toBe('保留店名')
  })
  it('区分加载和空结果状态', async () => {
    const pending = deferred()
    server = (config) => pending.promise.then(() => ok(config, page([])))
    await setup('/merchants'); await ready('正在加载店铺…')
    expect(document.body.textContent).not.toContain('暂无符合条件的店铺')
    pending.resolve(); await ready('暂无符合条件的店铺')
  })
  it('旧店铺搜索响应不能覆盖新的搜索结果', async () => {
    await setup('/merchants'); await ready(shop.name)
    const old = deferred()
    server = (config) => config.params.keyword === '旧店' ? old.promise.then(() => ok(config, page([{ ...shop, name: '旧店结果' }])))
      : ok(config, page([{ ...shop, name: '新店结果' }]))
    await input('#merchant-keyword', '旧店'); submit('form')
    await vi.waitFor(() => expect(requests.at(-1).params.keyword).toBe('旧店'))
    await input('#merchant-keyword', '新店'); submit('form'); await ready('新店结果')
    old.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(document.body.textContent).not.toContain('旧店结果')
  })
  it('详情展示联系信息及本店预览，所有查询使用同一商家大整数ID', async () => {
    await setup(`/merchants/${huge}`); await ready(product.name)
    expect(document.body.textContent).toContain(shop.phone)
    expect(document.body.textContent).toContain(shop.address)
    expect(document.body.textContent).toContain(shop.description)
    expect(document.body.textContent).toContain(category.name)
    expect(document.querySelector(`a[href="/shop/${huge}"]`)).toBeTruthy()
    expect(requests.find((item) => item.url === '/categories').params).toEqual({ merchantId: huge })
    expect(requests.find((item) => item.url === '/products').params).toEqual({ merchantId: huge, page: 1, size: 10 })
    expect(requests.find((item) => item.url === `/merchants/${huge}`)).toBeTruthy()
  })
  it('详情资源不可用时停止商品请求并提供商家列表返回入口', async () => {
    server = (config) => fail(config, 40404, 404, null, '商家不存在或不可用')
    await setup('/merchants/6'); await ready('店铺不存在或已停用')
    expect(requests).toHaveLength(1)
    expect(document.querySelector('a[href="/merchants"]')).toBeTruthy()
    expect(document.querySelector('.cake-merchant-card')).toBeNull()
  })
  it('详情过滤异常跨店商品及分类，分类请求失败可重试', async () => {
    server = (config) => config.url === '/products' ? ok(config, page([product, { ...product, id: '22', merchantId: '8', name: '他店商品' }]))
      : config.url === '/categories' ? ok(config, [category, { ...category, id: '10', merchantId: '8', name: '他店分类' }]) : defaultServer(config)
    await setup('/merchants/5'); await ready(product.name)
    expect(document.body.textContent).not.toContain('他店商品')
    expect(document.body.textContent).not.toContain('他店分类')
    server = (config) => config.url === '/categories' ? fail(config, 50001, 500) : defaultServer(config)
    await router.push('/merchants/6'); await ready('操作失败')
    expect(document.querySelector('.cake-merchant-card')).toBeTruthy()
    server = defaultServer; button('重新加载').click(); await ready(product.name)
  })
  it('店铺切换时旧资料响应不能覆盖新资料', async () => {
    const old = deferred()
    server = (config) => config.url === '/merchants/5' ? old.promise.then(() => ok(config, shop))
      : config.url === '/merchants/6' ? ok(config, { ...shop, id: '6', name: '新店铺' }) : defaultServer(config)
    await setup('/merchants/5'); await ready('正在加载店铺…')
    await router.push('/merchants/6'); await ready('新店铺')
    old.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(document.querySelector('h1').textContent).toBe('新店铺')
    expect(requests.filter((item) => ['/categories', '/products'].includes(item.url)).every((item) => item.params.merchantId === '6')).toBe(true)
  })
})

describe('Phase 10 商品页补齐', () => {
  it('本店商品响应过滤跨店记录，异步店铺资料和分类保持当前路由', async () => {
    const old = deferred()
    server = (config) => ['/categories', '/merchants/5'].includes(config.url) ? old.promise.then(() => defaultServer(config))
      : config.url === '/products' ? ok(config, page([{ ...product, merchantId: config.params.merchantId, name: `商品${config.params.merchantId}` }, { ...product, merchantId: '99', name: '跨店商品' }]))
        : config.url === '/merchants/6' ? ok(config, { ...shop, id: '6', name: '新商品店' }) : defaultServer(config)
    await setup('/shop/5'); await ready('商品5')
    await router.push('/shop/6'); await ready('新商品店')
    old.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(document.querySelector('h1').textContent).toBe('新商品店')
    expect(document.body.textContent).not.toContain('跨店商品')
    expect(document.body.textContent).toContain('商品6')
  })
  it('商品详情旧响应不能覆盖新商品或无效ID提示', async () => {
    const old = deferred()
    server = (config) => config.url === '/products/21' ? old.promise.then(() => ok(config, product))
      : ok(config, { ...product, id: '22', name: '新商品' })
    await setup('/shop/products/21'); await ready('正在加载商品…')
    await router.push('/shop/products/22'); await ready('新商品')
    old.resolve(); await new Promise((resolve) => setTimeout(resolve, 30))
    expect(document.body.textContent).not.toContain(product.name)
    await router.push('/shop/products/invalid'); await ready('商品编号格式不正确')
    expect(document.querySelector('.product-detail')).toBeNull()
  })
  it('数量必须是库存内的整数，匿名选购保持商家归属后引导登录', async () => {
    await setup('/shop/products/21'); await ready(product.name)
    await input('#product-quantity', '1.5')
    expect(button('去确认订单').disabled).toBe(true)
    await ready('购买数量须为1至5的整数')
    await input('#product-quantity', '6')
    expect(button('去确认订单').disabled).toBe(true)
    await input('#product-quantity', '2'); button('去确认订单').click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.redirect).toBe('/checkout')
    expect(useCartStore(pinia).merchantId).toBe('5')
    expect(useCartStore(pinia).items[0]).toMatchObject({ productId: '21', merchantId: '5', quantity: 2, price: '128.00' })
  })
  it.each(['ADMIN', 'MERCHANT'])('%s 可以公开查看商品，但下单入口不允许加入选购', async (role) => {
    await setup('/shop/products/21'); await ready(product.name)
    useAuthStore(pinia).saveLogin({ token: 'test-token', tokenType: 'Bearer', user: { id: '2', role, status: 1 } })
    await nextTick()
    expect(button('仅顾客账号可下单').disabled).toBe(true)
    button('仅顾客账号可下单').click()
    expect(useCartStore(pinia).hasItems).toBe(false)
  })
  it('加入商品前遇到异店选购使用公共确认，取消保留原店和选购', async () => {
    await setup('/shop/products/21'); await ready(product.name)
    const cart = useCartStore(pinia)
    cart.add({ ...product, id: '31', merchantId: '6', merchantName: '原店' }, 2)
    button('去确认订单').click(); await ready('切换店铺会清空当前选购')
    expect(document.querySelector('[data-cake-dialog]')).toBeTruthy()
    button('取消').click(); await nextTick()
    expect(cart.merchantId).toBe('6'); expect(cart.items[0].productId).toBe('31')
    expect(router.currentRoute.value.path).toBe('/shop/products/21')
    button('去确认订单').click(); await ready('清空并继续')
    button('清空并继续').click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(cart.merchantId).toBe('5'); expect(cart.items).toHaveLength(1)
    expect(cart.items[0].productId).toBe('21')
  })
  it('详情失败提供重试且保持安全文案，恢复后允许查看', async () => {
    server = (config) => fail(config, 50001, 500, null, 'SQL private stack')
    await setup('/shop/products/21'); await ready('操作失败，请稍后重试')
    expect(document.body.textContent).not.toContain('SQL private stack')
    server = defaultServer; button('重新加载').click(); await ready(product.name)
    expect(document.querySelector('a[href="/merchants"]')).toBeTruthy()
  })
})
