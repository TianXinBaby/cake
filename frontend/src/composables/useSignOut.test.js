import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { AxiosError } from 'axios'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/http.js'
import { useSignOut } from './useSignOut.js'

const originalAdapter = http.defaults.adapter
let app, controls, store, router, requests, server
const customer = { id: '1', username: '测试账号', role: 'CUSTOMER', status: 1 }
function ok(config) { return { status: 200, config, headers: {}, data: { code: 200, msg: 'success', data: null } } }
function fail(config, status, code, message) {
  throw new AxiosError('private response', 'ERR_BAD_RESPONSE', config, null, { status, config, headers: {}, data: { code, msg: message, data: null } })
}

async function mountControls() {
  const pinia = createPinia()
  store = useAuthStore(pinia)
  store.saveLogin({ token: 'original-session', tokenType: 'Bearer', user: customer })
  router = createRouter({ history: createMemoryHistory(), routes: ['/', '/login'].map((path) => ({ path, component: { render: () => null } })) })
  app = createApp({
    setup() {
      controls = [useSignOut(), useSignOut()]
      return () => h('div', controls.map((control) => h('button', { disabled: control.leaving.value, onClick: control.signOut }, '退出')))
    },
  })
  app.use(pinia).use(router)
  await router.isReady()
  document.body.innerHTML = '<div id="signout-test"></div>'
  app.mount('#signout-test')
}
beforeEach(() => {
  requests = []
  server = ok
  vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close() {} }))
  http.defaults.adapter = async (config) => { requests.push(config); return server(config) }
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  http.defaults.adapter = originalAdapter
})

describe('Phase 9 公共退出', () => {
  it('两个入口共用等待状态并发时只发送一次 API-11，成功回登录页', async () => {
    let finish
    server = (config) => new Promise((resolve) => { finish = () => resolve(ok(config)) })
    await mountControls()
    const pending = controls[0].signOut()
    await controls[1].signOut()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    await nextTick()
    expect(Array.from(document.querySelectorAll('button')).every((button) => button.disabled)).toBe(true)
    expect(requests[0]).toMatchObject({ method: 'post', url: '/auth/logout' })
    finish()
    await pending
    expect(store.isAuthenticated).toBe(false)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(controls[0].leaving.value).toBe(false)
  })

  it('网络错误保持当前会话和路径，并提供可见错误状态', async () => {
    server = () => { throw new AxiosError('private network detail', 'ERR_NETWORK') }
    await mountControls()
    await controls[0].signOut()
    expect(store.isAuthenticated).toBe(true)
    expect(router.currentRoute.value.path).toBe('/')
    expect(controls[0].signOutError.value).toBe('网络连接异常，请稍后重试')
    expect(controls[1].signOutError.value).toBe(controls[0].signOutError.value)
  })

  it('退出401按原请求层清理会话并回登录页', async () => {
    server = (config) => fail(config, 401, 40101, '认证失效')
    await mountControls()
    await controls[0].signOut()
    expect(store.isAuthenticated).toBe(false)
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it.each(['success', 'unauthorized', 'network'])('旧退出的 %s 响应不影响后来登录的新会话', async (outcome) => {
    let finish
    server = (config) => new Promise((resolve, reject) => {
      finish = () => {
        if (outcome === 'success') return resolve(ok(config))
        if (outcome === 'network') return reject(new AxiosError('private detail', 'ERR_NETWORK'))
        try { fail(config, 401, 40102, '认证失效') } catch (error) { reject(error) }
      }
    })
    await mountControls()
    const pending = controls[0].signOut()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    store.saveLogin({ token: 'new-session', tokenType: 'Bearer', user: { ...customer, nickname: '新会话' } })
    finish()
    await pending
    expect(store.token).toBe('new-session')
    expect(store.isAuthenticated).toBe(true)
    expect(router.currentRoute.value.path).toBe('/')
    expect(controls[0].signOutError.value).toBe('')
  })
})
