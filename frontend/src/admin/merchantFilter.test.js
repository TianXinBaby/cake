import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import MerchantFilter from '../components/admin/MerchantFilter.vue'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const originalAdapter = http.defaults.adapter
let app
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; http.defaults.adapter = originalAdapter })
const record = (id, name, status = 1) => ({ id, name, status })
async function mount(handler, role = 'ADMIN') {
  const pinia = createPinia(), store = useAuthStore(pinia), selected = ref('')
  store.saveLogin({ token: 'filter-session', tokenType: 'Bearer', user: { id: '1', role, status: 1 } })
  http.defaults.adapter = async config => ({ status: 200, config, headers: {}, data: JSON.stringify({ code: 200, msg: 'success', data: await handler(config) }) })
  app = createApp({ render: () => h(MerchantFilter, { modelValue: selected.value, 'onUpdate:modelValue': value => { selected.value = value } }) })
  app.use(pinia); document.body.innerHTML = '<div id="filter-test"></div>'; app.mount('#filter-test'); await nextTick()
  return { store, selected }
}
function button(text) { return [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text) }
async function ready() { await nextTick(); await vi.waitFor(() => expect(document.querySelector('section').getAttribute('aria-busy')).toBe('false')) }
async function choose(text) {
  document.querySelector('.el-select__wrapper').click(); await nextTick()
  await vi.waitFor(() => expect([...document.querySelectorAll('.el-select-dropdown__item')].some(el => el.textContent.includes(text))).toBe(true))
  ;[...document.querySelectorAll('.el-select-dropdown__item')].find(el => el.textContent.includes(text)).click(); await nextTick()
}

describe('平台商家范围选择', () => {
  it('分页和每页条数均使用真实查询，不排除停用店；字符串大ID选择后可返回全平台', async () => {
    const seen = []
    const { selected } = await mount(config => {
      seen.push(config.params)
      return { records: [record('18446744073709551615', '历史店铺', 0)], page: config.params.page, size: config.params.size, total: 21 }
    })
    await ready(); expect(seen[0]).toMatchObject({ page: 1, size: 10 }); expect(seen[0].status).toBeUndefined()
    await choose('历史店铺（已停用）'); expect(selected.value).toBe('18446744073709551615')
    button('下一页').click(); await ready(); expect(seen.at(-1).page).toBe(2)
    const size = document.querySelector('select'); size.value = '20'; size.dispatchEvent(new Event('change', { bubbles: true })); await ready()
    expect(seen.at(-1)).toMatchObject({ page: 1, size: 20 })
    button('返回全平台').click(); await nextTick(); expect(selected.value).toBe('')
  })

  it('商家名称搜索重置分页，切换选项页保留已选商家', async () => {
    const seen = []
    await mount(config => {
      seen.push(config.params)
      return { records: [record(config.params.keyword ? '2' : '1', config.params.keyword ? '新匹配店' : '原选中店')], page: config.params.page, size: 10, total: 21 }
    })
    await ready(); await choose('原选中店')
    const input = document.querySelector('input:not([role="combobox"])'); input.value = '  新匹配  '; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick()
    button('查找商家').click(); await ready()
    expect(seen.at(-1)).toMatchObject({ page: 1, keyword: '新匹配' })
    await choose('原选中店'); expect(document.querySelector('.el-select').textContent).toContain('原选中店')
  })

  it('选项加载失败可重试，错误不回显内部信息', async () => {
    let failed = true
    await mount(config => { if (failed) throw new Error('private database stack'); return { records: [], total: 0, page: 1, size: 10 } })
    await ready(); expect(document.body.textContent).toContain('商家选项加载失败'); expect(document.body.textContent).not.toContain('private')
    failed = false; button('重试商家选项').click(); await ready(); expect(document.body.textContent).toContain('没有符合条件的商家')
  })

  it('翻页和新关键字失败后的重试保留失败页码，不回查旧页', async () => {
    const seen = []; let fail = false
    await mount(config => {
      seen.push(config.params)
      if (fail) throw new Error('temporary network failure')
      return { records: [record('1', '测试店铺')], total: 31, page: config.params.page, size: 10 }
    })
    await ready(); fail = true; button('下一页').click(); await ready()
    fail = false; button('重试商家选项').click(); await ready(); expect(seen.at(-1).page).toBe(2)
    button('下一页').click(); await ready(); expect(seen.at(-1).page).toBe(3)
    const input = document.querySelector('input:not([role="combobox"])'); input.value = '新店'; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick()
    fail = true; button('查找商家').click(); await ready(); expect(seen.at(-1).page).toBe(1)
    fail = false; button('重试商家选项').click(); await ready(); expect(seen.at(-1)).toMatchObject({ keyword: '新店', page: 1 })
  })

  it('非ADMIN不请求商家；会话更换后的迟到响应不显示旧数据', async () => {
    const handler = vi.fn(() => ({ records: [], total: 0, page: 1, size: 10 }))
    await mount(handler, 'CUSTOMER'); await ready(); expect(handler).not.toHaveBeenCalled()
    app.unmount(); app = null
    let resolve
    const { store } = await mount(() => new Promise(done => { resolve = done }))
    await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
    store.saveLogin({ token: 'new-session', tokenType: 'Bearer', user: { id: '2', role: 'ADMIN', status: 1 } }); await nextTick()
    resolve({ records: [record('3', '旧会话店铺')], total: 1, page: 1, size: 10 }); await ready()
    expect(document.body.textContent).not.toContain('旧会话店铺')
  })
})
