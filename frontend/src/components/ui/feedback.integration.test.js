import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import { AxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import http from '../../api/http.js'
import Form from './Form.vue'
import Input from './Input.vue'
import Button from './Button.vue'
import ErrorState from './ErrorState.vue'

const original = http.defaults.adapter
let app
afterEach(() => { app?.unmount(); app = undefined; http.defaults.adapter = original; document.body.innerHTML = ''; vi.restoreAllMocks() })
function mount() {
  const input = ref('保留输入'), error = ref(null), errors = ref({}), busy = ref(false)
  async function submit() {
    if (busy.value) return
    busy.value = true
    try { await http.post('/preview-submit', { name: input.value }); error.value = null; errors.value = {} }
    catch (failure) { error.value = failure; errors.value = failure.data?.fieldErrors || {} }
    finally { busy.value = false }
  }
  const root = document.createElement('div'); document.body.append(root)
  app = createApp({ render: () => h(Form, { label: '联动表单', fieldErrors: errors.value, busy: busy.value, onSubmit: submit }, { default: () => [
    h(Input, { name: 'name', label: '名称', modelValue: input.value, 'onUpdate:modelValue': (value) => { input.value = value } }),
    h(Button, { type: 'submit' }, () => '提交'),
    error.value ? h(ErrorState, { error: error.value, retryable: true, retrying: busy.value, onRetry: submit }) : null,
  ] }) })
  app.use(createPinia()); app.mount(root)
  return root
}
describe('真实请求层与公共反馈联动（内存适配器）', () => {
  it.each([[401, '登录已失效'], [403, '无权限访问'], [404, '内容不存在'], [409, '数据已变化'], [423, '当前操作暂不可用'], [500, '操作失败']])('HTTP %s显示明确反馈，输入保留且重试能恢复', async (status, text) => {
    vi.spyOn(ElMessage, 'error').mockImplementation(() => {})
    let failing = true
    http.defaults.adapter = async (config) => {
      if (failing) throw new AxiosError('failed', 'ERR_BAD_RESPONSE', config, null, { status, data: { code: status * 100 + 1, msg: 'internal-secret', data: null }, headers: {}, config })
      return { status: 200, data: { code: 200, msg: 'success', data: null }, headers: {}, config }
    }
    const root = mount()
    root.querySelector('button[type="submit"]').click()
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')?.textContent).toContain(text))
    expect(root.querySelector('input').value).toBe('保留输入')
    expect(root.textContent).not.toContain('internal-secret')
    failing = false
    root.querySelector('.cake-error-state button').click()
    await vi.waitFor(() => expect(root.querySelector('.cake-error-state')).toBeNull())
    expect(root.querySelector('input').value).toBe('保留输入')
  })
  it('服务端fieldErrors关联实际输入，保留全部错误；pending期间双击只发一次', async () => {
    vi.spyOn(ElMessage, 'error').mockImplementation(() => {})
    let rejectRequest, calls = 0
    http.defaults.adapter = (config) => new Promise((resolve, reject) => {
      calls++; rejectRequest = () => reject(new AxiosError('invalid', 'ERR_BAD_REQUEST', config, null, { status: 400, data: { code: 40001, msg: '校验失败', data: { fieldErrors: { name: ['名称不可用', '请重新输入名称'] } } }, headers: {}, config }))
    })
    const root = mount(), button = root.querySelector('button[type="submit"]')
    button.click(); button.click()
    await vi.waitFor(() => expect(calls).toBe(1))
    await nextTick()
    expect(root.querySelector('input').disabled).toBe(true)
    rejectRequest()
    await vi.waitFor(() => expect(root.querySelector('input').getAttribute('aria-invalid')).toBe('true'))
    const errorId = root.querySelector('input').getAttribute('aria-describedby')
    expect(document.getElementById(errorId).textContent).toContain('名称不可用')
    expect(document.getElementById(errorId).textContent).toContain('请重新输入名称')
  })
})
