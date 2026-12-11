import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, KeepAlive, nextTick, reactive, ref } from 'vue'
import { formatAmount, formatBeijingTime, statisticsRangeErrors } from '../../utils/presentation.js'
import Amount from './Amount.vue'
import OrderStatus from './OrderStatus.vue'
import OrderTimeline from './OrderTimeline.vue'
import ProductSummary from './ProductSummary.vue'
import MerchantCard from './MerchantCard.vue'
import StatCard from './StatCard.vue'
import StatisticsRange from './StatisticsRange.vue'
import ChartContainer from './ChartContainer.vue'

let apps = []
function mount(component, props = {}, slots = {}) {
  const root = document.createElement('div')
  document.body.append(root)
  const state = reactive(props)
  const app = createApp({ render: () => h(component, state, slots) })
  app.mount(root)
  apps.push(app)
  return { root, state, app }
}
afterEach(() => {
  apps.forEach((app) => app.unmount())
  apps = []
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('金额、订单与商品公共展示', () => {
  it.each([
    ['9007199254740993.19', '9,007,199,254,740,993.19'], ['0', '0.00'], ['123.4', '123.40'],
    ['-12.05', '-12.05'], [null, '—'], ['1.999', '—'], ['1e6', '—'], [Infinity, '—'],
  ])('金额 %s 保留十进制精度或安全占位', (input, expected) => expect(formatAmount(input)).toBe(expected))

  it('金额包含屏幕阅读器标签，空值不伪装0元', () => {
    const { root } = mount(Amount, { value: null })
    expect(root.textContent).toBe('—')
    expect(root.querySelector('[aria-label]').getAttribute('aria-label')).toContain('暂无数据')
  })
  it.each([[0, '待付款'], [7, '待接单'], [1, '待制作'], [5, '制作中'], [2, '配送中'], [6, '待自提'], [3, '已完成'], [4, '已取消'], [99, '未知状态']])('状态%s有明确文本 %s', (status, text) => {
    expect(mount(OrderStatus, { status }).root.textContent).toBe(text)
  })
  it('北京时间展示不依赖客户端时区', () => {
    expect(formatBeijingTime('2026-12-10T00:30:00.000Z')).toContain('08:30:00')
    expect(formatBeijingTime('2026-12-10T08:30:00')).toContain('08:30:00')
    expect(formatBeijingTime(null)).toBe('—')
    expect(formatBeijingTime('invalid')).toBe('—')
  })
  it('取消时间线保留支付及接单事实，不补造完成事件', () => {
    const { root } = mount(OrderTimeline, { order: {
      createTime: '2026-12-10T08:00:00+08:00', payTime: '2026-12-10T08:01:00+08:00',
      acceptTime: '2026-12-10T08:02:00+08:00', cancelTime: '2026-12-10T08:03:00+08:00', cancelReason: '<script>说明</script>',
    } })
    expect([...root.querySelectorAll('li strong')].map((item) => item.textContent)).toEqual(['订单创建', '模拟支付', '商家接单', '订单取消'])
    expect(root.querySelector('script')).toBeNull()
    expect(root.textContent).toContain('<script>说明</script>')
    expect(root.textContent).not.toContain('订单完成')
  })
  it.each(['deliveryTime', 'readyTime'])('时间线仅显示服务端已发生的%s分支', (key) => {
    const { root } = mount(OrderTimeline, { order: { [key]: '2026-12-10T08:00:00+08:00' } })
    expect(root.querySelectorAll('time')).toHaveLength(1)
    expect(root.textContent).toContain(key === 'readyTime' ? '备妥待自提' : '开始配送')
  })
  it('空时间线和空图像具有可理解的占位', () => {
    expect(mount(OrderTimeline).root.textContent).toContain('暂无订单事件')
    const { root } = mount(ProductSummary, { product: { productName: '历史商品', productSpec: '6寸', price: '12.20', image: '/broken.png' }, quantity: 2 })
    expect(root.textContent).toContain('历史商品')
    expect(root.querySelector('img').getAttribute('src')).toBe('/broken.png')
    root.querySelector('img').dispatchEvent(new Event('error'))
    return nextTick().then(() => {
      expect(root.querySelector('img').getAttribute('src')).toBe('/images/cake-placeholder.svg')
      expect(root.querySelector('img').alt).toContain('暂无图片')
      expect(root.textContent).toContain('12.20')
    })
  })
  it('店铺卡保留长名称为纯文本，统计卡不虚构增长率', () => {
    const name = '长店铺名称'.repeat(30)
    const { root } = mount(MerchantCard, { merchant: { name, phone: '123', address: '测试地址', description: '<b>介绍</b>' } })
    expect(root.querySelector('h3').textContent).toBe(name)
    expect(root.querySelector('b')).toBeNull()
    expect(root.textContent).toContain('测试地址')
    const stat = mount(StatCard, { label: '销售额', value: '9007199254740993.10', money: true })
    expect(stat.root.textContent).toContain('9,007,199,254,740,993.10')
    expect(stat.root.textContent).not.toContain('%')
  })
  it('实时商品售罄有文字提示，历史明细缺少stock不推断售罄', () => {
    const { root, state } = mount(ProductSummary, { product: { name: '蛋糕', stock: 0, price: '12.00' } })
    expect(root.textContent).toContain('已售罄')
    state.product = { productName: '历史蛋糕', price: '12.00' }
    return nextTick().then(() => expect(root.textContent).not.toContain('已售罄'))
  })
})

describe('统计范围只准备展示契约，不取数', () => {
  it.each([
    [{ startDate: '2026-01-01', endDate: '2027-01-01', granularity: 'day' }, true],
    [{ startDate: '2024-01-01', endDate: '2025-01-01', granularity: 'month' }, true],
    [{ startDate: '2026-12-01', endDate: '2026-12-01', granularity: 'day' }, false],
    [{ startDate: '2026-02-30', endDate: '2026-03-02', granularity: 'day' }, false],
    [{ startDate: '2026-01-01', endDate: '2027-01-03', granularity: 'day' }, false],
    [{ startDate: '2026-01-02', endDate: '2026-02-01', granularity: 'month' }, false],
    [{ startDate: '2026-01-01', endDate: '2027-02-01', granularity: 'month' }, false],
    [{ startDate: '2026-01-01', endDate: '2026-02-01', granularity: 'year' }, false],
  ])('范围%s合法性为%s', (range, valid) => expect(Object.keys(statisticsRangeErrors(range)).length === 0).toBe(valid))

  it('提交保持止日不含语义，busy时不提交，非法日期就地显示', async () => {
    const submit = vi.fn()
    const { root, state } = mount(StatisticsRange, { modelValue: { startDate: '2026-12-01', endDate: '2026-12-10', granularity: 'day' }, onSubmit: submit })
    expect(root.querySelector('input[name="endDate"]').value).toBe('2026-12-09')
    root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
    expect(submit).toHaveBeenCalledWith({ startDate: '2026-12-01', endDate: '2026-12-10', granularity: 'day' })
    state.busy = true
    await nextTick()
    root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
    expect(submit).toHaveBeenCalledTimes(1)
    state.busy = false
    state.modelValue = { startDate: '2026-12-11', endDate: '2026-12-10', granularity: 'day' }
    await nextTick()
    root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
    await nextTick()
    expect(root.textContent).toContain('结束日期必须晚于开始日期')
    expect(root.querySelector('[aria-invalid="true"]')).not.toBeNull()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(root.textContent).toContain('止日不含')
  })
  it('用户选择包含截止日及结束月份，向接口发送次日及下月月初', async () => {
    const update = vi.fn()
    const { root, state } = mount(StatisticsRange, { modelValue: { startDate: '2026-12-01', endDate: '2026-12-10', granularity: 'day' }, 'onUpdate:modelValue': update })
    const end = root.querySelector('input[name="endDate"]')
    end.value = '2026-12-31'; end.dispatchEvent(new Event('input', { bubbles: true }))
    expect(update).toHaveBeenLastCalledWith({ startDate: '2026-12-01', endDate: '2027-01-01', granularity: 'day' })
    state.modelValue = { startDate: '2026-11-01', endDate: '2026-12-01', granularity: 'month' }
    await nextTick()
    expect(root.querySelector('input[name="endDate"]').value).toBe('2026-11')
    const month = root.querySelector('input[name="endDate"]')
    month.value = '2026-12'; month.dispatchEvent(new Event('input', { bubbles: true }))
    expect(update).toHaveBeenLastCalledWith({ startDate: '2026-11-01', endDate: '2027-01-01', granularity: 'month' })
  })
})

describe('图表适配器生命周期', () => {
  let instances, factory, observers
  beforeEach(() => {
    instances = []; observers = []
    factory = vi.fn(() => { const instance = { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() }; instances.push(instance); return instance })
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) { this.callback = callback; this.disconnect = vi.fn(); this.observe = vi.fn(); observers.push(this) }
    })
  })
  const flush = async () => { await nextTick(); await nextTick() }
  const chart = (props = {}) => mount(ChartContainer, { title: '公共图表', summary: '测试文本数据说明', chartFactory: factory, ...props })
  it('初始化/选项更新/容器resize/卸载均调用适配器，不残留Observer', async () => {
    const { root, state, app } = mount(ChartContainer, { title: '公共图表', summary: '文本数据说明', chartFactory: factory, options: { value: 1 } })
    await flush()
    expect(factory).toHaveBeenCalledWith(root.querySelector('.cake-chart-surface'))
    expect(root.textContent).not.toContain('图表内容将在接入数据后显示。')
    expect(instances[0].setOption).toHaveBeenCalledWith({ value: 1 })
    state.options = { value: 2 }
    await flush()
    expect(instances[0].setOption).toHaveBeenLastCalledWith({ value: 2 })
    observers[0].callback()
    expect(instances[0].resize).toHaveBeenCalledTimes(1)
    app.unmount(); apps = apps.filter((item) => item !== app)
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1)
  })
  it('加载/错误/空状态隐藏图表并销毁，恢复后仅新建一次', async () => {
    const { root, state } = chart()
    await flush()
    state.loading = true; await flush()
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
    expect(root.querySelector('[role="status"]')).not.toBeNull()
    state.loading = false; state.empty = true; await flush()
    expect(factory).toHaveBeenCalledTimes(1)
    state.empty = false; state.error = { status: 500 }; await flush()
    expect(root.querySelector('[role="alert"]')).not.toBeNull()
    state.error = null; await flush()
    expect(factory).toHaveBeenCalledTimes(2)
  })
  it('初始化失败给出安全错误且允许重试', async () => {
    factory.mockImplementationOnce(() => { throw new Error('secret internal SQL') })
    const { root } = chart()
    await flush()
    expect(root.textContent).not.toContain('secret internal SQL')
    expect(root.querySelector('[role="alert"]')).not.toBeNull()
    root.querySelector('button').click(); await flush()
    expect(factory).toHaveBeenCalledTimes(2)
    expect(instances[0].setOption).toHaveBeenCalled()
  })
  it('选项失败释放实例；无ResizeObserver时window事件可清理', async () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const { state, app } = chart()
    await flush()
    window.dispatchEvent(new Event('resize'))
    expect(instances[0].resize).toHaveBeenCalledTimes(1)
    instances[0].setOption.mockImplementationOnce(() => { throw new Error('bad option') })
    state.options = { invalid: true }; await flush()
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
    app.unmount(); apps = apps.filter((item) => item !== app)
    window.dispatchEvent(new Event('resize'))
    expect(instances[0].resize).toHaveBeenCalledTimes(1)
  })
  it('渲染器替换只保留新实例，空容器有文本替代', async () => {
    const { root, state } = chart()
    await flush()
    state.chartFactory = null; await flush()
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
    expect(root.textContent).toContain('接入数据后显示')
    expect(root.querySelector('figure').getAttribute('aria-labelledby')).toBeTruthy()
  })
  it('缺少文本替代时不绘制不可访问的图表', async () => {
    const { root } = chart({ summary: '' })
    await flush()
    expect(factory).not.toHaveBeenCalled()
    expect(root.textContent).toContain('暂无图表数据说明')
  })
  it('异步加入和移除文本数据插槽时更新可访问绘图状态', async () => {
    const showData = ref(false)
    const root = document.createElement('div'); document.body.append(root)
    const app = createApp({ render: () => h(ChartContainer, { title: '异步数据', chartFactory: factory }, showData.value ? { data: () => '12个订单' } : {}) })
    app.mount(root); apps.push(app)
    await flush()
    expect(factory).not.toHaveBeenCalled()
    showData.value = true; await flush(); await flush()
    expect(factory).toHaveBeenCalledTimes(1)
    expect(root.textContent).toContain('12个订单')
    showData.value = false; await flush(); await flush()
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
  })
  it('KeepAlive离开销毁实例，再激活重新绑定，最终卸载无重复销毁', async () => {
    const visible = ref(true)
    const root = document.createElement('div'); document.body.append(root)
    const app = createApp({ render: () => h(KeepAlive, null, { default: () => visible.value ? h(ChartContainer, { title: '缓存图表', summary: '文本替代', chartFactory: factory }) : null }) })
    app.mount(root); apps.push(app)
    await flush()
    expect(factory).toHaveBeenCalledTimes(1)
    visible.value = false; await flush()
    expect(instances[0].dispose).toHaveBeenCalledTimes(1)
    visible.value = true; await flush()
    expect(factory).toHaveBeenCalledTimes(2)
    app.unmount(); apps = apps.filter((item) => item !== app)
    expect(instances[1].dispose).toHaveBeenCalledTimes(1)
  })
})
