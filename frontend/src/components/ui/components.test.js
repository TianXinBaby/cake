import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import Button from './Button.vue'
import Card from './Card.vue'
import Form from './Form.vue'
import Input from './Input.vue'
import Select from './Select.vue'
import Table from './Table.vue'
import Pagination from './Pagination.vue'
import StatusTag from './StatusTag.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import EmptyState from './EmptyState.vue'
import LoadingState from './LoadingState.vue'
import ErrorState from './ErrorState.vue'
import CatalogConfirm from '../catalog/ConfirmDialog.vue'
import StatusConfirm from '../admin/StatusConfirm.vue'
import AdminPagination from '../admin/AdminPagination.vue'

let app
async function mount(component, props = {}, slots = {}) {
  document.body.innerHTML = '<button id="opener">打开</button><div id="probe"></div>'
  document.querySelector('#opener').focus()
  app = createApp({ render: () => h(component, props, slots) })
  app.mount('#probe')
  await nextTick()
}
function click(selector) { document.querySelector(selector).click() }
function key(value, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key: value, shiftKey, bubbles: true, cancelable: true })
  document.activeElement.dispatchEvent(event)
  return event
}
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = '' })

describe('Phase 9 表单与基础组件', () => {
  it('复用 Element Plus 按钮、卡片和文字状态；加载禁用阻止点击', async () => {
    const submit = vi.fn()
    const state = reactive({ loading: false })
    await mount(defineComponent({ setup: () => () => h(Card, { title: '商品信息' }, {
      default: () => [h(Button, { loading: state.loading, onClick: submit }, () => '保存'), h(StatusTag, { tone: 'success' }, () => '已完成')],
      footer: () => '数据来自订单快照',
    }) }))
    expect(document.querySelector('.el-card .cake-card-title').textContent).toBe('商品信息')
    expect(document.querySelector('.cake-status-tag.el-tag--success').textContent).toBe('已完成')
    click('.cake-button'); expect(submit).toHaveBeenCalledTimes(1)
    state.loading = true; await nextTick()
    expect(document.querySelector('.cake-button').disabled).toBe(true)
    expect(document.querySelector('.cake-button').textContent).toContain('正在处理…')
    click('.cake-button'); expect(submit).toHaveBeenCalledTimes(1)
  })

  it('neutral状态映射Element Plus info且保留中性状态语义，不产生无效prop警告', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await mount(StatusTag, { tone: 'neutral', label: '已取消' })
    expect(document.querySelector('[data-tone="neutral"].el-tag--info').textContent).toBe('已取消')
    expect(warn).not.toHaveBeenCalled()
  })

  it('Button的type作为原生表单类型，submit点击触发表单而默认按钮不会提交', async () => {
    const submitted = vi.fn()
    await mount(defineComponent({ setup: () => () => h(Form, { onSubmit: submitted }, () => [
      h(Button, { variant: 'primary', type: 'submit' }, () => '应用范围'),
      h(Button, {}, () => '取消'),
    ]) }))
    const [submit, cancel] = document.querySelectorAll('.cake-button')
    expect(submit.type).toBe('submit')
    expect(submit.classList.contains('el-button--primary')).toBe(true)
    expect(cancel.type).toBe('button')
    cancel.click(); expect(submitted).not.toHaveBeenCalled()
    submit.click(); expect(submitted).toHaveBeenCalledTimes(1)
  })

  it('表单字段关联唯一标签、帮助和全部fieldErrors；输入仍保留并双向更新', async () => {
    const state = reactive({ name: '已输入名称', fieldErrors: { name: ['名称太长', '请缩短名称'] }, busy: false })
    const submitted = vi.fn()
    await mount(defineComponent({ setup: () => () => h(Form, { fieldErrors: state.fieldErrors, busy: state.busy, onSubmit: submitted }, () => [
      h(Input, { name: 'name', label: '商品名称', hint: '最多60个字符', modelValue: state.name, 'onUpdate:modelValue': (value) => { state.name = value } }),
      h(Input, { name: 'other', label: '第二个名称' }),
      h(Button, { type: 'submit' }, () => '提交'),
    ]) }))
    const inputs = document.querySelectorAll('.cake-input input')
    expect(inputs[0].id).not.toBe(inputs[1].id)
    expect(document.querySelector(`label[for="${inputs[0].id}"]`).textContent).toBe('商品名称')
    expect(inputs[0].getAttribute('aria-invalid')).toBe('true')
    for (const id of inputs[0].getAttribute('aria-describedby').split(' ')) expect(document.getElementById(id)).not.toBeNull()
    expect(document.querySelector('[role="alert"]').textContent).toContain('请缩短名称')
    expect(inputs[0].value).toBe('已输入名称')
    inputs[0].value = '修正名称'; inputs[0].dispatchEvent(new Event('input', { bubbles: true })); await nextTick()
    expect(state.name).toBe('修正名称')
    state.fieldErrors = {}; await nextTick()
    expect(inputs[0].getAttribute('aria-invalid')).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    state.busy = true; await nextTick()
    expect(inputs[0].disabled).toBe(true)
    document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(submitted).not.toHaveBeenCalled()
    state.busy = false; await nextTick()
    document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(submitted).toHaveBeenCalledTimes(1)
  })

  it('Select真实combobox关联标签、必填和错误，修复后移除失效aria引用', async () => {
    const state = reactive({ fieldErrors: { status: ['请选择有效状态'] } })
    await mount(defineComponent({ setup: () => () => h(Select, { name: 'status', label: '状态', required: true, fieldErrors: state.fieldErrors, hint: '请选择', options: [{ value: 1, label: '启用' }, { value: 0, label: '停用', disabled: true }] }) }))
    const control = document.querySelector('input[role="combobox"]')
    expect(document.querySelector(`label[for="${control.id}"]`).textContent).toContain('状态')
    expect(control.getAttribute('aria-required')).toBe('true')
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(control.getAttribute('aria-describedby').split(' ')[1]).textContent).toBe('请选择有效状态')
    state.fieldErrors = {}; await nextTick()
    expect(control.getAttribute('aria-invalid')).toBeNull()
    expect(control.getAttribute('aria-describedby')).toBe(`${control.id}-hint`)
  })

  it('语义表格支持长名称、文本转义和cell slot；空和加载状态不会显示旧数据', async () => {
    const state = reactive({ rows: [{ id: '9007199254740993', name: '<img src=x onerror=alert(1)>长商品名称', price: '18.00' }], loading: false })
    await mount(defineComponent({ setup: () => () => h(Table, { caption: '本店商品', columns: [{ key: 'name', label: '名称' }, { key: 'price', label: '金额' }], rows: state.rows, loading: state.loading }, { 'cell-price': ({ value }) => h('strong', `¥${value}`) }) }))
    expect(document.querySelector('th').scope).toBe('col')
    expect(document.querySelector('caption').textContent).toBe('本店商品')
    expect(document.querySelector('td').textContent).toContain('<img')
    expect(document.querySelector('table img')).toBeNull()
    expect(document.querySelector('td strong').textContent).toBe('¥18.00')
    state.loading = true; await nextTick()
    expect(document.querySelector('.cake-loading-state')).not.toBeNull()
    expect(document.querySelector('tbody').textContent).not.toContain('长商品名称')
    state.loading = false; state.rows = []; await nextTick()
    expect(document.querySelector('.cake-empty-state').textContent).toContain('暂无数据')
    expect(document.querySelector('tbody td').colSpan).toBe(2)
  })

  it.each([Pagination, AdminPagination])('分页兼容既有接口，限制边界并禁止加载时触发', async (component) => {
    const page = vi.fn(); const size = vi.fn()
    const props = reactive({ page: 1, size: 10, total: 21, disabled: false, onPage: page, onSize: size })
    await mount(component, props)
    expect(document.querySelector('.admin-pagination button').disabled).toBe(true)
    document.querySelectorAll('.admin-pagination button')[1].click()
    expect(page).toHaveBeenLastCalledWith(2)
    const select = document.querySelector('[aria-label="每页条数"]')
    select.value = '20'; select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(size).toHaveBeenLastCalledWith(20)
    props.disabled = true; await nextTick()
    select.value = '50'; select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(size).toHaveBeenCalledTimes(1)
    props.disabled = false; props.page = 3; await nextTick()
    expect(document.querySelectorAll('.admin-pagination button')[1].disabled).toBe(true)
  })

  it.each([Pagination, AdminPagination])('total异步缩小到当前页之前，上一页仍逐页回退并最终停在第一页', async (component) => {
    const page = vi.fn()
    const props = reactive({ page: 4, size: 10, total: 41, disabled: false, onPage: page })
    await mount(component, props)
    props.total = 11; await nextTick()
    const [previous, next] = document.querySelectorAll('.admin-pagination button')
    expect(previous.disabled).toBe(false)
    expect(next.disabled).toBe(true)
    previous.click(); expect(page).toHaveBeenLastCalledWith(3)
    props.page = 3; await nextTick()
    previous.click(); expect(page).toHaveBeenLastCalledWith(2)
    props.page = 2; props.total = 0; await nextTick()
    previous.click(); expect(page).toHaveBeenLastCalledWith(1)
    props.page = 1; await nextTick()
    expect(previous.disabled).toBe(true)
    expect(next.disabled).toBe(true)
    previous.click(); expect(page).toHaveBeenCalledTimes(3)
  })
})

describe('Phase 9 确认与取消交互', () => {
  it.each([ConfirmDialog, CatalogConfirm, StatusConfirm])('兼容调用层确认/取消文字，焦点进入、Tab圈定、Escape及卸载恢复', async (component) => {
    const cancel = vi.fn()
    await mount(component, { title: '确认停用', description: '历史订单保留', onCancel: cancel })
    const controls = document.querySelectorAll('.dialog-actions button')
    expect(document.activeElement).toBe(controls[0])
    expect(document.querySelector('[role="dialog"]').getAttribute('aria-labelledby')).toBe(document.querySelector('.status-dialog h2').id)
    expect(key('Tab', true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(controls[1])
    expect(key('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(controls[0])
    key('Escape'); expect(cancel).toHaveBeenCalledTimes(1)
    app.unmount(); app = undefined
    await nextTick()
    expect(document.activeElement.id).toBe('opener')
  })

  it('同步确认锁防止父busy尚未更新前的双提交，忙碌阻止关闭，失败允许重试', async () => {
    const confirm = vi.fn(); const cancel = vi.fn()
    const props = reactive({ title: '确认删除', busy: false, onConfirm: confirm, onCancel: cancel })
    await mount(ConfirmDialog, props, { default: () => h('p', '本次删除不能撤销') })
    const confirmButton = document.querySelector('.primary-button')
    confirmButton.click(); confirmButton.click()
    key('Escape'); click('.dialog-actions button')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(cancel).not.toHaveBeenCalled()
    await nextTick()
    expect(confirmButton.disabled).toBe(true)
    props.busy = true; await nextTick()
    props.busy = false; props.error = '请求失败，请重试'; await nextTick()
    expect(confirmButton.disabled).toBe(false)
    confirmButton.click(); expect(confirm).toHaveBeenCalledTimes(2)
    expect(document.querySelector('.status-dialog').textContent).toContain('本次删除不能撤销')
  })

  it('禁用确认仍可取消；多个弹窗使用唯一标题且仅最上层处理Escape', async () => {
    const first = vi.fn(); const second = vi.fn()
    await mount(defineComponent({ setup: () => () => h('div', [
      h(ConfirmDialog, { title: '第一个', onCancel: first }),
      h(ConfirmDialog, { title: '第二个', disabled: true, onCancel: second }),
    ]) }))
    const titles = Array.from(document.querySelectorAll('.status-dialog h2')).map((node) => node.id)
    expect(new Set(titles).size).toBe(2)
    expect(document.querySelectorAll('.primary-button')[1].disabled).toBe(true)
    key('Escape')
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledExactlyOnceWith()
  })

  it('同时挂载多弹窗，关闭上层将焦点留给下层，全部关闭后才恢复页面入口', async () => {
    const state = reactive({ base: true, top: true })
    await mount(defineComponent({ setup: () => () => h('div', [
      state.base && h(ConfirmDialog, { title: '基础确认', onCancel: () => { state.base = false } }),
      state.top && h(ConfirmDialog, { title: '补充确认', onCancel: () => { state.top = false } }),
    ]) }))
    expect(document.querySelectorAll('[data-cake-dialog]')[1].contains(document.activeElement)).toBe(true)
    key('Escape'); await nextTick(); await nextTick()
    const remaining = document.querySelector('[data-cake-dialog]')
    expect(document.querySelectorAll('[data-cake-dialog]')).toHaveLength(1)
    expect(remaining.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).toBe(remaining.querySelector('.dialog-actions button'))
    key('Escape'); await nextTick(); await nextTick()
    expect(document.querySelector('[data-cake-dialog]')).toBeNull()
    expect(document.activeElement.id).toBe('opener')
  })

  it('StatusConfirm只展示status字段错误，保留历史过滤约定', async () => {
    await mount(StatusConfirm, { title: '确认启停', fieldErrors: { status: ['状态错误', '仅允许0或1'], _global: ['不显示内部字段'] } })
    expect(document.querySelector('.field-errors').textContent).toContain('仅允许0或1')
    expect(document.body.textContent).not.toContain('不显示内部字段')
  })
})

describe('Phase 9 反馈态与安全信息', () => {
  it('空状态和加载状态提供可朗读文案，保留可选操作与骨架', async () => {
    await mount(defineComponent({ setup: () => () => h('div', [
      h(EmptyState, { title: '暂无订单', description: '试试调整筛选条件' }, () => h('button', '重置筛选')),
      h(LoadingState, { label: '正在加载订单', skeleton: true, rows: 2 }),
    ]) }))
    expect(document.querySelector('.cake-empty-state[role="status"]').textContent).toContain('重置筛选')
    expect(document.querySelector('.cake-loading-state[aria-busy="true"]').textContent).toContain('正在加载订单')
    expect(document.querySelector('.el-skeleton')).not.toBeNull()
  })

  it.each([
    [{ status: 401 }, '登录已失效'], [{ code: 40302 }, '无权限访问'], [{ status: 404 }, '内容不存在'],
    [{ code: 40908 }, '数据已变化'], [{ status: 423 }, '当前操作暂不可用'], [{ code: 50001 }, '操作失败'],
  ])('安全映射HTTP或业务码%s且隐藏服务器内部细节', async (error, expected) => {
    await mount(ErrorState, { error: { ...error, message: 'private SQL credentials <script>internal</script>' } })
    expect(document.querySelector('[role="alert"]').textContent).toContain(expected)
    expect(document.body.textContent).not.toContain('private SQL')
    expect(document.querySelector('.cake-error-state button')).toBeNull()
  })

  it('仅调用方显式启用retry才展示重试，进行中禁止重试', async () => {
    const retry = vi.fn()
    const props = reactive({ error: { status: 500 }, retryable: true, retrying: false, onRetry: retry })
    await mount(ErrorState, props)
    click('.cake-error-state button'); expect(retry).toHaveBeenCalledTimes(1)
    props.retrying = true; await nextTick()
    click('.cake-error-state button'); expect(retry).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.cake-error-state button').textContent).toContain('正在重试…')
  })
})
