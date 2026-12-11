import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
const merchantUser = {
  id: '2', username: '13800138001', nickname: '店主', phone: '13800138001', role: 'MERCHANT', status: 1,
  merchantId: '5', createTime: '2026-11-28T10:00:00+08:00',
}
const categories = [
  { id: '9', merchantId: '5', name: '生日蛋糕', sort: 0, status: 1, createTime: '2026-11-28T10:00:00+08:00', updateTime: '2026-11-28T10:00:00+08:00' },
  { id: '10', merchantId: '5', name: '节日蛋糕', sort: 1, status: 0, createTime: '2026-11-28T10:00:00+08:00', updateTime: '2026-11-28T10:00:00+08:00' },
]
const offShelf = {
  id: '21', merchantId: '5', merchantName: '甜甜蛋糕店', categoryId: '9', categoryName: '生日蛋糕',
  name: '草莓奶油蛋糕', spec: '6寸', price: '128.00', stock: 3, image: '/images/cake-01.svg',
  description: '当日现做', status: 0, createTime: '2026-11-28T10:00:00.000+08:00', updateTime: '2026-11-28T10:00:00.000+08:00',
}
const listed = {
  ...offShelf, id: '22', name: '巧克力蛋糕', spec: '8寸', price: '168.00', stock: 0, status: 1,
}

let app, router, store, requests, server, currentUser, errorMessage

function ok(config, data, status = 200) {
  return { data: JSON.stringify({ code: 200, msg: 'success', data }), status, headers: {}, config }
}
function fail(config, code, status, data = null, msg = '参数错误') {
  throw new AxiosError('private internal detail', 'ERR_BAD_RESPONSE', config, null, {
    data: { code, msg, data }, status, headers: {}, config,
  })
}
function paged(records) { return { records, total: records.length, page: 1, size: 10 } }
function body(config) { return config.data === undefined ? undefined : JSON.parse(config.data) }
function match(config, pattern) { return typeof config.url === 'string' && pattern.test(config.url) }

function defaultServer(config) {
  if (config.url === '/users/me') return ok(config, currentUser)
  if (config.url === '/merchant/categories' && config.method === 'get') return ok(config, categories)
  if (config.url === '/merchant/products' && config.method === 'get') return ok(config, paged([listed, offShelf]))
  if (match(config, /^\/merchant\/products\/\d+$/) && config.method === 'get') {
    return ok(config, config.url.endsWith('22') ? listed : offShelf)
  }
  if (config.method === 'post' && config.url === '/merchant/products') {
    return ok(config, { ...offShelf, id: '30', ...body(config), status: 0 }, 201)
  }
  if (config.method === 'put' && match(config, /^\/merchant\/products\//)) {
    return ok(config, { ...offShelf, ...body(config) })
  }
  if (config.method === 'patch' && config.url.endsWith('/stock')) {
    const input = body(config)
    return ok(config, { id: '21', stock: input.expectedStock + input.delta, updateTime: '2026-11-28T11:00:00.000+08:00' })
  }
  if (config.method === 'patch' && config.url.endsWith('/status')) {
    return ok(config, { ...offShelf, status: body(config).status })
  }
  if (config.method === 'delete' && match(config, /^\/merchant\/products\//)) {
    return ok(config, { id: '21', deleted: true })
  }
  if (config.method === 'post' && config.url === '/merchant/categories') {
    return ok(config, { ...categories[0], id: '31', ...body(config) }, 201)
  }
  if (config.method === 'put' && match(config, /^\/merchant\/categories\//)) {
    return ok(config, { ...categories[0], ...body(config) })
  }
  if (config.method === 'patch' && match(config, /^\/merchant\/categories\/\d+\/status$/)) {
    return ok(config, { ...categories[0], status: body(config).status })
  }
  if (config.method === 'delete' && match(config, /^\/merchant\/categories\//)) {
    return ok(config, { id: '9', deleted: true })
  }
  return ok(config, null)
}

async function setup({ role = 'MERCHANT', serverRole = 'MERCHANT', authenticated = true, path = '/merchant/products' } = {}) {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app
  router = application.router
  store = useAuthStore(application.pinia)
  if (authenticated) {
    store.saveLogin({ token: 'merchant-session', tokenType: 'Bearer', user: { ...merchantUser, role } })
  }
  currentUser = { ...merchantUser, role: serverRole }
  await router.isReady()
  await router.push(path)
  document.body.innerHTML = '<div id="app"></div>'
  app.mount('#app')
  await nextTick()
}
async function ready(text) { await vi.waitFor(() => expect(document.body.textContent).toContain(text)) }
function button(text) {
  const found = Array.from(document.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, `button: ${text}`).toBeTruthy()
  return found
}
function rowButton(name, text) {
  const row = Array.from(document.querySelectorAll('.admin-table tbody tr'))
    .find((item) => item.textContent.includes(name))
  expect(row, `row: ${name}`).toBeTruthy()
  const found = Array.from(row.querySelectorAll('button')).find((item) => item.textContent.trim() === text)
  expect(found, `row button: ${text}`).toBeTruthy()
  return found
}
async function input(selector, value, event = 'input') {
  const field = document.querySelector(selector)
  expect(field, selector).toBeTruthy()
  field.value = value
  field.dispatchEvent(new Event(event, { bubbles: true }))
  await nextTick()
}
async function submit(selector) {
  document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await nextTick()
}

beforeEach(() => {
  requests = []
  server = defaultServer
  currentUser = merchantUser
  errorMessage = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('商家中心路由守卫', () => {
  it('未登录跳转登录页，不发送后台请求', async () => {
    await setup({ authenticated: false })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(document.body.textContent).toContain('账号登录')
    expect(requests).toHaveLength(0)
  })

  it('内存伪造商家角色，服务器当前角色不足仍无权限', async () => {
    await setup({ serverRole: 'CUSTOMER' })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问商家中心')
    expect(requests.map((item) => item.url)).toEqual(['/users/me'])
  })

  it('真实商家进入并显示已实现的经营导航', async () => {
    await setup()
    await ready(offShelf.name)
    expect(router.currentRoute.value.path).toBe('/merchant/products')
    expect(Array.from(document.querySelectorAll('aside a')).map((link) => link.getAttribute('href')))
      .toEqual(['/merchant/products', '/merchant/categories', '/merchant/orders', '/merchant/dashboard'])
  })

  it('鉴权401清理会话并跳转登录页', async () => {
    server = (config) => fail(config, 40102, 401, null, '认证失效')
    await setup()
    expect(store.isAuthenticated).toBe(false)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(document.body.textContent).toContain('账号登录')
  })
})

describe('UI-04 商家商品管理', () => {
  it('显示本店商品真实库存与上下架状态，筛选条件全部发送', async () => {
    await setup()
    await ready(offShelf.name)
    expect(document.body.textContent).toContain('¥128.00')
    expect(document.body.textContent).toContain('3 件')
    expect(document.body.textContent).toContain('已下架')
    expect(document.body.textContent).toContain('已上架')
    expect(document.body.textContent).toContain('本店编号：5')

    await input('#product-keyword', ' 蛋糕 ')
    await input('#product-category-filter', '9', 'change')
    await input('#product-status-filter', '0', 'change')
    button('查询').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products' && item.method === 'get')).toHaveLength(2))
    expect(requests.at(-1).params).toEqual({ page: 1, size: 10, categoryId: '9', status: 0, keyword: '蛋糕' })
  })

  it('新增商品本地校验、白名单提交并在成功后刷新', async () => {
    await setup()
    await ready(offShelf.name)
    button('新增商品').click()
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).not.toBeNull())
    await submit('.product-dialog form')
    expect(document.body.textContent).toContain('请选择本店分类')
    expect(document.body.textContent).toContain('商品名称不能为空')
    expect(document.body.textContent).toContain('单价不能为空')
    expect(requests.filter((item) => item.method === 'post')).toHaveLength(0)

    await input('#product-categoryId', '9', 'change')
    await input('#product-name', '  新蛋糕  ')
    await input('#product-spec', '标准份')
    await input('#product-price', '88.00')
    await input('#product-stock', '5')
    await input('#product-image', '/images/cake-02.svg')
    await input('#product-description', ' 新品介绍 ')
    await submit('.product-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).toBeNull())
    const post = requests.find((item) => item.method === 'post')
    expect(post.url).toBe('/merchant/products')
    expect(body(post)).toEqual({
      categoryId: '9', name: '新蛋糕', spec: '标准份', price: '88.00', stock: 5,
      image: '/images/cake-02.svg', description: '新品介绍',
    })
    expect(ElMessage.success).toHaveBeenCalledWith('商品已创建，当前为下架状态')
    expect(requests.filter((item) => item.url === '/merchant/products' && item.method === 'get')).toHaveLength(2)
  })

  it('后端字段错误就地显示并保留输入', async () => {
    await setup()
    await ready(offShelf.name)
    button('新增商品').click()
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).not.toBeNull())
    await input('#product-categoryId', '9', 'change')
    await input('#product-name', '保留名称')
    await input('#product-spec', '标准份')
    await input('#product-price', '10.00')
    await input('#product-stock', '1')
    server = (config) => config.method === 'post'
      ? fail(config, 40001, 400, { fieldErrors: { name: ['名称重复'], price: ['价格错误'], _global: ['忽略'] } })
      : defaultServer(config)
    await submit('.product-dialog form')
    await ready('名称重复')
    expect(document.body.textContent).toContain('价格错误')
    expect(document.body.textContent).not.toContain('忽略')
    expect(document.querySelector('#product-name').value).toBe('保留名称')
    expect(document.querySelector('.product-dialog')).not.toBeNull()
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it('编辑回显不含库存字段，提交不发送库存或状态', async () => {
    await setup()
    await ready(offShelf.name)
    rowButton(offShelf.name, '编辑').click()
    await vi.waitFor(() => expect(document.querySelector('#product-name')?.value).toBe(offShelf.name))
    expect(document.querySelector('#product-stock')).toBeNull()
    await input('#product-name', '改名蛋糕')
    await input('#product-price', '138.00')
    await submit('.product-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).toBeNull())
    const put = requests.find((item) => item.method === 'put')
    expect(put.url).toBe('/merchant/products/21')
    expect(body(put)).toEqual({
      categoryId: '9', name: '改名蛋糕', spec: '6寸', price: '138.00', image: '/images/cake-01.svg', description: '当日现做',
    })
    expect(body(put)).not.toHaveProperty('stock')
    expect(body(put)).not.toHaveProperty('status')
  })

  it('库存调整使用当前库存作为expectedStock并处理40911刷新', async () => {
    await setup()
    await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    expect(document.querySelector('#stock-expected').value).toBe('3')
    await input('#stock-delta', '5')
    await submit('.stock-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    const patch = requests.find((item) => item.url === '/merchant/products/21/stock')
    expect(body(patch)).toEqual({ delta: 5, expectedStock: 3 })
    expect(ElMessage.success).toHaveBeenCalledWith('库存已更新为 8 件')

    server = (config) => {
      if (config.method === 'patch' && config.url.endsWith('/stock')) {
        return fail(config, 40911, 409, null, '库存已变化，请刷新后重试')
      }
      if (config.method === 'get' && config.url === '/merchant/products/21') {
        return ok(config, { ...offShelf, stock: 7 })
      }
      return defaultServer(config)
    }
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '2')
    await submit('.stock-dialog form')
    await vi.waitFor(() => expect(document.body.textContent).toContain('当前库存 7 件'))
    expect(document.querySelector('#stock-expected').value).toBe('7')
  })

  it.each([[10, 110], [-10, 90], [-100, 0]])('库存100调整%s后显示服务器真实库存%s', async (delta, stock) => {
    let actualStock = 100
    server = (config) => {
      if (config.url === '/merchant/products' && config.method === 'get') {
        return ok(config, paged([{ ...offShelf, stock: actualStock }]))
      }
      if (config.url === '/merchant/products/21/stock' && config.method === 'patch') {
        actualStock = stock
        return ok(config, { id: '21', stock: actualStock, updateTime: '2026-12-08T11:00:00.000+08:00' })
      }
      return defaultServer(config)
    }
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    expect(document.querySelector('#stock-delta').hasAttribute('min')).toBe(false)
    expect(document.querySelector('.stock-dialog').textContent).toContain('正数增加、负数减少')
    expect(document.querySelector('.stock-dialog').textContent).toContain('0～2147483647')
    await input('#stock-delta', String(delta)); await submit('.stock-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    await vi.waitFor(() => expect(document.querySelector('.admin-table tbody tr').textContent).toContain(`${stock} 件`))
    const patch = requests.find((item) => item.url.endsWith('/stock'))
    expect(patch).toMatchObject({ method: 'patch', url: '/merchant/products/21/stock' })
    expect(body(patch)).toEqual({ delta, expectedStock: 100 })
    expect(ElMessage.success).toHaveBeenCalledExactlyOnceWith(`库存已更新为 ${stock} 件`)
    expect(requests.filter((item) => item.url === '/merchant/products' && item.method === 'get')).toHaveLength(2)
  })

  it.each([
    [100, '-101', '调整后库存不能为负数'], [100, '0', '增减量必须为非零整数'],
    [100, '1.5', '增减量必须为非零整数'], [100, '', '增减量必须为非零整数'],
    [2147483647, '1', '调整后库存超出上限'], [0, '2147483648', '增减量必须为非零整数'],
    [-1, '1', '原库存必须为非负整数'],
  ])('原库存%s增减%s无效时阻止请求并保留库存', async (stock, delta, message) => {
    server = (config) => config.url === '/merchant/products' && config.method === 'get'
      ? ok(config, paged([{ ...offShelf, stock }])) : defaultServer(config)
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', delta); await submit('.stock-dialog form')
    expect(document.querySelector('.stock-dialog').textContent).toContain(message)
    expect(document.querySelector('#stock-expected').value).toBe(String(stock))
    expect(requests.filter((item) => item.url.endsWith('/stock'))).toHaveLength(0)
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it('合法减库遇40911时保留增减量，以刷新后的expectedStock重试', async () => {
    let conflict = true
    let actualStock = 3
    server = (config) => {
      if (config.url === '/merchant/products/21/stock') {
        if (conflict) {
          actualStock = 7
          return fail(config, 40911, 409, null, '库存已变化，请刷新后重试')
        }
        actualStock = 5
        return ok(config, { id: '21', stock: actualStock })
      }
      if (config.url === '/merchant/products/21' && config.method === 'get') return ok(config, { ...offShelf, stock: actualStock })
      if (config.url === '/merchant/products' && config.method === 'get') return ok(config, paged([{ ...offShelf, stock: actualStock }]))
      return defaultServer(config)
    }
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '-2'); await submit('.stock-dialog form')
    await ready('当前库存 7 件，已刷新，请确认后重试')
    await vi.waitFor(() => expect(button('确认调整').disabled).toBe(false))
    expect(document.querySelector('#stock-delta').value).toBe('-2')
    expect(document.querySelector('#stock-expected').value).toBe('7')
    expect(document.querySelector('.admin-table tbody tr').textContent).toContain('3 件')
    expect(ElMessage.success).not.toHaveBeenCalled()
    conflict = false
    await submit('.stock-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    expect(requests.filter((item) => item.url.endsWith('/stock')).map(body)).toEqual([
      { delta: -2, expectedStock: 3 }, { delta: -2, expectedStock: 7 },
    ])
    await vi.waitFor(() => expect(document.querySelector('.admin-table tbody tr').textContent).toContain('5 件'))
  })

  it('减库等待网络结果期间防重复提交，失败后保留输入和原库存并允许重试', async () => {
    let rejectRequest
    server = (config) => config.url.endsWith('/stock')
      ? new Promise((resolve, reject) => { rejectRequest = () => reject(new AxiosError('private', 'ERR_NETWORK', config)) })
      : defaultServer(config)
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '-1')
    await submit('.stock-dialog form'); await submit('.stock-dialog form')
    await vi.waitFor(() => expect(requests.filter((item) => item.url.endsWith('/stock'))).toHaveLength(1))
    expect(button('正在提交…').disabled).toBe(true)
    expect(button('取消').disabled).toBe(true)
    expect(document.querySelector('#stock-delta').disabled).toBe(true)
    rejectRequest()
    await ready('网络连接异常，请稍后重试')
    await vi.waitFor(() => expect(button('确认调整').disabled).toBe(false))
    expect(document.querySelector('#stock-delta').value).toBe('-1')
    expect(document.querySelector('#stock-expected').value).toBe('3')
    expect(rowButton(offShelf.name, '库存').closest('tr').textContent).toContain('3 件')
    expect(ElMessage.success).not.toHaveBeenCalled()
    server = defaultServer
    await submit('.stock-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    expect(requests.filter((item) => item.url.endsWith('/stock'))).toHaveLength(2)
    expect(ElMessage.success).toHaveBeenCalledExactlyOnceWith('库存已更新为 2 件')
  })

  it('上下架需确认，分类禁用时显示40913且不假报成功', async () => {
    await setup()
    await ready(offShelf.name)
    rowButton(offShelf.name, '上架').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    expect(document.querySelector('[role="dialog"]').textContent).toContain('分类必须处于启用状态')
    server = (config) => config.method === 'patch' && config.url.endsWith('/status')
      ? fail(config, 40913, 409, null, '请先启用商品分类')
      : defaultServer(config)
    button('确认上架').click()
    await ready('请先启用商品分类')
    expect(requests.filter((item) => item.method === 'patch')).toHaveLength(1)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(ElMessage.success).not.toHaveBeenCalled()
    button('取消').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
  })

  it('删除有历史引用时显示40910并保留弹窗', async () => {
    await setup()
    await ready(offShelf.name)
    rowButton(offShelf.name, '删除').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    expect(document.querySelector('[role="dialog"]').textContent).toContain('只能下架')
    server = (config) => config.method === 'delete'
      ? fail(config, 40910, 409, null, '商品已有历史订单，请使用下架')
      : defaultServer(config)
    button('确认删除').click()
    await ready('商品已有历史订单，请使用下架')
    expect(requests.find((item) => item.method === 'delete').url).toBe('/merchant/products/21')
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it.each([[40401, 404, '商品不存在或不属于本店'], [40302, 403, '无权限访问商品']])(
    '详情读取失败%s时不使用旧行打开编辑表单，也不提交更新', async (code, status, message) => {
      await setup(); await ready(offShelf.name)
      server = (config) => config.method === 'get' && config.url === '/merchant/products/21'
        ? fail(config, code, status, null, message) : defaultServer(config)
      rowButton(offShelf.name, '编辑').click()
      await ready(`商品详情读取失败：${message}`)
      expect(document.querySelector('.product-dialog')).toBeNull()
      expect(requests.filter((item) => item.method === 'put')).toHaveLength(0)
      expect(ElMessage.success).not.toHaveBeenCalled()
    },
  )

  it('详情读取401时清理认证并转登录，禁止用旧行继续编辑', async () => {
    await setup(); await ready(offShelf.name)
    server = (config) => config.url === '/merchant/products/21'
      ? fail(config, 40102, 401, null, '认证失效') : defaultServer(config)
    rowButton(offShelf.name, '编辑').click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(store.isAuthenticated).toBe(false)
    expect(document.querySelector('.product-dialog')).toBeNull()
    expect(requests.filter((item) => item.method === 'put')).toHaveLength(0)
  })

  it('旧会话延迟详情不会在新会话中打开旧商家的编辑表单', async () => {
    let resolveDetail
    await setup(); await ready(offShelf.name)
    server = (config) => config.url === '/merchant/products/21'
      ? new Promise((resolve) => { resolveDetail = () => resolve(ok(config, offShelf)) }) : defaultServer(config)
    rowButton(offShelf.name, '编辑').click()
    await vi.waitFor(() => expect(resolveDetail).toBeTypeOf('function'))
    store.saveLogin({ token: 'another-merchant-session', user: { ...merchantUser, merchantId: '99' } })
    resolveDetail()
    await nextTick(); await nextTick()
    expect(document.querySelector('.product-dialog')).toBeNull()
  })

  it('旧会话延迟分类响应不进入新会话的本店分类选项', async () => {
    let resolveCategories
    server = (config) => config.url === '/merchant/categories'
      ? new Promise((resolve) => { resolveCategories = () => resolve(ok(config, categories)) }) : defaultServer(config)
    await setup(); await ready(offShelf.name)
    await vi.waitFor(() => expect(resolveCategories).toBeTypeOf('function'))
    store.saveLogin({ token: 'another-merchant-session', user: { ...merchantUser, merchantId: '99' } })
    resolveCategories()
    await nextTick(); await nextTick()
    // The protected layout may already have removed the old merchant page.
    // In either lifecycle state the delayed response must expose no old category.
    expect(Array.from(document.querySelectorAll('#product-category-filter option')).map((option) => option.value).filter(Boolean))
      .toEqual([])
    expect(document.querySelector('.product-dialog')).toBeNull()
  })

  it('库存40911后的刷新401仍转登录，不滞留过期会话的弹窗', async () => {
    await setup(); await ready(offShelf.name)
    server = (config) => {
      if (config.url.endsWith('/stock')) return fail(config, 40911, 409, null, '库存已变化')
      if (config.url === '/merchant/products/21') return fail(config, 40102, 401, null, '认证失效')
      return defaultServer(config)
    }
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '-1'); await submit('.stock-dialog form')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'))
    expect(store.isAuthenticated).toBe(false)
    expect(document.querySelector('.stock-dialog')).toBeNull()
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it.each(['新增商品', '库存'])('%s复用公共确认框的焦点进入、Tab圈定、Escape和焦点恢复', async (action) => {
    await setup(); await ready(offShelf.name)
    const opener = action === '库存' ? rowButton(offShelf.name, '库存') : button('新增商品')
    opener.focus(); opener.click()
    await vi.waitFor(() => expect(document.querySelector('[data-cake-dialog]')).not.toBeNull())
    const dialog = document.querySelector('[data-cake-dialog]')
    const controls = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'))
    await vi.waitFor(() => expect(document.activeElement).toBe(controls[0]))
    controls.at(-1).focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(controls[0])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(document.querySelector('[data-cake-dialog]')).toBeNull())
    await vi.waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('产品创建待响应期间两次表单提交只发一次，失败保留输入可重试', async () => {
    let rejectCreate
    await setup(); await ready(offShelf.name)
    button('新增商品').click()
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).not.toBeNull())
    await input('#product-categoryId', '9', 'change')
    await input('#product-name', '保留新品'); await input('#product-spec', '6寸'); await input('#product-price', '19.90')
    server = (config) => config.method === 'post'
      ? new Promise((resolve, reject) => { rejectCreate = () => reject(new AxiosError('private', 'ERR_NETWORK', config)) }) : defaultServer(config)
    await submit('.product-dialog form'); await submit('.product-dialog form')
    await vi.waitFor(() => expect(requests.filter((item) => item.method === 'post')).toHaveLength(1))
    expect(button('正在保存…').disabled).toBe(true)
    expect(button('取消').disabled).toBe(true)
    rejectCreate()
    await ready('网络连接异常，请稍后重试')
    expect(document.querySelector('#product-name').value).toBe('保留新品')
    server = defaultServer
    button('创建').click()
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).toBeNull())
    expect(requests.filter((item) => item.method === 'post')).toHaveLength(2)
  })

  it('篡改URL查询merchantId不会转发给本店商品或分类API', async () => {
    await setup({ path: '/merchant/products?merchantId=99' }); await ready(offShelf.name)
    const catalogReads = requests.filter((item) => item.url.startsWith('/merchant/'))
    expect(catalogReads.length).toBeGreaterThan(0)
    for (const request of catalogReads) expect(request.params).not.toHaveProperty('merchantId')
    expect(document.body.textContent).toContain('本店编号：5')
  })
})

describe('UI-11 商家分类管理', () => {
  it('显示本店分类并按状态筛选', async () => {
    await setup({ path: '/merchant/categories' })
    await ready('生日蛋糕')
    expect(document.body.textContent).toContain('节日蛋糕')
    expect(document.body.textContent).toContain('2026-11-28 10:00')
    await input('#category-status-filter', '0', 'change')
    button('查询').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/categories')).toHaveLength(2))
    expect(requests.at(-1).params).toEqual({ status: 0 })
  })

  it('新增分类提交名称与排序，重复名称就地提示', async () => {
    await setup({ path: '/merchant/categories' })
    await ready('生日蛋糕')
    button('新增分类').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).not.toBeNull())
    await submit('.category-dialog form')
    expect(document.body.textContent).toContain('分类名称不能为空')
    await input('#category-name', '新品分类')
    await input('#category-sort', '4')
    await submit('.category-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    const post = requests.find((item) => item.method === 'post')
    expect(body(post)).toEqual({ name: '新品分类', sort: 4 })

    server = (config) => config.method === 'post'
      ? fail(config, 40901, 409, { fieldErrors: { name: ['分类名称已存在'] } })
      : defaultServer(config)
    button('新增分类').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).not.toBeNull())
    await input('#category-name', '生日蛋糕')
    await submit('.category-dialog form')
    await ready('分类名称已存在')
    expect(document.querySelector('.category-dialog')).not.toBeNull()
  })

  it('编辑分类只发送名称与排序', async () => {
    await setup({ path: '/merchant/categories' })
    await ready('生日蛋糕')
    rowButton('生日蛋糕', '编辑').click()
    await vi.waitFor(() => expect(document.querySelector('#category-name')?.value).toBe('生日蛋糕'))
    await input('#category-name', '改名分类')
    await input('#category-sort', '6')
    await submit('.category-dialog form')
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    const put = requests.find((item) => item.method === 'put')
    expect(put.url).toBe('/merchant/categories/9')
    expect(body(put)).toEqual({ name: '改名分类', sort: 6 })
  })

  it('禁用有上架商品的分类显示40909并可取消', async () => {
    await setup({ path: '/merchant/categories' })
    await ready('生日蛋糕')
    rowButton('生日蛋糕', '禁用').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    server = (config) => config.method === 'patch'
      ? fail(config, 40909, 409, null, '分类仍有上架商品，请先下架')
      : defaultServer(config)
    button('确认禁用').click()
    await ready('分类仍有上架商品，请先下架')
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    button('取消').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
  })

  it('删除有商品的分类显示40909', async () => {
    await setup({ path: '/merchant/categories' })
    await ready('生日蛋糕')
    rowButton('生日蛋糕', '删除').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    server = (config) => config.method === 'delete'
      ? fail(config, 40909, 409, null, '分类仍有商品，请先处理所属商品')
      : defaultServer(config)
    button('确认删除').click()
    await ready('分类仍有商品，请先处理所属商品')
    expect(requests.find((item) => item.method === 'delete').url).toBe('/merchant/categories/9')
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('新增分类复用公共焦点圈定，校验失败后确认按钮可继续使用', async () => {
    await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
    const opener = button('新增分类')
    opener.focus(); opener.click()
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('category-name'))
    button('创建').click()
    await ready('分类名称不能为空')
    await vi.waitFor(() => expect(button('创建').disabled).toBe(false))
    expect(requests.filter((item) => item.method === 'post')).toHaveLength(0)
    button('创建').focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement.id).toBe('category-name')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    await vi.waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('新增分类防止重复提交，失败保留名称和排序并可重试', async () => {
    let rejectCreate
    await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
    button('新增分类').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).not.toBeNull())
    await input('#category-name', '季节新品'); await input('#category-sort', '8')
    server = (config) => config.method === 'post'
      ? new Promise((resolve, reject) => { rejectCreate = () => reject(new AxiosError('private', 'ERR_NETWORK', config)) }) : defaultServer(config)
    await submit('.category-dialog form'); await submit('.category-dialog form')
    await vi.waitFor(() => expect(requests.filter((item) => item.method === 'post')).toHaveLength(1))
    expect(button('正在保存…').disabled).toBe(true)
    rejectCreate()
    await ready('网络连接异常，请稍后重试')
    expect(document.querySelector('#category-name').value).toBe('季节新品')
    expect(document.querySelector('#category-sort').value).toBe('8')
    server = defaultServer
    button('创建').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    expect(requests.filter((item) => item.method === 'post')).toHaveLength(2)
  })

  it.each([['节日蛋糕', '启用', '确认启用', 1], ['生日蛋糕', '禁用', '确认禁用', 0]])(
    '%s%s等待响应时重复确认只发送一次且不携带merchantId', async (name, action, confirm, status) => {
      let resolveStatus
      await setup({ path: '/merchant/categories?merchantId=99' }); await ready('生日蛋糕')
      server = (config) => config.method === 'patch'
        ? new Promise((resolve) => { resolveStatus = () => resolve(ok(config, { ...categories[0], status })) }) : defaultServer(config)
      rowButton(name, action).click()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
      const confirmButton = button(confirm)
      confirmButton.click(); confirmButton.click()
      await vi.waitFor(() => expect(requests.filter((item) => item.method === 'patch')).toHaveLength(1))
      expect(body(requests.find((item) => item.method === 'patch'))).toEqual({ status })
      expect(button('取消').disabled).toBe(true)
      resolveStatus()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
      for (const request of requests.filter((item) => item.url.startsWith('/merchant/categories'))) {
        expect(request.params || {}).not.toHaveProperty('merchantId')
        if (request.data) expect(body(request)).not.toHaveProperty('merchantId')
      }
    },
  )
})

describe('Phase 11 商品与分类边界回归', () => {
  it('商品翻页保留筛选，变更筛选或每页条数返回第一页', async () => {
    server = (config) => config.url === '/merchant/products' && config.method === 'get'
      ? ok(config, { ...paged([offShelf]), total: 23, page: config.params.page, size: config.params.size })
      : defaultServer(config)
    await setup(); await ready(offShelf.name)
    await input('#product-keyword', '奶油')
    await input('#product-category-filter', '9', 'change')
    await input('#product-status-filter', '0', 'change')
    button('查询').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products')).toHaveLength(2))
    await vi.waitFor(() => expect(button('下一页').disabled).toBe(false))
    button('下一页').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products')).toHaveLength(3))
    await vi.waitFor(() => expect(button('下一页').disabled).toBe(false))
    expect(requests.at(-1).params).toEqual({ page: 2, size: 10, keyword: '奶油', categoryId: '9', status: 0 })
    await input('[aria-label="每页条数"]', '20', 'change')
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products')).toHaveLength(4))
    await vi.waitFor(() => expect(button('下一页').disabled).toBe(false))
    expect(requests.at(-1).params).toEqual({ page: 1, size: 20, keyword: '奶油', categoryId: '9', status: 0 })
    button('下一页').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products')).toHaveLength(5))
    await input('#product-keyword', '巧克力')
    button('查询').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products')).toHaveLength(6))
    expect(requests.at(-1).params).toEqual({ page: 1, size: 20, keyword: '巧克力', categoryId: '9', status: 0 })
  })

  it('库存冲突读取失败时只重读，关闭重开也不能沿旧库存直接重提', async () => {
    let refreshFails = true
    server = (config) => {
      if (config.url.endsWith('/stock')) return fail(config, 40911, 409, null, '库存已变化')
      if (config.url === '/merchant/products/21') {
        if (refreshFails) throw new AxiosError('private', 'ERR_NETWORK', config)
        return ok(config, { ...offShelf, stock: 7 })
      }
      return defaultServer(config)
    }
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '-1'); await submit('.stock-dialog form')
    await ready('重新获取成功并确认前不会提交调整')
    expect(document.querySelector('#stock-delta').value).toBe('-1')
    button('重新获取库存').click()
    await vi.waitFor(() => expect(requests.filter((item) => item.url === '/merchant/products/21')).toHaveLength(2))
    await vi.waitFor(() => expect(button('取消').disabled).toBe(false))
    expect(requests.filter((item) => item.url.endsWith('/stock'))).toHaveLength(1)
    button('取消').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(button('重新获取库存')).toBeTruthy())
    refreshFails = false
    await input('#stock-delta', '-1')
    button('重新获取库存').click()
    await ready('当前库存 7 件，已刷新，请确认后重试')
    expect(document.querySelector('#stock-expected').value).toBe('7')
    expect(requests.filter((item) => item.url.endsWith('/stock'))).toHaveLength(1)
    server = defaultServer
    button('确认调整').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).toBeNull())
    expect(requests.filter((item) => item.url.endsWith('/stock')).map(body)).toEqual([
      { delta: -1, expectedStock: 3 }, { delta: -1, expectedStock: 7 },
    ])
  })

  it('库存不足的后端40001保留输入和库存，不显示成功', async () => {
    await setup(); await ready(offShelf.name)
    rowButton(offShelf.name, '库存').click()
    await vi.waitFor(() => expect(document.querySelector('.stock-dialog')).not.toBeNull())
    await input('#stock-delta', '-2')
    server = (config) => config.url.endsWith('/stock')
      ? fail(config, 40001, 400, { fieldErrors: { delta: ['库存不足，请核实最新库存'] } }, '库存不足')
      : defaultServer(config)
    button('确认调整').click()
    await ready('库存不足，请核实最新库存')
    expect(document.querySelector('#stock-delta').value).toBe('-2')
    expect(document.querySelector('#stock-expected').value).toBe('3')
    expect(ElMessage.success).not.toHaveBeenCalled()
  })

  it('编辑详情读取期间禁用其他写入口，避免并列弹窗', async () => {
    let resolveDetail
    await setup(); await ready(offShelf.name)
    server = (config) => config.url === '/merchant/products/21'
      ? new Promise((resolve) => { resolveDetail = () => resolve(ok(config, offShelf)) }) : defaultServer(config)
    rowButton(offShelf.name, '编辑').click()
    await vi.waitFor(() => expect(resolveDetail).toBeTypeOf('function'))
    for (const action of ['编辑', '库存', '上架', '删除']) expect(rowButton(offShelf.name, action).disabled).toBe(true)
    expect(button('新增商品').disabled).toBe(true)
    rowButton(offShelf.name, '库存').click()
    expect(document.querySelector('.stock-dialog')).toBeNull()
    resolveDetail()
    await vi.waitFor(() => expect(document.querySelector('.product-dialog')).not.toBeNull())
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
  })

  it.each([[offShelf.name, '上架', '确认上架', 1], [listed.name, '下架', '确认下架', 0]])(
    '商品%s%s只提交status且重复确认仅写一次', async (name, action, confirm, status) => {
      let resolveStatus
      await setup(); await ready(offShelf.name)
      server = (config) => config.method === 'patch'
        ? new Promise((resolve) => { resolveStatus = () => resolve(ok(config, { ...offShelf, status })) }) : defaultServer(config)
      rowButton(name, action).click()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
      button(confirm).click(); button(confirm).click()
      await vi.waitFor(() => expect(requests.filter((item) => item.method === 'patch')).toHaveLength(1))
      expect(body(requests.find((item) => item.method === 'patch'))).toEqual({ status })
      expect(button('取消').disabled).toBe(true)
      resolveStatus()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    },
  )

  it('分类名称和排序校验不发送非法写请求，取消丢弃当前编辑内容', async () => {
    await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
    rowButton('生日蛋糕', '编辑').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).not.toBeNull())
    await input('#category-name', '分'.repeat(31)); await input('#category-sort', '-1')
    button('保存').click()
    await ready('分类名称长度不能超过30个字符')
    expect(document.body.textContent).toContain('排序必须为非负整数')
    expect(requests.filter((item) => item.method === 'put')).toHaveLength(0)
    button('取消').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    rowButton('生日蛋糕', '编辑').click()
    await vi.waitFor(() => expect(document.querySelector('#category-name')?.value).toBe('生日蛋糕'))
    expect(document.querySelector('#category-sort').value).toBe('0')
  })

  it('分类并发重名反馈保留编辑内容并可在纠正后重试', async () => {
    await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
    rowButton('生日蛋糕', '编辑').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).not.toBeNull())
    await input('#category-name', '其他窗口已创建的名称'); await input('#category-sort', '12')
    server = (config) => config.method === 'put'
      ? fail(config, 40901, 409, null, '分类名称已存在') : defaultServer(config)
    button('保存').click()
    await ready('分类名称已存在')
    expect(document.querySelector('#category-name').value).toBe('其他窗口已创建的名称')
    expect(document.querySelector('#category-sort').value).toBe('12')
    expect(ElMessage.success).not.toHaveBeenCalled()
    server = defaultServer
    await input('#category-name', '重新确认的名称')
    button('保存').click()
    await vi.waitFor(() => expect(document.querySelector('.category-dialog')).toBeNull())
    expect(requests.filter((item) => item.method === 'put').map(body)).toEqual([
      { name: '其他窗口已创建的名称', sort: 12 }, { name: '重新确认的名称', sort: 12 },
    ])
  })

  it.each([['禁用', '确认禁用', 'patch'], ['删除', '确认删除', 'delete']])(
    '分类在其他窗口被删除后%s显示40403且不伪报成功', async (action, confirm, method) => {
      await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
      rowButton('生日蛋糕', action).click()
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
      server = (config) => config.method === method
        ? fail(config, 40403, 404, null, '分类不存在或不属于本店') : defaultServer(config)
      button(confirm).click()
      await ready('分类不存在或不属于本店')
      expect(document.querySelector('[role="dialog"]')).not.toBeNull()
      expect(ElMessage.success).not.toHaveBeenCalled()
      expect(requests.filter((item) => item.method === method)).toHaveLength(1)
    },
  )

  it('删除空分类发送无请求体DELETE并在成功后刷新列表', async () => {
    await setup({ path: '/merchant/categories' }); await ready('生日蛋糕')
    rowButton('生日蛋糕', '删除').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    button('确认删除').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    const deleted = requests.find((item) => item.method === 'delete')
    expect(deleted.url).toBe('/merchant/categories/9')
    expect(deleted.data).toBeUndefined()
    expect(ElMessage.success).toHaveBeenCalledExactlyOnceWith('分类已删除')
    expect(requests.filter((item) => item.url === '/merchant/categories' && item.method === 'get')).toHaveLength(2)
  })

  it.each(['/merchant/products', '/merchant/categories'])('ADMIN不能通过%s冒用商家身份', async (path) => {
    await setup({ path, role: 'MERCHANT', serverRole: 'ADMIN' })
    expect(router.currentRoute.value.path).toBe('/')
    expect(document.body.textContent).toContain('无权限访问商家中心')
    expect(requests.map((item) => item.url)).toEqual(['/users/me'])
  })

  it.each(['/merchant/products', '/merchant/categories'])('%s旧会话创建成功响应不提示成功或刷新新商家数据', async (path) => {
    let resolveCreate
    await setup({ path }); await ready(path.endsWith('products') ? offShelf.name : '生日蛋糕')
    button(path.endsWith('products') ? '新增商品' : '新增分类').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
    if (path.endsWith('products')) {
      await input('#product-categoryId', '9', 'change')
      await input('#product-name', '旧店新商品'); await input('#product-spec', '6寸'); await input('#product-price', '19.90')
    } else await input('#category-name', '旧店新分类')
    server = (config) => config.method === 'post'
      ? new Promise((resolve) => { resolveCreate = () => resolve(ok(config, { id: '31' }, 201)) }) : defaultServer(config)
    button('创建').click()
    await vi.waitFor(() => expect(resolveCreate).toBeTypeOf('function'))
    const readsBeforeResponse = requests.filter((item) => item.method === 'get' && item.url.startsWith('/merchant/')).length
    store.saveLogin({ token: 'another-merchant-session', tokenType: 'Bearer', user: { ...merchantUser, merchantId: '99' } })
    resolveCreate()
    await nextTick(); await nextTick(); await nextTick()
    expect(ElMessage.success).not.toHaveBeenCalled()
    expect(requests.filter((item) => item.method === 'get' && item.url.startsWith('/merchant/'))).toHaveLength(readsBeforeResponse)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
