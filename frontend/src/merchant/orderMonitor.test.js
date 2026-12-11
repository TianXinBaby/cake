import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOrderMonitor, readWaitingOrders, WAITING_FOR_ACCEPTANCE } from './orderMonitor.js'

let monitors
function deferred() {
  let resolve, reject
  const promise = new Promise((accept, fail) => { resolve = accept; reject = fail })
  return { promise, resolve, reject }
}
function setup(options = {}) {
  let visibility = 'visible'
  const target = new EventTarget()
  Object.defineProperty(target, 'visibilityState', { get: () => visibility })
  const state = vi.fn(), refresh = vi.fn(async () => {})
  const monitor = createOrderMonitor({ refresh, state, target, ...options })
  monitors.push(monitor)
  return {
    monitor, refresh, state, target,
    visibility(value) { visibility = value; target.dispatchEvent(new Event('visibilitychange')) },
  }
}
const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => { monitors = []; vi.useFakeTimers() })
afterEach(() => { monitors.forEach((monitor) => monitor.stop()); vi.useRealTimers() })

describe('商家订单只读轮询调度', () => {
  it('首次立即读取，以3000毫秒周期刷新，重复start不创建第二个定时器', async () => {
    const { monitor, refresh, target } = setup()
    const listen = vi.spyOn(target, 'addEventListener')
    monitor.start(); monitor.start(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(listen).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(2999)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(refresh).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('跨越多个周期和手动请求时仍只有一个未完成读取，完成后解除refreshing', async () => {
    const held = deferred(), refresh = vi.fn(() => held.promise)
    const { monitor, state } = setup({ refresh })
    monitor.start(); await flush()
    const first = monitor.request(), second = monitor.request()
    expect(first).toBe(second)
    await vi.advanceTimersByTimeAsync(9000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(state.mock.lastCall[0].refreshing).toBe(true)
    held.resolve(); await first
    expect(state.mock.lastCall[0].refreshing).toBe(false)
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('页面隐藏会中止请求并停止周期读取；恢复可见后立即读取', async () => {
    const { monitor, refresh, state, visibility } = setup()
    monitor.start(); await flush()
    visibility('hidden')
    expect(refresh.mock.calls[0][0].signal.aborted).toBe(true)
    expect(state.mock.lastCall[0].paused).toBe(true)
    await vi.advanceTimersByTimeAsync(12000)
    expect(refresh).toHaveBeenCalledTimes(1)
    visibility('visible'); await flush()
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(state.mock.lastCall[0]).toMatchObject({ paused: false, refreshing: false })
  })

  it('恢复可见时旧请求尚未完成，先拒绝旧结果并在其结束后立即续刷', async () => {
    const held = deferred(), committed = []
    const refresh = vi.fn(async ({ valid }) => {
      if (refresh.mock.calls.length === 1) await held.promise
      if (valid()) committed.push('current')
    })
    const { monitor, visibility } = setup({ refresh })
    monitor.start(); await flush()
    const old = refresh.mock.calls[0][0]
    visibility('hidden'); visibility('visible')
    expect(old.signal.aborted).toBe(true)
    expect(old.valid()).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(1)
    held.resolve(); await flush()
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(committed).toEqual(['current'])
  })

  it('用户暂停后不自动刷新，仍可主动手动读取，恢复开关立即恢复读取', async () => {
    const { monitor, refresh, state } = setup()
    monitor.start(); await flush()
    monitor.toggle()
    expect(state.mock.lastCall[0].paused).toBe(true)
    await vi.advanceTimersByTimeAsync(9000)
    expect(refresh).toHaveBeenCalledTimes(1)
    await monitor.request()
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(state.mock.lastCall[0].paused).toBe(true)
    monitor.toggle(); await flush()
    expect(refresh).toHaveBeenCalledTimes(3)
    expect(state.mock.lastCall[0].paused).toBe(false)
  })

  it('用户保持暂停时，从隐藏恢复可见不会擅自恢复自动刷新', async () => {
    const { monitor, refresh, visibility, state } = setup()
    monitor.start(); await flush(); monitor.toggle()
    visibility('hidden'); visibility('visible'); await flush()
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(state.mock.lastCall[0].paused).toBe(true)
  })

  it('业务写操作busy时不读取，解除busy后下轮正常恢复', async () => {
    let busy = true
    const { monitor, refresh } = setup({ busy: () => busy })
    monitor.start(); await flush(); await monitor.request()
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).not.toHaveBeenCalled()
    busy = false
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('会话不可用时不读取，会话撤销后迟到结果valid返回false', async () => {
    let available = false
    const held = deferred(), refresh = vi.fn(() => held.promise)
    const { monitor } = setup({ available: () => available, refresh })
    monitor.start(); await flush()
    expect(refresh).not.toHaveBeenCalled()
    available = true
    const request = monitor.request(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    const { valid } = refresh.mock.calls[0][0]
    expect(valid()).toBe(true)
    available = false
    expect(valid()).toBe(false)
    held.resolve(); await request
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('手动取消把signal置为aborted，迟到失败不会覆盖当前错误状态', async () => {
    const held = deferred(), refresh = vi.fn(() => held.promise)
    const { monitor, state } = setup({ refresh })
    monitor.start(); await flush()
    const result = monitor.request(), { signal, valid } = refresh.mock.calls[0][0]
    monitor.cancel()
    expect(signal.aborted).toBe(true)
    expect(valid()).toBe(false)
    held.reject(new Error('旧请求错误')); await result
    expect(state.mock.lastCall[0]).toMatchObject({ error: '', refreshing: false })
  })

  it('stop清理定时器及可见性监听，取消请求且拒绝任何后续读取', async () => {
    const held = deferred(), refresh = vi.fn(() => held.promise)
    const { monitor, target, visibility, state } = setup({ refresh })
    const remove = vi.spyOn(target, 'removeEventListener')
    monitor.start(); await flush()
    const request = monitor.request(), old = refresh.mock.calls[0][0]
    monitor.stop()
    expect(old.signal.aborted).toBe(true)
    expect(old.valid()).toBe(false)
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
    held.resolve(); await request
    visibility('hidden'); visibility('visible'); monitor.start(); await monitor.request()
    await vi.advanceTimersByTimeAsync(9000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(state.mock.lastCall[0]).toMatchObject({ paused: true, refreshing: false })
  })

  it('网络失败保留可读错误并解除刷新状态，后续成功清除错误且继续轮询', async () => {
    const refresh = vi.fn().mockRejectedValueOnce(new Error('网络连接异常')).mockResolvedValue(undefined)
    const { monitor, state } = setup({ refresh })
    monitor.start(); await flush()
    expect(state.mock.lastCall[0]).toMatchObject({ error: '网络连接异常', refreshing: false })
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(state.mock.lastCall[0]).toMatchObject({ error: '', refreshing: false })
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })
})

describe('API-07 待接单队列完整读取', () => {
  const order = (id, status = WAITING_FOR_ACCEPTANCE) => ({ id: String(id), orderNo: `ORDER-${id}`, status })
  const options = () => ({ signal: new AbortController().signal, quiet: true })

  it('固定status=7和每页100，跨三页读取全部201笔，保留ID字符串和服务端顺序', async () => {
    const records = Array.from({ length: 201 }, (_, index) => order(index + 1))
    records[0] = order('18446744073709551615')
    const list = vi.fn(async ({ page, size }) => ({ total: records.length, records: records.slice((page - 1) * size, page * size) }))
    const requestOptions = options()
    await expect(readWaitingOrders(list, requestOptions)).resolves.toEqual({ total: 201, orders: records })
    expect(list.mock.calls).toEqual([1, 2, 3].map((page) => [{ page, size: 100, status: 7 }, requestOptions]))
    expect(list.mock.calls.every(([params]) => !Object.hasOwn(params, 'merchantId'))).toBe(true)
  })

  it('空队列返回准确零值，整100笔不会额外读取下一页', async () => {
    const empty = vi.fn(async () => ({ total: 0, records: [] }))
    await expect(readWaitingOrders(empty, options())).resolves.toEqual({ total: 0, orders: [] })
    expect(empty).toHaveBeenCalledTimes(1)
    const records = Array.from({ length: 100 }, (_, index) => order(index))
    const full = vi.fn(async () => ({ total: 100, records }))
    await expect(readWaitingOrders(full, options())).resolves.toEqual({ total: 100, orders: records })
    expect(full).toHaveBeenCalledTimes(1)
  })

  it('分页期间total变化则拒绝结果，不能把部分队列报告为完整数量', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce({ total: 101, records: Array.from({ length: 100 }, (_, index) => order(index)) })
      .mockResolvedValueOnce({ total: 102, records: [order(100), order(101)] })
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列正在变化')
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('相同ID跨页重复会去重并拒绝不完整结果，避免重复提醒和错误总数', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce({ total: 101, records: Array.from({ length: 100 }, (_, index) => order(index)) })
      .mockResolvedValueOnce({ total: 101, records: [order(99)] })
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列正在变化')
  })

  it('同一页重复ID同样不能伪装成完整队列', async () => {
    const list = vi.fn(async () => ({ total: 2, records: [order(1), order(1)] }))
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列正在变化')
  })

  it('待付款记录不作为待接单返回，接口混入其他状态时拒绝错误总数', async () => {
    const list = vi.fn(async () => ({ total: 2, records: [order(1), order(2, 0)] }))
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列正在变化')
  })

  it.each([-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])('非法total %s不产生伪造数量', async (total) => {
    const list = vi.fn(async () => ({ total, records: [] }))
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列暂时不可用')
  })

  it('缺失records或中间空页时停止，避免无意义地继续遍历', async () => {
    await expect(readWaitingOrders(vi.fn(async () => ({ total: 1 })), options())).rejects.toThrow('待接单队列暂时不可用')
    const list = vi.fn(async () => ({ total: 101, records: [] }))
    await expect(readWaitingOrders(list, options())).rejects.toThrow('待接单队列暂时不可用')
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('读取中止后丢弃迟到页面，返回null并且不继续分页', async () => {
    const controller = new AbortController()
    const list = vi.fn(async () => {
      controller.abort()
      return { total: 101, records: Array.from({ length: 100 }, (_, index) => order(index)) }
    })
    await expect(readWaitingOrders(list, { signal: controller.signal })).resolves.toBeNull()
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('API失败保留原错误，不以零队列覆盖历史基线', async () => {
    const error = new Error('读取失败')
    await expect(readWaitingOrders(vi.fn().mockRejectedValue(error), options())).rejects.toBe(error)
  })
})
