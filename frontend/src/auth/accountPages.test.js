import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus, { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import RegisterView from '../views/auth/RegisterView.vue'
import ProfileView from '../views/profile/ProfileView.vue'
import http from '../api/http.js'
import { useAuthStore } from '../stores/auth.js'
import { passwordChangeInput, registrationInput } from '../views/auth/validation.js'

const originalAdapter = http.defaults.adapter
const user = { id: '9007199254740993', username: '13800138002', phone: '13800138002', nickname: '初始昵称', role: 'CUSTOMER', status: 1 }
const stub = { template: '<p>目标页面</p>' }
let app, router, store, requests, server, currentUser
const ok = (config, data, status = 200) => ({ config, data: { code: 200, msg: 'success', data }, status, headers: {} })
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('private transport detail', 'ERR_BAD_RESPONSE', config, null, { config, data: { code, msg, data }, status, headers: {} })
}
function defaultServer(config) {
  if (config.url === '/users/me' && config.method === 'get') return ok(config, currentUser)
  if (config.url === '/users/me' && config.method === 'patch') return ok(config, { ...currentUser, ...JSON.parse(config.data) })
  return ok(config, null)
}
async function setup(path = '/register', role = null) {
  const pinia = createPinia()
  store = useAuthStore(pinia)
  if (role) {
    currentUser = { ...user, role, ...(role === 'MERCHANT' ? { merchantId: '18446744073709551614' } : {}) }
    store.saveLogin({ token: 'current-token', tokenType: 'Bearer', expiresAt: '2026-12-10T18:00:00+08:00', user: currentUser })
  }
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/register', component: RegisterView }, { path: '/profile', component: ProfileView },
    ...['/', '/login', '/merchants', '/orders/mine', '/admin/merchants', '/admin/users', '/merchant/products', '/merchant/categories', '/merchant/orders'].map((path) => ({ path, component: stub })),
  ] })
  app = createApp({ template: '<RouterView />' })
  app.use(pinia).use(router).use(ElementPlus)
  await router.push(path)
  await router.isReady()
  document.body.innerHTML = '<div id="account-app"></div>'
  app.mount('#account-app')
  await nextTick()
}
async function input(id, value) {
  const element = document.querySelector(id)
  expect(element, id).toBeTruthy()
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}
async function submit(selector) {
  document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await nextTick()
}
async function fillRegistration() {
  await input('#register-phone', user.phone)
  await input('#register-nickname', ' 新昵称 ')
  await input('#register-password', 'new-pass')
  await input('#register-confirm-password', 'new-pass')
}
async function fillPassword(oldPassword = 'old-pass', newPassword = 'new-pass', confirmPassword = newPassword) {
  await input('#profile-old-password', oldPassword)
  await input('#profile-new-password', newPassword)
  await input('#profile-confirm-password', confirmPassword)
}
async function profileReady() { await vi.waitFor(() => expect(document.querySelector('#profile-nickname')).toBeTruthy()) }

beforeEach(() => {
  currentUser = user
  requests = []
  server = defaultServer
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => {
  app?.unmount()
  app = null
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('UI-08 顾客注册', () => {
  it('提供四个有标签字段，角色与商家绑定不成为可编辑字段', async () => {
    await setup()
    for (const id of ['phone', 'nickname', 'password', 'confirm-password']) expect(document.querySelector(`label[for="register-${id}"]`)).toBeTruthy()
    expect(document.querySelectorAll('input')).toHaveLength(4)
    expect(document.querySelector('select')).toBeNull()
    expect(document.body.textContent).toContain('商家账号由平台创建')
    expect(document.querySelector('a[href="/login"]')).toBeTruthy()
  })

  it('必填、手机号格式、昵称长度、密码格式和确认不一致均在请求前阻断', async () => {
    await setup()
    await submit('.register-form')
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(4)
    expect(requests).toHaveLength(0)
    await input('#register-phone', '123')
    await input('#register-nickname', '名'.repeat(31))
    await input('#register-password', 'bad pass')
    await input('#register-confirm-password', 'other-pass')
    await submit('.register-form')
    expect(document.body.textContent).toContain('有效的大陆11位手机号')
    expect(document.body.textContent).toContain('昵称长度不能超过30')
    expect(document.body.textContent).toContain('两次输入的密码不一致')
    expect(requests).toHaveLength(0)
  })

  it('成功只提交白名单，注册不自动登录并跳转登录', async () => {
    server = (config) => ok(config, user, 201)
    await setup()
    await fillRegistration()
    await submit('.register-form')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.registered).toBe('1')
    expect(JSON.parse(requests[0].data)).toEqual({ phone: user.phone, nickname: '新昵称', password: 'new-pass' })
    expect(requests[0].headers.Authorization).toBeUndefined()
    expect(store.isAuthenticated).toBe(false)
  })

  it('重复手机号40901和字段错误可读展示，未知字段不呈现且保留输入', async () => {
    server = (config) => fail(config, 40901, 409, { fieldErrors: { phone: ['手机号已注册'], role: ['internal role detail'] } }, '手机号已注册')
    await setup()
    await fillRegistration()
    await submit('.register-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('手机号已注册'))
    expect(document.querySelector('#register-phone').getAttribute('aria-invalid')).toBe('true')
    expect(document.body.textContent).not.toContain('internal role detail')
    expect(document.querySelector('#register-password').value).toBe('new-pass')
    expect(router.currentRoute.value.path).toBe('/register')
  })

  it('网络或系统500失败保留输入，允许用户重试且隐藏内部异常', async () => {
    server = (config) => fail(config, 50001, 500, null, 'SQL internal stack')
    await setup()
    await fillRegistration()
    await submit('.register-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('操作失败，请稍后重试'))
    expect(document.body.textContent).not.toContain('SQL internal stack')
    expect(document.querySelector('#register-password').value).toBe('new-pass')
    expect(document.querySelector('.register-submit').disabled).toBe(false)
  })

  it('注册期间同步阻止重复请求', async () => {
    let finish
    server = (config) => new Promise((resolve) => { finish = () => resolve(ok(config, user, 201)) })
    await setup()
    await fillRegistration()
    await submit('.register-form')
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await submit('.register-form')
    expect(document.querySelector('.register-submit').disabled).toBe(true)
    expect(requests).toHaveLength(1)
    finish()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
  })
})

describe('UI-07 三角色个人中心', () => {
  it.each(['ADMIN', 'MERCHANT', 'CUSTOMER'])('%s 获取本人资料，账号手机号和商家绑定只读且ID不丢精度', async (role) => {
    await setup('/profile', role)
    await profileReady()
    expect(document.querySelector('[data-testid="profile-username"]').textContent).toBe(user.username)
    expect(document.querySelector('[data-testid="profile-phone"]').textContent).toBe(user.phone)
    expect(document.querySelector('input[name="username"], input[name="phone"], input[name="role"], input[name="merchantId"], input[name="status"]')).toBeNull()
    if (role === 'MERCHANT') expect(document.querySelector('[data-testid="profile-merchant"]').textContent).toContain('18446744073709551614')
    expect(requests[0].url).toBe('/users/me')
    expect(requests[0].params).toBeUndefined()
    expect(requests[0].headers.Authorization).toBe('Bearer current-token')
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelectorAll('h1')).toHaveLength(1)
  })

  it('昵称校验、保存白名单、服务器资料与会话同步', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    await input('#profile-nickname', ' ')
    await submit('.profile-nickname-form')
    expect(document.body.textContent).toContain('请输入昵称')
    expect(requests.filter((request) => request.method === 'patch')).toHaveLength(0)
    await input('#profile-nickname', ' 新昵称 ')
    await submit('.profile-nickname-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('昵称已保存'))
    expect(JSON.parse(requests.find((request) => request.method === 'patch').data)).toEqual({ nickname: '新昵称' })
    expect(store.user.nickname).toBe('新昵称')
  })

  it('昵称字段错误全部展示，500失败保留草稿并可重新保存', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    server = (config) => fail(config, 40001, 400, { fieldErrors: { nickname: ['格式错误', '请换昵称'], phone: ['不可改手机号'] } })
    await input('#profile-nickname', '草稿昵称')
    await submit('.profile-nickname-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('请换昵称'))
    expect(document.body.textContent).not.toContain('不可改手机号')
    expect(document.querySelector('#profile-nickname').value).toBe('草稿昵称')
    server = (config) => fail(config, 50001, 500)
    await submit('.profile-nickname-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('操作失败，请稍后重试'))
    expect(document.querySelector('#profile-nickname').value).toBe('草稿昵称')
    expect(document.querySelector('.profile-nickname-form button[type="submit"]').disabled).toBe(false)
  })

  it('新旧密码相同或确认不一致时阻断；原密码错误40101保留会话及输入', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    await fillPassword('old-pass', 'old-pass', 'other-pass')
    await submit('.profile-password-form')
    expect(document.body.textContent).toContain('新密码不能与原密码相同')
    expect(document.body.textContent).toContain('两次输入的新密码不一致')
    expect(requests.filter((request) => request.method === 'patch')).toHaveLength(0)
    server = (config) => fail(config, 40101, 401, { fieldErrors: { oldPassword: ['原密码错误'] } }, '原密码错误')
    await fillPassword()
    await submit('.profile-password-form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('原密码错误'))
    expect(store.isAuthenticated).toBe(true)
    expect(document.querySelector('#profile-new-password').value).toBe('new-pass')
    expect(router.currentRoute.value.path).toBe('/profile')
  })

  it('成功改密只提交原新密码，清除登录状态并要求重新登录', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    await fillPassword()
    await submit('.profile-password-form')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.passwordChanged).toBe('1')
    expect(store.isAuthenticated).toBe(false)
    const request = requests.find((request) => request.url === '/users/me/password')
    expect(JSON.parse(request.data)).toEqual({ oldPassword: 'old-pass', newPassword: 'new-pass' })
    expect(JSON.stringify(store.$state)).not.toContain('new-pass')
  })

  it('昵称与改密写操作互斥且重复提交只发送一次', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    await fillPassword()
    let finish
    server = (config) => new Promise((resolve) => { finish = () => resolve(ok(config, { ...currentUser, nickname: '新昵称' })) })
    await input('#profile-nickname', '新昵称')
    await submit('.profile-nickname-form')
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await submit('.profile-nickname-form')
    await submit('.profile-password-form')
    expect(requests.filter((request) => request.method === 'patch')).toHaveLength(1)
    expect(document.querySelector('#profile-new-password').disabled).toBe(true)
    finish()
    await vi.waitFor(() => expect(document.body.textContent).toContain('昵称已保存'))
  })

  it.each([[40302, 403, '无权限访问'], [40401, 404, '内容不存在'], [50001, 500, '操作失败']])('读取失败 %s 展示公共错误并可重试', async (code, status, text) => {
    server = (config) => fail(config, code, status)
    await setup('/profile', 'CUSTOMER')
    await vi.waitFor(() => expect(document.body.textContent).toContain(text))
    server = defaultServer
    document.querySelector('.cake-error-state button').click()
    await profileReady()
  })

  it('40102会话失效后清理并跳回带来源的登录页', async () => {
    server = (config) => fail(config, 40102, 401)
    await setup('/profile', 'CUSTOMER')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(router.currentRoute.value.query.redirect).toBe('/profile')
    expect(store.isAuthenticated).toBe(false)
  })

  it('旧会话改密成功不清除或跳走后来登录的新会话', async () => {
    await setup('/profile', 'CUSTOMER')
    await profileReady()
    let finish
    server = (config) => new Promise((resolve) => { finish = () => resolve(ok(config, null)) })
    await fillPassword()
    await submit('.profile-password-form')
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    store.saveLogin({ token: 'new-session-token', tokenType: 'Bearer', expiresAt: '2026-12-10T18:00:00+08:00', user: { ...user, nickname: '新会话' } })
    finish()
    await vi.waitFor(() => expect(document.querySelector('.profile-password-form button').disabled).toBe(false))
    expect(router.currentRoute.value.path).toBe('/profile')
    expect(store.token).toBe('new-session-token')
    expect(store.user.nickname).toBe('新会话')
  })
})

describe('账号表单严格字段和字符规则', () => {
  it('注册与改密归一化仅返回允许字段，Unicode昵称按字符计数', () => {
    const registration = registrationInput({ phone: user.phone, nickname: '😀'.repeat(30), password: 'new-pass', confirmPassword: 'new-pass', role: 'ADMIN', status: 0, merchantId: '9', tokenVersion: 8 })
    expect(registration.errors).toEqual({})
    expect(Object.keys(registration.payload)).toEqual(['phone', 'nickname', 'password'])
    const change = passwordChangeInput({ oldPassword: 'old-pass', newPassword: 'new-pass', confirmPassword: 'new-pass', role: 'ADMIN' })
    expect(change.payload).toEqual({ oldPassword: 'old-pass', newPassword: 'new-pass' })
  })
  it.each(['abc', 'bad pass', 'invisible\u200b', 'control\u0001'])('密码 %s 不通过前端格式校验', (password) => {
    expect(registrationInput({ phone: user.phone, nickname: '昵称', password, confirmPassword: password }).errors.password).toBeTruthy()
  })
})
