import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { AxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import { createApplication } from '../application.js'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'

const audio = vi.hoisted(() => ({ enable: vi.fn(), play: vi.fn(), dispose: vi.fn() }))
vi.mock('./orderSound.js', () => ({ createOrderSound: () => audio }))
const originalAdapter = http.defaults.adapter
const merchant = { id: '2', role: 'MERCHANT', status: 1, merchantId: '5', nickname: '本店' }
let app, router, store, orders, requests, override
function order(id, status = 7) {
  return { id: String(id), orderNo: `ORDER${id}`, userId: '3', merchantId: '5', status, orderType: 1,
    receiver: '顾客', phone: '13800138002', address: '本店配送地址', remark: '少糖', totalAmount: '123.45',
    createTime: '2026-12-11T09:00:00.000+08:00', allowedActions: status === 7 ? ['accept', 'cancel'] : [],
    items: [{ id: '1', productName: `历史商品${id}`, productSpec: '6寸快照', quantity: 2, price: '61.725', subtotal: '123.45' }] }
}
function ok(config, data) { return { config, status: 200, headers: {}, data: JSON.stringify({ code: 200, msg: 'success', data }) } }
function reply(config) {
  if (config.url === '/users/me') return ok(config, merchant)
  if (config.url === '/merchant/orders') {
    const p = config.params
    const rows = orders.filter((item) => p.status === undefined || item.status === Number(p.status))
    return ok(config, { records: rows.slice((p.page - 1) * p.size, p.page * p.size), total: rows.length, page: p.page, size: p.size })
  }
  const id = config.url.split('/')[3]
  return ok(config, orders.find((item) => item.id === id))
}
async function settle() { for (let i = 0; i < 100; i++) { await Promise.resolve(); await nextTick() } }
async function setup(path = '/merchant/orders') {
  const application = createApplication({ history: createMemoryHistory() })
  app = application.app; router = application.router; store = useAuthStore(application.pinia)
  store.saveLogin({ token: 'current-merchant', tokenType: 'Bearer', user: merchant })
  await router.isReady(); await router.push(path)
  document.body.innerHTML = '<div id="refresh-app"></div>'; app.mount('#refresh-app'); await settle()
}
async function advance(ms = 3000) { await vi.advanceTimersByTimeAsync(ms); await settle() }
async function input(selector, value, type = 'input') {
  const el = document.querySelector(selector); el.value = value; el.dispatchEvent(new Event(type, { bubbles: true })); await nextTick()
}
function notices() { return [...document.querySelectorAll('[data-order-notice]')] }
function scanRequests() { return requests.filter((config) => config.url === '/merchant/orders' && config.params.size === 100) }
function submit(selector) { document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) }

beforeEach(() => {
  vi.useFakeTimers(); orders = [order('77')]; requests = []; override = null
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  audio.enable.mockReset().mockResolvedValue(true); audio.play.mockReset().mockReturnValue(true); audio.dispose.mockReset()
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return override ? override(config) : reply(config) }
})
afterEach(() => { app?.unmount(); app = null; http.defaults.adapter = originalAdapter; vi.useRealTimers(); document.body.innerHTML = '' })

describe('UI-05 自动刷新及待接单提醒', () => {
  it('首次完整历史队列只建基线，3秒后自动读且不重复提醒，不执行写操作', async () => {
    await setup()
    expect(notices()).toHaveLength(0)
    expect(document.querySelector('[data-waiting-count]').textContent).toContain('1')
    expect(document.querySelector('[data-last-updated]').textContent).not.toContain('尚未')
    expect(scanRequests()).toHaveLength(1)
    await advance(2999); expect(scanRequests()).toHaveLength(1)
    await advance(1); expect(scanRequests()).toHaveLength(2)
    expect(notices()).toHaveLength(0)
    expect(requests.every((config) => config.method === 'get')).toBe(true)
    expect(audio.enable).not.toHaveBeenCalled(); expect(audio.play).not.toHaveBeenCalled()
  })

  it('待付款不提醒且不标记，支付进入7后显示编号快照金额和查看入口', async () => {
    await setup(); orders.unshift(order('88', 0)); await advance()
    expect(notices()).toHaveLength(0)
    orders[0].status = 7; orders[0].allowedActions = ['accept', 'cancel']; await advance()
    expect(notices()).toHaveLength(1)
    expect(notices()[0].textContent).toContain('ORDER88')
    expect(notices()[0].textContent).toContain('历史商品88（6寸快照）× 2')
    expect(notices()[0].textContent).toContain('¥123.45')
    expect(document.querySelector('[data-waiting-count]').textContent).toContain('2')
    notices()[0].querySelector('button').click(); await settle()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('ORDER88')
    await advance(); expect(notices()).toHaveLength(1)
  })

  it('提醒关闭后不再弹出，离开待接单再返回也不重复播放', async () => {
    await setup(); document.querySelector('[data-toggle-sound]').click(); await settle()
    orders.unshift(order('88')); await advance()
    expect(audio.play).toHaveBeenCalledTimes(1)
    notices()[0].querySelectorAll('button')[1].click(); await nextTick()
    orders[0].status = 1; await advance(); orders[0].status = 7; await advance()
    expect(notices()).toHaveLength(0); expect(audio.play).toHaveBeenCalledTimes(1)
    document.querySelector('[data-toggle-sound]').click(); await settle()
    orders.unshift(order('99')); await advance(); expect(audio.play).toHaveBeenCalledTimes(1)
    expect(notices()[0].textContent).toContain('ORDER99')
  })

  it('用户开启声音被拒或播放失败均保留页面提醒和刷新', async () => {
    await setup(); audio.enable.mockResolvedValue(false)
    document.querySelector('[data-toggle-sound]').click(); await settle()
    expect(document.body.textContent).toContain('浏览器暂未允许提示音')
    orders.unshift(order('88')); await advance(); expect(notices()).toHaveLength(1)
    expect(audio.play).not.toHaveBeenCalled()
    audio.enable.mockResolvedValue(true); audio.play.mockReturnValue(false)
    document.querySelector('[data-toggle-sound]').click(); await settle()
    orders.unshift(order('99')); await advance()
    expect(notices()).toHaveLength(2); expect(document.body.textContent).toContain('提示音暂不可用')
    expect(document.querySelector('[data-refresh-error]')).toBeNull()
  })

  it('跨100条分页建立全量基线，非当前页历史订单不误提醒', async () => {
    orders = Array.from({ length: 105 }, (_, i) => order(i + 1))
    await setup()
    expect(scanRequests().map((c) => c.params.page)).toEqual([1, 2])
    expect(document.querySelector('[data-waiting-count]').textContent).toContain('105')
    expect(notices()).toHaveLength(0)
    orders.reverse(); await advance()
    expect(notices()).toHaveLength(0)
    orders.unshift(order('999')); await advance()
    expect(notices()).toHaveLength(1); expect(notices()[0].dataset.orderNotice).toBe('999')
  })

  it('自动刷新保留已应用分页筛选、未提交查询输入、打开详情和拒单草稿', async () => {
    orders.push(...Array.from({ length: 22 }, (_, i) => order(i + 100, 3)))
    await setup()
    document.querySelector('[data-action="detail"]').click(); await settle()
    document.querySelector('[data-action="cancel"]').click(); await nextTick()
    await input('#merchant-order-reason', '正在填写的拒单原因')
    await input('#merchant-orders-status', '3', 'change'); submit('.merchant-order-filters'); await settle()
    const next = [...document.querySelectorAll('button')].find((el) => el.textContent.trim() === '下一页'); next.click(); await settle()
    await input('#merchant-orders-no', '尚未提交的搜索')
    orders.unshift(order('88')); await advance()
    expect(document.querySelector('#merchant-orders-no').value).toBe('尚未提交的搜索')
    expect(document.querySelector('#merchant-orders-status').value).toBe('3')
    expect(document.querySelector('#merchant-order-reason').value).toBe('正在填写的拒单原因')
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('ORDER77')
    const view = requests.filter((c) => c.url === '/merchant/orders' && c.params.size === 10).at(-1)
    expect(view.params).toMatchObject({ page: 2, status: '3' }); expect(view.params.orderNo).toBeUndefined()
    expect(notices()).toHaveLength(1)
    expect(requests.every((c) => c.method === 'get')).toBe(true)
  })

  it('手动刷新使用已应用条件，暂停后定时不读、手动仍可读、恢复立即读', async () => {
    await setup(); document.querySelector('[data-toggle-refresh]').click(); await nextTick()
    const count = requests.length; await advance(6000); expect(requests).toHaveLength(count)
    expect(document.body.textContent).toContain('自动刷新已暂停')
    orders.unshift(order('88')); document.querySelector('[data-refresh-orders]').click(); await settle()
    expect(notices()).toHaveLength(1)
    document.querySelector('[data-toggle-refresh]').click(); await settle()
    expect(requests.length).toBeGreaterThan(count)
    expect(document.body.textContent).toContain('自动刷新中')
  })

  it('轮询网络失败保留列表且不连续弹错，恢复后继续提醒', async () => {
    await setup()
    override = (config) => { throw new AxiosError('private', 'ERR_NETWORK', config) }
    await advance(); await advance()
    expect(document.querySelector('[data-refresh-error]').textContent).toContain('网络连接异常')
    expect(document.querySelector('[data-order-id="77"]')).not.toBeNull()
    expect(ElMessage.error).not.toHaveBeenCalled()
    override = null; orders.unshift(order('88')); await advance()
    expect(notices()).toHaveLength(1); expect(document.querySelector('[data-refresh-error]')).toBeNull()
  })

  it('轮询未完成不重叠；隐藏取消旧请求，显示后立即更新且旧响应不覆盖', async () => {
    await setup(); let release, heldConfig
    override = (config) => {
      if (config.url === '/merchant/orders' && config.params.size === 10) {
        heldConfig = config
        return new Promise((resolve) => { release = () => resolve(ok(config, { records: [order('77', 0)], total: 1 })) })
      }
      return reply(config)
    }
    await advance(); const count = requests.length; await advance(9000); expect(requests).toHaveLength(count)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))
    expect(heldConfig.signal.aborted).toBe(true)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange'))
    override = null; orders[0].status = 5; release(); await settle()
    expect(document.querySelector('[data-order-id="77"]').textContent).toContain('制作中')
    expect(document.querySelector('[data-order-id="77"]').textContent).not.toContain('待付款')
    expect(ElMessage.error).not.toHaveBeenCalled()
  })

  it('轮询更新已打开详情；退出清理并取消轮询', async () => {
    await setup(); document.querySelector('[data-action="detail"]').click(); await settle()
    orders[0].status = 5; orders[0].allowedActions = ['dispatch']; await advance()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('制作中')
    store.clearAuthentication(); await settle(); const count = requests.length
    await advance(9000); expect(requests).toHaveLength(count)
    expect(document.querySelector('.merchant-orders-page')).toBeNull()
    expect(audio.dispose).toHaveBeenCalled()
  })

  it('迟到的轮询详情不能覆盖后来手动打开的另一订单', async () => {
    orders.push(order('88')); await setup()
    document.querySelector('[data-order-id="77"] [data-action="detail"]').click(); await settle()
    let release, silent77 = 0
    override = (config) => {
      if (config.url === '/merchant/orders/77' && config.silentError && ++silent77 === 2) {
        return new Promise((resolve) => { release = () => resolve(ok(config, order('77', 0))) })
      }
      return reply(config)
    }
    await advance(); expect(release).toBeTypeOf('function')
    document.querySelector('[data-order-id="88"] [data-action="detail"]').click(); await settle()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('ORDER88')
    release(); await settle()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('ORDER88')
    expect(document.querySelector('.merchant-order-detail').textContent).not.toContain('ORDER77')
  })

  it('履约写入期间停止轮询，延迟旧列表被取消且不能覆盖接单后的状态', async () => {
    await setup(); let releaseRead, releaseWrite, heldConfig
    override = (config) => {
      if (config.url.endsWith('/accept')) return new Promise((resolve) => { releaseWrite = () => {
        orders[0].status = 1; orders[0].allowedActions = ['start', 'cancel']; resolve(reply(config))
      } })
      if (config.url === '/merchant/orders' && config.params.size === 10 && !heldConfig) {
        heldConfig = config
        return new Promise((resolve) => { releaseRead = () => resolve(ok(config, { records: [order('77', 7)], total: 1 })) })
      }
      return reply(config)
    }
    await advance()
    document.querySelector('[data-action="accept"]').click(); await nextTick(); submit('.merchant-order-confirm form'); await settle()
    expect(heldConfig.signal.aborted).toBe(true)
    const count = requests.length; await advance(9000); expect(requests).toHaveLength(count)
    releaseRead(); releaseWrite(); await settle()
    expect(document.querySelector('[data-order-id="77"]').textContent).toContain('待制作')
    expect(document.querySelector('[data-action="accept"]')).toBeNull()
    expect(requests.filter((c) => c.method === 'post')).toHaveLength(1)
  })

  it('URL商家ID不进入任何轮询或详情请求，Bearer沿用当前会话', async () => {
    await setup('/merchant/orders?merchantId=999'); await advance()
    const merchantReads = requests.filter((c) => c.url.startsWith('/merchant/'))
    expect(merchantReads.every((c) => !Object.hasOwn(c.params || {}, 'merchantId'))).toBe(true)
    expect(merchantReads.every((c) => c.headers.Authorization === 'Bearer current-merchant')).toBe(true)
    app.unmount(); app = null; const count = requests.length
    await advance(6000); expect(requests).toHaveLength(count)
  })

  it('后端报告账号禁用40301时清空会话并停止后续轮询', async () => {
    await setup()
    override = (config) => { throw new AxiosError('private', 'ERR_BAD_RESPONSE', config, null, {
      config, status: 403, headers: {}, data: { code: 40301, msg: '账号已被禁用，请联系管理员', data: null },
    }) }
    await advance(); expect(store.isAuthenticated).toBe(false)
    expect(document.querySelector('.merchant-orders-page')).toBeNull()
    const count = requests.length; await advance(9000); expect(requests).toHaveLength(count)
    expect(ElMessage.error).not.toHaveBeenCalled()
  })

  it('提醒摘要中途取消后收束为查看入口，不永久加载且不重复提醒', async () => {
    await setup(); orders.unshift(order('88')); let release, reads = 0
    override = (config) => {
      if (config.url === '/merchant/orders/88' && ++reads === 2) return new Promise((resolve) => { release = () => resolve(reply(config)) })
      return reply(config)
    }
    await advance(); expect(release).toBeTypeOf('function')
    expect(notices()[0].textContent).toContain('正在读取商品摘要')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))
    release(); await settle()
    expect(notices()).toHaveLength(1)
    expect(notices()[0].textContent).toContain('商品摘要暂不可用，请查看订单')
    expect(notices()[0].textContent).not.toContain('正在读取')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange'))
    override = null; await settle(); await advance()
    expect(notices()).toHaveLength(1)
    notices()[0].querySelector('button').click(); await settle()
    expect(document.querySelector('.merchant-order-detail').textContent).toContain('历史商品88')
  })
})
