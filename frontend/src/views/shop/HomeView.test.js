import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import HomeView from './HomeView.vue'
import { createAppRouter } from '../../router/index.js'
import { useAuthStore } from '../../stores/auth.js'
import http from '../../api/http.js'

const originalAdapter = http.defaults.adapter
const NICKNAME = '测试账号'
const SESSION = { token: 'home-test-session', tokenType: 'Bearer', expiresAt: null }

const SHOPS = [
  { id: '1', name: '奶油星球', phone: '18800188800', address: '星空路 1 号', description: '主打创意动物奶油蛋糕。', status: 1 },
  { id: '2', name: '甜心烘焙', phone: '18800188801', address: '甜心街 2 号', description: '每日现烤面包与蛋糕。', status: 1 },
  { id: '3', name: '麦香蛋糕', phone: '18800188802', address: '麦香里 3 号', description: '经典戚风与慕斯。', status: 1 },
  { id: '4', name: '可颂工坊', phone: '18800188803', address: '可颂巷 4 号', description: '法式可颂与甜点。', status: 1 },
  { id: '5', name: '停业店铺', phone: '18800188804', address: '停业路 5 号', description: '不应展示的停业店铺。', status: 0 },
]

const EXPECTED_NOTICES = {
  'admin-login': '请先使用管理员账号登录后访问后台管理。',
  'admin-forbidden': '无权限访问平台管理，请使用管理员账号。',
  'admin-unavailable': '暂时无法确认账号权限，请稍后重试。',
  'merchant-login': '请先使用商家账号登录后访问商家中心。',
  'merchant-forbidden': '无权限访问商家中心，请使用商家账号。',
  'merchant-unavailable': '暂时无法确认账号权限，请稍后重试。',
  'customer-login': '请先使用顾客账号登录后查看订单。',
  'customer-forbidden': '无权限访问顾客订单，请使用顾客账号。',
  'customer-unavailable': '暂时无法确认账号权限，请稍后重试。',
}

const ROUTES = ['/', '/login', '/register', '/merchants', '/merchants/:id', '/orders/mine', '/profile',
  '/admin/merchants', '/merchant/orders'].map((path) => ({ path, component: { render: () => h('p', '路由内容') } }))

let app
let requests = []

function ok(config = {}, data = null) {
  return { data: JSON.stringify({ code: 200, msg: 'success', data }), status: 200, statusText: 'OK', headers: {}, config }
}
function page(records, size = 3) { return { records, total: records.length, page: 1, size } }
function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}
function defaultServer(config) {
  if (config.url === '/merchants') {
    const keyword = config.params?.keyword
    if (keyword) {
      const records = SHOPS.filter((shop) => shop.status === 1 && shop.name.includes(keyword))
      return ok(config, page(records, 6))
    }
    return ok(config, page(SHOPS, 3))
  }
  if (config.url === '/auth/logout') return ok(config, null)
  return ok(config, null)
}

async function mountHome({ role = null, path = '/', server = defaultServer } = {}) {
  requests = []
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
  const pinia = createPinia()
  const router = createRouter({ history: createMemoryHistory(), routes: ROUTES })
  const store = useAuthStore(pinia)
  if (role) {
    store.saveLogin({ ...SESSION, user: { id: '1', username: '13930000001', phone: '13930000001', nickname: NICKNAME, role, status: 1 } })
  }
  app = createApp({ render: () => h(HomeView) })
  app.use(pinia).use(router)
  await router.isReady()
  if (path !== '/') await router.push(path)
  document.body.innerHTML = '<div id="home-view-test"></div>'
  app.mount('#home-view-test')
  await nextTick()
  return { pinia, router, store }
}

async function ready(text) { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
async function flush() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}
function navLinks() { return Array.from(document.querySelectorAll('nav[aria-label="首页导航"] a')) }
function navTexts() { return navLinks().map((link) => link.textContent.trim()) }
function heroActions() { return Array.from(document.querySelectorAll('.home-hero-actions a')) }
function accountLinks() { return Array.from(document.querySelectorAll('.home-account a')).map((link) => link.textContent.trim()) }
function searchContainer() { return document.querySelector('[data-home-search-results]') }
async function typeSearch(value) {
  const field = document.querySelector('#home-search-keyword')
  expect(field).toBeTruthy()
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}
function clickButton(text, scope = document) {
  const button = Array.from(scope.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(button, `按钮：${text}`).toBeTruthy()
  button.click()
  return button
}
function submitShopSearch() {
  const button = document.querySelector('.home-search-submit')
  expect(button).toBeTruthy()
  button.click()
}

beforeEach(() => {
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('顾客端首页 HomeView', () => {
  it('匿名访问根路径渲染完整首页与指定文案，只展示公开入口', async () => {
    await mountHome()
    await ready('奶油星球')

    // B Banner 规定主副标题与主按钮。
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    expect(document.querySelector('h1').textContent).toBe('把每一份甜蜜，送到重要的人身边')
    expect(document.body.textContent).toContain('发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。')
    const actions = heroActions()
    expect(actions.map((link) => link.getAttribute('href'))).toEqual(['/merchants'])
    expect(actions[0].textContent).toContain('浏览蛋糕店')

    // A 匿名导航只有公开入口，不出现任何角色入口或退出。
    expect(navTexts()).toEqual(['首页', '商家列表'])
    expect(accountLinks()).toEqual(['登录', '注册'])
    expect(document.querySelector('.home-signout')).toBeNull()
    expect(document.body.textContent).not.toContain('退出登录')
    expect(document.querySelector('.home-user')).toBeNull()

    // C 四项服务仅描述真实支持能力。
    expect(Array.from(document.querySelectorAll('.home-service-card h3')).map((node) => node.textContent.trim()))
      .toEqual(['多家蛋糕店选择', '多种蛋糕规格', '配送和到店自提', '订单进度查询'])
    expect(document.body.textContent).not.toMatch(/优惠|销量|用户量|用户数|评分/)

    // D 标题与“查看更多店铺”；E/F 区块也存在。
    expect(document.querySelector('#home-featured-title').textContent).toBe('发现心仪的蛋糕店')
    expect(document.body.textContent).toContain('挑选一家喜欢的店铺，开启甜蜜体验。')
    expect(document.querySelector('.home-more-link').getAttribute('href')).toBe('/merchants')
    expect(document.querySelector('#home-search-title').textContent).toBe('按店名，找到想去的那一家')
    expect(document.querySelector('.home-footer-copyright').textContent).toBe('© 2026 蛋糕店订单管理系统')
    expect(document.querySelector('[data-home-notice]')).toBeNull()
  })

  it('Banner「我的订单」按钮仅 CUSTOMER 可见', async () => {
    for (const [role, visible] of [['CUSTOMER', true], ['ADMIN', false], ['MERCHANT', false], [null, false]]) {
      await mountHome({ role })
      await ready('浏览蛋糕店')
      const links = heroActions().map((link) => ({ text: link.textContent.trim(), href: link.getAttribute('href') }))
      expect(links.some((link) => link.text.includes('我的订单'))).toBe(visible)
      if (visible) expect(links.find((link) => link.text.includes('我的订单')).href).toBe('/orders/mine')
      app?.unmount()
      app = undefined
      document.body.innerHTML = ''
    }
  })

  it.each([
    ['ADMIN', ['首页', '商家列表', '平台管理', '个人中心'], '平台管理员', []],
    ['MERCHANT', ['首页', '商家列表', '商家中心', '个人中心'], '商家', []],
    ['CUSTOMER', ['首页', '商家列表', '我的订单', '个人中心'], '顾客', []],
  ])('登录后的 %s 导航只提供角色允许入口并显示当前用户信息', async (role, labels, roleLabel, _unused) => {
    await mountHome({ role })
    await ready('奶油星球')
    expect(navTexts()).toEqual(labels)
    expect(document.querySelector('.home-user-copy strong').textContent).toBe(NICKNAME)
    expect(document.querySelector('.home-user-copy small').textContent).toBe(roleLabel)
    expect(document.querySelector('.home-signout').textContent.trim()).toBe('退出登录')
    expect(document.querySelector('.home-login')).toBeNull()
    expect(document.querySelector('.home-register')).toBeNull()
    expect(document.body.textContent).not.toContain('优惠')
    if (role === 'CUSTOMER') {
      expect(navLinks().find((link) => link.textContent.trim() === '我的订单').getAttribute('href')).toBe('/orders/mine')
    }
    if (role === 'ADMIN') {
      expect(navLinks().find((link) => link.textContent.trim() === '平台管理').getAttribute('href')).toBe('/admin/merchants')
    }
    if (role === 'MERCHANT') {
      expect(navLinks().find((link) => link.textContent.trim() === '商家中心').getAttribute('href')).toBe('/merchant/orders')
    }
  })

  it('移动端折叠菜单可展开、Escape 收起并恢复按钮，切换路由后自动收起', async () => {
    const { router } = await mountHome()
    await ready('奶油星球')
    const toggle = document.querySelector('.home-menu-toggle')
    const menu = document.querySelector('#home-menu')
    expect(toggle.getAttribute('aria-controls')).toBe('home-menu')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(menu.classList.contains('is-open')).toBe(false)
    toggle.click()
    await nextTick()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(menu.classList.contains('is-open')).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
    toggle.click()
    await nextTick()
    await router.push('/merchants')
    await nextTick()
    expect(menu.classList.contains('is-open')).toBe(false)
  })

  it('店铺展示调用真实 API，最多 3 家并过滤停用店铺，卡片可进入详情', async () => {
    await mountHome()
    await ready('奶油星球')

    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('/merchants')
    expect(requests[0].params).toEqual({ page: 1, size: 3 })
    expect(requests[0].headers.Authorization).toBeUndefined()

    const cards = Array.from(document.querySelectorAll('.home-shop-grid .cake-merchant-card'))
    expect(cards).toHaveLength(3)
    const names = cards.map((card) => card.querySelector('h3').textContent.trim())
    expect(names).toEqual(['奶油星球', '甜心烘焙', '麦香蛋糕'])
    expect(document.body.textContent).not.toContain('可颂工坊')
    expect(document.body.textContent).not.toContain('停业店铺')
    expect(cards[0].textContent).toContain('主打创意动物奶油蛋糕。')
    expect(cards[0].textContent).toContain('星空路 1 号')
    expect(Array.from(document.querySelectorAll('.home-shop-link')).map((link) => link.getAttribute('href')))
      .toEqual(['/merchants/1', '/merchants/2', '/merchants/3'])
    expect(document.body.textContent).toContain('平台共 5 家店铺')
  })

  it('店铺加载中显示加载态，成功后替换为真实店铺卡片', async () => {
    const loading = deferred()
    await mountHome({ server: (config) => (config.url === '/merchants' ? loading.promise : defaultServer(config)) })
    await nextTick()
    expect(document.body.textContent).toContain('正在加载店铺…')
    expect(document.querySelector('.home-shop-grid')).toBeNull()

    loading.resolve(ok({}, page(SHOPS.slice(0, 3), 4)))
    await ready('奶油星球')
    expect(document.body.textContent).not.toContain('正在加载店铺…')
    expect(document.querySelectorAll('.home-shop-grid .cake-merchant-card')).toHaveLength(3)
  })

  it('无在营店铺时显示空状态，并保留完整列表入口', async () => {
    await mountHome({ server: (config) => (config.url === '/merchants' ? ok(config, page([], 0)) : defaultServer(config)) })
    await ready('暂无在营店铺')
    expect(document.querySelector('.home-shop-grid')).toBeNull()
    expect(document.body.textContent).toContain('平台还没有可浏览的蛋糕店，请稍后再来看看。')
    expect(document.querySelector('.home-more-link').getAttribute('href')).toBe('/merchants')
  })

  it('店铺加载失败显示错误态，可重试成功', async () => {
    let calls = 0
    await mountHome({
      server: (config) => {
        if (config.url !== '/merchants') return defaultServer(config)
        calls += 1
        if (calls === 1) throw new AxiosError('private detail', 'ERR_NETWORK')
        return ok(config, page(SHOPS.slice(0, 3), 3))
      },
    })
    await ready('操作失败')
    expect(document.body.textContent).toContain('暂时无法完成请求，请检查网络后重试。')
    expect(document.querySelector('.home-shop-grid')).toBeNull()

    clickButton('重新加载', document.querySelector('.home-featured'))
    await ready('奶油星球')
    expect(document.querySelectorAll('.home-shop-grid .cake-merchant-card')).toHaveLength(3)
    expect(requests.filter((request) => request.url === '/merchants')).toHaveLength(2)
  })

  it('店铺搜索复用 keyword 查询并展示结果、无结果提示与清空', async () => {
    await mountHome()
    await ready('奶油星球')

    await typeSearch(' 甜心 ')
    submitShopSearch()
    await vi.waitFor(() => expect(requests.filter((request) => request.url === '/merchants')).toHaveLength(2))
    expect(requests.at(-1).params).toEqual({ page: 1, size: 6, keyword: '甜心' })
    await ready('找到 1 家与“甜心”相关的店铺')
    expect(searchContainer().textContent).toContain('甜心烘焙')
    const result = document.querySelector('.home-search-item')
    expect(result.getAttribute('href')).toBe('/merchants/2')
    expect(searchContainer().textContent).toContain('查看完整商家列表')

    await typeSearch('不存在的店')
    submitShopSearch()
    await ready('没有找到匹配的店铺')
    expect(document.querySelector('.home-search-item')).toBeNull()
    expect(document.querySelector('[data-home-search-results] .home-cta').getAttribute('href')).toBe('/merchants')

    clickButton('清空')
    await nextTick()
    expect(document.querySelector('#home-search-keyword').value).toBe('')
    expect(searchContainer().textContent).toContain('输入店铺名称，查询平台正在营业的店铺。')
    expect(document.querySelector('.home-search-item')).toBeNull()
    const requestCount = requests.filter((request) => request.url === '/merchants').length
    clickButton('清空')
    await nextTick()
    expect(requests.filter((request) => request.url === '/merchants')).toHaveLength(requestCount)
  })

  it('店铺搜索本地校验：空白与超长关键词不发起请求', async () => {
    await mountHome()
    await ready('奶油星球')
    const initial = requests.length

    await typeSearch('   ')
    submitShopSearch()
    await ready('请输入店铺名称后再搜索')
    expect(requests).toHaveLength(initial)

    await typeSearch('店'.repeat(61))
    submitShopSearch()
    await ready('关键字长度不能超过60个字符')
    expect(requests).toHaveLength(initial)
    expect(document.querySelector('#home-search-keyword').getAttribute('aria-invalid')).toBe('true')
  })

  it('店铺搜索只采纳最后一次请求，清空可作废在途请求', async () => {
    const first = deferred()
    await mountHome({
      server: (config) => {
        if (config.url !== '/merchants') return defaultServer(config)
        if (config.params?.keyword === '奶油') return first.promise
        return defaultServer(config)
      },
    })
    await ready('奶油星球')

    await typeSearch('奶油')
    submitShopSearch()
    await vi.waitFor(() => expect(requests.some((request) => request.params?.keyword === '奶油')).toBe(true))
    expect(searchContainer().textContent).toContain('正在查询店铺…')

    await typeSearch('甜心')
    submitShopSearch()
    await ready('找到 1 家与“甜心”相关的店铺')
    expect(searchContainer().textContent).toContain('甜心烘焙')

    // 先发出的「奶油」请求随后才返回，不得覆盖最新结果。
    first.resolve(ok({}, page([SHOPS[0]], 6)))
    await flush()
    expect(searchContainer().textContent).toContain('甜心烘焙')
    expect(searchContainer().textContent).not.toContain('奶油星球')

    // 清空后，仍在途的旧请求同样不得回填结果。
    const pending = deferred()
    http.defaults.adapter = async (config) => {
      requests.push(config)
      if (config.url === '/merchants' && config.params?.keyword === '麦香') return pending.promise
      return defaultServer(config)
    }
    await typeSearch('麦香')
    submitShopSearch()
    await vi.waitFor(() => expect(requests.some((request) => request.params?.keyword === '麦香')).toBe(true))
    clickButton('清空')
    await nextTick()
    pending.resolve(ok({}, page([SHOPS[2]], 6)))
    await flush()
    expect(searchContainer().textContent).toContain('输入店铺名称，查询平台正在营业的店铺。')
    expect(document.querySelector('.home-search-item')).toBeNull()
  })

  it('店铺搜索失败显示错误态并可按原关键词重试', async () => {
    let failed = false
    await mountHome({
      server: (config) => {
        if (config.url === '/merchants' && config.params?.keyword === '甜心' && !failed) {
          failed = true
          throw new AxiosError('private detail', 'ERR_NETWORK')
        }
        return defaultServer(config)
      },
    })
    await ready('奶油星球')
    await typeSearch('甜心')
    submitShopSearch()
    await ready('操作失败')
    expect(document.querySelector('.home-search-item')).toBeNull()

    clickButton('重新加载', document.querySelector('.home-search-results'))
    await ready('找到 1 家与“甜心”相关的店铺')
    expect(searchContainer().textContent).toContain('甜心烘焙')
  })

  it('保留 ?notice= 权限异常提示的 9 条既有文案', async () => {
    const { router } = await mountHome()
    await ready('奶油星球')
    for (const [key, text] of Object.entries(EXPECTED_NOTICES)) {
      await router.replace(`/?notice=${key}`)
      await nextTick()
      const alert = document.querySelector('[data-home-notice]')
      expect(alert, key).toBeTruthy()
      expect(alert.getAttribute('role')).toBe('alert')
      expect(alert.textContent).toBe(text)
    }
    await router.replace('/?notice=unknown-notice')
    await nextTick()
    expect(document.querySelector('[data-home-notice]')).toBeNull()
  })

  it('退出登录复用 API-11，成功后切换为匿名导航', async () => {
    const { store, router } = await mountHome({ role: 'CUSTOMER' })
    await ready('奶油星球')
    document.querySelector('.home-signout').click()
    await vi.waitFor(() => expect(store.isAuthenticated).toBe(false))
    expect(requests.some((request) => request.method === 'post' && request.url === '/auth/logout')).toBe(true)
    await vi.waitFor(() => expect(accountLinks()).toEqual(['登录', '注册']))
    expect(document.querySelector('.home-signout')).toBeNull()
    expect(navTexts()).toEqual(['首页', '商家列表'])
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
  })

  it('退出失败保留会话并显示可朗读错误', async () => {
    await mountHome({
      role: 'CUSTOMER',
      server: (config) => {
        if (config.url === '/auth/logout') throw new AxiosError('private detail', 'ERR_NETWORK')
        return defaultServer(config)
      },
    })
    await ready('奶油星球')
    document.querySelector('.home-signout').click()
    await vi.waitFor(() => expect(document.querySelector('[data-home-signout-error]')).toBeTruthy())
    expect(document.querySelector('[data-home-signout-error]').getAttribute('role')).toBe('alert')
    expect(document.querySelector('[data-home-signout-error]').textContent).toBe('网络连接异常，请稍后重试')
    expect(document.querySelector('.home-user-copy strong').textContent).toBe(NICKNAME)
    expect(document.querySelector('.home-signout').disabled).toBe(false)
  })
})

describe('根路由接入首页且不改变既有路由与守卫', () => {
  it('根路径组件为 HomeView，既有 22 条路由全部保留', async () => {
    setActivePinia(createPinia())
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
    expect(router.currentRoute.value.matched.at(-1).components.default).toBe(HomeView)
    expect(router.getRoutes().map((route) => route.path).sort()).toEqual(['/', '/admin', '/admin/dashboard', '/admin/merchants',
      '/admin/orders', '/admin/users', '/checkout', '/login', '/merchant', '/merchant/categories', '/merchant/dashboard',
      '/merchant/orders', '/merchant/products', '/merchants', '/merchants/:id', '/orders/mine', '/profile', '/register',
      '/shop/:merchantId', '/shop/products/:id'])
  })

  it('匿名访问受保护路由仍被守卫送回登录页，根路径保留 notice 查询参数', async () => {
    setActivePinia(createPinia())
    const router = createAppRouter(createMemoryHistory())
    for (const path of ['/orders/mine', '/checkout', '/admin/merchants', '/merchant/orders', '/profile']) {
      await router.push(path)
      expect(router.currentRoute.value.path, path).toBe('/login')
      expect(router.currentRoute.value.query.redirect, path).toBe(path)
    }
    await router.push('/?notice=customer-forbidden')
    expect(router.currentRoute.value.path).toBe('/')
    expect(router.currentRoute.value.query.notice).toBe('customer-forbidden')
  })
})
