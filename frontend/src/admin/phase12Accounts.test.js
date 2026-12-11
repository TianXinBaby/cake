import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const id = '18446744073709551615'
const admin = { id: '1', username: '13800138000', nickname: '平台管理员', role: 'ADMIN', status: 1 }
const merchant = { id, userId: '9007199254740993', username: '13800138001', name: '详情店铺', phone: '13800138002', address: '第一行地址\n第二行地址', description: '<script>商家简介</script>', status: 1, createTime: '2026-12-11T01:02:03.000Z', updateTime: '2026-12-11T10:02:03.000+08:00' }
const customer = { id, username: '13800138003', phone: '13800138003', nickname: '详情顾客', role: 'CUSTOMER', status: 1, createTime: '2026-12-11T01:02:03.000Z' }
const internalFields = { password: 'hidden-password-sentinel', passwordHash: 'hidden-hash-sentinel', tokenVersion: 'hidden-version-sentinel', loginFailCount: 'hidden-failures-sentinel', lockedUntil: 'hidden-lock-sentinel', secret: 'hidden-secret-sentinel' }
let app, router, requests, server, merchants, customers

function ok(config, data, status = 200) { return { data: { code: 200, msg: 'success', data }, status, headers: {}, config } }
function fail(config, status, code, msg) {
  throw new AxiosError('internal adapter detail', 'ERR_BAD_RESPONSE', config, null, { data: { code, msg, data: null }, status, headers: {}, config })
}
function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, admin)
  if (config.method === 'get') return ok(config, { records: config.url === '/admin/users' ? customers : merchants, total: 21, page: config.params.page, size: config.params.size })
  return ok(config, config.url.startsWith('/admin/users') ? customers[0] : merchants[0], config.method === 'post' ? 201 : 200)
}
async function setup(path = '/admin/merchants') {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  router = application.router
  useAuthStore(application.pinia).saveLogin({ token: 'phase12-mock-admin', tokenType: 'Bearer', user: admin })
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await vi.waitFor(() => expect(document.querySelector('.admin-table tbody tr')?.textContent).toContain(path.endsWith('users') ? customer.nickname : merchant.name))
}
function button(text, scope = document) {
  const result = Array.from(scope.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(result, `button: ${text}`).toBeTruthy()
  return result
}
async function click(text, scope) { button(text, scope).click(); await nextTick() }
async function input(selector, value, type = 'input') {
  const control = document.querySelector(selector)
  control.value = value
  control.dispatchEvent(new Event(type, { bubbles: true }))
  await nextTick()
}
async function submit(selector) { document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await nextTick() }
async function fillMerchant() {
  for (const [field, value] of Object.entries({ accountPhone: '13800138005', nickname: '创建商家', password: 'test-pass', name: '创建店铺', phone: '13800138006', address: '测试地址', description: '' })) await input(`#merchant-${field}`, value)
}

beforeEach(() => {
  requests = []
  merchants = [{ ...merchant, ...internalFields }]
  customers = [{ ...customer, ...internalFields }]
  server = defaultServer
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })

describe('Phase 12 UI-14 商家管理补齐', () => {
  it('店名搜索、状态筛选与分页复用同一接口，账号手机号不替代店铺电话', async () => {
    await setup()
    const cells = document.querySelector('.admin-table tbody tr').querySelectorAll('td')
    expect(cells[1].textContent).toContain(merchant.username)
    expect(cells[2].textContent).toBe(merchant.phone)
    expect(cells[5].textContent).toBe('暂无数据')
    expect(cells[6].textContent).toContain('09:02:03')
    await input('#merchant-keyword', '  店铺%_  ')
    await input('#merchant-status', '0', 'change')
    await submit('.admin-filters')
    await vi.waitFor(() => expect(requests.at(-1).params).toEqual({ page: 1, size: 10, keyword: '店铺%_', status: 0 }))
    await vi.waitFor(() => expect(button('下一页').disabled).toBe(false))
    await click('下一页')
    await vi.waitFor(() => expect(requests.at(-1).params).toEqual({ page: 2, size: 10, keyword: '店铺%_', status: 0 }))
  })

  it('详情只读显示当前列表安全字段与北京时间，不产生不存在的详情请求', async () => {
    await setup()
    const opener = button('详情'); opener.focus()
    const count = requests.length
    await click('详情')
    const panel = document.querySelector('.merchant-detail')
    expect(panel.textContent).toContain(merchant.userId)
    expect(panel.textContent).toContain(merchant.username)
    expect(panel.textContent).toContain(merchant.phone)
    expect(panel.textContent).toContain('09:02:03')
    expect(panel.textContent).toContain('<script>商家简介</script>')
    expect(panel.querySelector('script')).toBeNull()
    for (const value of Object.values(internalFields)) expect(document.body.textContent).not.toContain(value)
    expect(requests).toHaveLength(count)
    expect(panel.contains(document.activeElement) || document.activeElement === panel).toBe(true)
    await click('关闭详情')
    expect(document.querySelector('.merchant-detail')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('重复账号反馈保留表单，仅重试单个创建接口，不创建半笔前端结果', async () => {
    await setup(); await click('创建商家'); await fillMerchant()
    server = (config) => config.method === 'post' ? fail(config, 409, 40901, '账号手机号已使用') : defaultServer(config)
    await submit('.merchant-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.merchant-dialog').textContent).toContain('账号手机号已使用'))
    expect(document.querySelector('#merchant-accountPhone').value).toBe('13800138005')
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(requests.filter((request) => request.method !== 'get')).toHaveLength(1)
    server = defaultServer
    await submit('.merchant-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.merchant-dialog')).toBeNull())
    expect(ElMessage.success).toHaveBeenCalledWith('商家账号和店铺创建成功')
    const writes = requests.filter((request) => request.method !== 'get')
    expect(writes.map((request) => request.url)).toEqual(['/admin/merchants', '/admin/merchants'])
    expect(JSON.parse(writes[1].data)).toEqual({ accountPhone: '13800138005', nickname: '创建商家', password: 'test-pass', name: '创建店铺', phone: '13800138006', address: '测试地址', description: '' })
  })

  it('创建整体失败时不报告成功、不发补偿写接口，保留可修改资料', async () => {
    await setup(); await click('创建商家'); await fillMerchant()
    server = (config) => config.method === 'post' ? fail(config, 500, 50001, 'private transaction detail') : defaultServer(config)
    await submit('.merchant-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.merchant-dialog').textContent).toContain('操作失败，请稍后重试'))
    expect(document.querySelector('#merchant-name').value).toBe('创建店铺')
    expect(document.body.textContent).not.toContain('private transaction detail')
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(requests.filter((request) => request.method !== 'get').map((request) => request.url)).toEqual(['/admin/merchants'])
  })

  it('店铺确认启停后重新查询真实状态，详情同步且没有账号启停或删除请求', async () => {
    await setup(); await click('详情'); await click('停用')
    expect(document.querySelector('[role="dialog"]').textContent).toContain('历史数据保留')
    expect(requests.filter((request) => request.method === 'patch')).toHaveLength(0)
    server = (config) => {
      if (config.method === 'patch') merchants = [{ ...merchants[0], status: 0 }]
      return defaultServer(config)
    }
    await click('确认')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    await vi.waitFor(() => expect(document.querySelector('.merchant-detail').textContent).toContain('停用'))
    expect(requests.filter((request) => request.method === 'patch').map((request) => request.url)).toEqual([`/admin/merchants/${id}/status`])
    expect(document.querySelector('.admin-table tbody tr').textContent).toContain('暂无数据')
    expect(document.body.textContent).not.toContain('删除')
    expect(requests.some((request) => request.method === 'delete')).toBe(false)
  })

  it('创建弹窗圈定Tab，Escape关闭并恢复焦点，再开不保留密码', async () => {
    await setup()
    const opener = button('创建商家'); opener.focus()
    await click('创建商家')
    expect(document.activeElement.id).toBe('merchant-accountPhone')
    await input('#merchant-password', 'test-pass')
    button('创建', document.querySelector('.merchant-dialog')).focus()
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    await nextTick()
    expect(document.activeElement.getAttribute('aria-label')).toBe('关闭表单')
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await nextTick()
    expect(document.querySelector('.merchant-dialog')).toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(opener))
    await click('创建商家')
    expect(document.querySelector('#merchant-password').value).toBe('')
  })

  it('离开商家页后迟到的创建结果不提示成功、不重查旧页面', async () => {
    await setup(); await click('创建商家'); await fillMerchant()
    let finish
    server = (config) => config.method === 'post' ? new Promise((resolve) => { finish = () => resolve(ok(config, merchant, 201)) }) : defaultServer(config)
    await submit('.merchant-dialog form')
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await router.push('/admin/users')
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('用户管理'))
    const before = requests.filter((request) => request.url === '/admin/merchants').length
    finish()
    await new Promise((resolve) => setTimeout(resolve, 10)); await nextTick()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(requests.filter((request) => request.url === '/admin/merchants')).toHaveLength(before)
    expect(document.querySelector('.merchant-dialog')).toBeNull()
  })
})

describe('Phase 12 UI-15 顾客详情与安全边界', () => {
  it('详情仅显示顾客公开字段，任意敏感响应字段不渲染且无角色/删除入口', async () => {
    await setup('/admin/users'); await click('详情')
    const panel = document.querySelector('.customer-detail')
    expect(panel.textContent).toContain(customer.nickname)
    expect(panel.textContent).toContain(customer.username)
    expect(panel.textContent).toContain('顾客')
    expect(panel.textContent).toContain('09:02:03')
    for (const value of Object.values(internalFields)) expect(document.body.textContent).not.toContain(value)
    expect(panel.querySelector('input, select, textarea')).toBeNull()
    expect(document.body.textContent).not.toMatch(/修改角色|删除账号|创建管理员|登录失败次数|tokenVersion|passwordHash/)
    expect(requests.map((request) => request.url)).toEqual(['/users/me', '/admin/users'])
  })

  it.each(['ADMIN', 'MERCHANT'])('错误返回%s记录时也不开放顾客启停或详情', async (role) => {
    customers = [{ ...customers[0], role }]
    await setup('/admin/users')
    expect(button('停用').disabled).toBe(true)
    expect(button('详情').disabled).toBe(true)
    await click('停用'); await click('详情')
    expect(document.querySelector('[role="dialog"], .customer-detail')).toBeNull()
    expect(requests.some((request) => request.method !== 'get')).toBe(false)
  })

  it('顾客确认启停只发status，返回后刷新列表及详情，不向前端暴露版本操作', async () => {
    await setup('/admin/users'); await click('详情'); await click('停用'); await click('取消')
    expect(requests.some((request) => request.method !== 'get')).toBe(false)
    await click('停用')
    server = (config) => {
      if (config.method === 'patch') customers = [{ ...customers[0], status: 0 }]
      return defaultServer(config)
    }
    await click('确认')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    await vi.waitFor(() => expect(document.querySelector('.customer-detail').textContent).toContain('停用'))
    const writes = requests.filter((request) => request.method !== 'get')
    expect(writes).toHaveLength(1)
    expect(writes[0].url).toBe(`/admin/users/${id}/status`)
    expect(JSON.parse(writes[0].data)).toEqual({ status: 0 })
    expect(requests.filter((request) => request.url === '/admin/users')).toHaveLength(2)
    expect(document.body.textContent).toContain('历史订单')
  })

  it('离开顾客页后迟到的启停结果不提示成功、不重查旧页面', async () => {
    await setup('/admin/users'); await click('停用')
    let finish
    server = (config) => config.method === 'patch' ? new Promise((resolve) => { finish = () => resolve(ok(config, { ...customer, status: 0 })) }) : defaultServer(config)
    await click('确认')
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await router.push('/admin/merchants')
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('商家管理'))
    const before = requests.filter((request) => request.url === '/admin/users').length
    finish()
    await new Promise((resolve) => setTimeout(resolve, 10)); await nextTick()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(requests.filter((request) => request.url === '/admin/users')).toHaveLength(before)
  })
})
