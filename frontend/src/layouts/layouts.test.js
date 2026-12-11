import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import AdminLayout from './AdminLayout.vue'
import MerchantLayout from './MerchantLayout.vue'
import CustomerLayout from './CustomerLayout.vue'
import { useAuthStore } from '../stores/auth.js'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import http from '../api/http.js'

let app
const originalAdapter = http.defaults.adapter
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

async function mountLayout(Layout, { role = 'ADMIN', props = {}, slots = {} } = {}) {
  const pinia = createPinia()
  const routes = ['/', '/login', '/merchants', '/profile', '/orders/mine', '/admin/merchants', '/admin/users', '/admin/orders', '/admin/dashboard', '/merchant/products', '/merchant/categories', '/merchant/orders', '/merchant/dashboard']
    .map((path) => ({ path, component: { render: () => h('p', '路由内容') } }))
  const router = createRouter({ history: createMemoryHistory(), routes })
  const store = useAuthStore(pinia)
  if (role) store.saveLogin({ token: 'layout-test-session', tokenType: 'Bearer', user: { id: '1', username: '测试账号', nickname: '很长的店铺与顾客名称'.repeat(8), role, status: 1 } })
  app = createApp({ render: () => h(Layout, props, slots) })
  app.use(pinia).use(router)
  await router.isReady()
  document.body.innerHTML = '<div id="layout-test"></div>'
  app.mount('#layout-test')
  await nextTick()
  return { router, store }
}

describe('Phase 9 三角色公共布局', () => {
  it.each([
    [AdminLayout, 'ADMIN', ['/admin/merchants', '/admin/users', '/admin/orders', '/admin/dashboard'], '平台管理导航'],
    [MerchantLayout, 'MERCHANT', ['/merchant/products', '/merchant/categories', '/merchant/orders', '/merchant/dashboard'], '商家导航'],
    [CustomerLayout, 'CUSTOMER', ['/merchants', '/orders/mine', '/profile'], '顾客导航'],
  ])('%s 只提供本角色已存在的菜单和公共退出', async (Layout, role, paths, label) => {
    await mountLayout(Layout, { role })
    expect(Array.from(document.querySelectorAll('aside a')).map((link) => link.getAttribute('href'))).toEqual(paths)
    expect(document.querySelector('nav').getAttribute('aria-label')).toBe(label)
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelector('main').textContent).toContain('路由内容')
    expect(document.body.textContent).toContain('退出登录')
    expect(document.body.textContent).not.toContain('销售统计')
    expect(document.body.textContent.includes('数据统计')).toBe(role === 'MERCHANT')
    expect(document.body.textContent.includes('平台订单')).toBe(role === 'ADMIN')
  })

  it('顾客布局提供标题和内容插槽，游客显示已有登录入口', async () => {
    await mountLayout(CustomerLayout, {
      role: null,
      props: { title: '长标题'.repeat(30), description: '页面说明', eyebrow: '顾客服务' },
      slots: { default: () => h('section', '公共内容'), 'heading-actions': () => h('button', '页面操作') },
    })
    expect(document.querySelector('h1').textContent).toBe('长标题'.repeat(30))
    expect(document.querySelector('.cake-page-actions button').textContent).toBe('页面操作')
    expect(document.querySelector('main').textContent).toContain('公共内容')
    expect(document.querySelector('.cake-login-link').getAttribute('href')).toBe('/login')
    expect(document.body.textContent).not.toContain('退出登录')
  })

  it('响应式导航可展开、Escape 收起并恢复焦点，切换路由后聚焦主体', async () => {
    const { router } = await mountLayout(MerchantLayout, { role: 'MERCHANT' })
    const toggle = document.querySelector('.cake-nav-toggle')
    const sidebar = document.querySelector('aside')
    expect(toggle.getAttribute('aria-controls')).toBe(sidebar.id)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    toggle.click()
    await nextTick()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(sidebar.classList.contains('is-open')).toBe(true)
    sidebar.querySelector('a').focus()
    sidebar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
    toggle.click()
    await nextTick()
    await router.push('/merchant/orders')
    await nextTick()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(document.querySelector('main'))
    expect(document.querySelector('.cake-skip-link').hash).toBe(`#${document.querySelector('main').id}`)
  })

  it.each(['CUSTOMER', null])('顾客 embedded 模式保留原页面唯一 header/main，按会话展示入口：%s', async (role) => {
    await mountLayout(CustomerLayout, {
      role, props: { embedded: true },
      slots: { default: () => h('div', [h('header', '原商城顶栏'), h('main', '原业务内容')]) },
    })
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelector('.cake-customer-session').textContent).toContain(role ? '退出登录' : '账号登录')
    expect(document.body.textContent).toContain('原业务内容')
  })

  it('顾客 embedded 退出失败保留会话和原内容，并显示错误', async () => {
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
    http.defaults.adapter = async () => { throw new AxiosError('private detail', 'ERR_NETWORK') }
    const { store, router } = await mountLayout(CustomerLayout, {
      role: 'CUSTOMER', props: { embedded: true }, slots: { default: () => h('main', '原订单内容') },
    })
    document.querySelector('.cake-customer-session button').click()
    await vi.waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toBe('网络连接异常，请稍后重试'))
    expect(store.isAuthenticated).toBe(true)
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.querySelector('main').textContent).toBe('原订单内容')
    expect(document.querySelector('.cake-customer-session button').disabled).toBe(false)
  })
})
