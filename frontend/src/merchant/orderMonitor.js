// OrderStatus.java / 原始需求 3.3.1：支付成功 0 -> 7，商家接单 7 -> 1。
export const WAITING_FOR_ACCEPTANCE = 7

// API-07 每页上限 100；独立于屏幕分页和筛选，不将当前页误当全部待接单。
export async function readWaitingOrders(list, options) {
  const found = new Map()
  let expectedTotal
  for (let page = 1; ; page += 1) {
    const value = await list({ page, size: 100, status: WAITING_FOR_ACCEPTANCE }, options)
    if (options.signal.aborted) return null
    const total = Number(value.total)
    const rows = value.records
    if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(rows)) throw new Error('待接单队列暂时不可用')
    if (expectedTotal !== undefined && expectedTotal !== total) throw new Error('待接单队列正在变化，将在下次刷新重试')
    expectedTotal = total
    for (const order of rows) {
      if (Number(order.status) === WAITING_FOR_ACCEPTANCE) found.set(String(order.id), order)
    }
    if (page * 100 >= total) {
      if (found.size !== total) throw new Error('待接单队列正在变化，将在下次刷新重试')
      return { total, orders: [...found.values()] }
    }
    if (!rows.length) throw new Error('待接单队列暂时不可用')
  }
}

export function createOrderMonitor({ refresh, available = () => true, busy = () => false, state = () => {}, target = document }) {
  let timer, running, controller, started = false, stopped = false, paused = false, rerun = false, lastError = ''
  const hidden = () => target.visibilityState === 'hidden'
  function publish(error = lastError) { lastError = error; state({ paused: paused || hidden() || stopped, refreshing: Boolean(running), error }) }
  function cancel() { controller?.abort() }
  function request() {
    if (stopped || !available() || hidden()) return Promise.resolve()
    if (running) return running
    if (busy()) return Promise.resolve()
    controller = new AbortController()
    const current = controller
    const valid = () => !stopped && !current.signal.aborted && available()
    running = Promise.resolve().then(() => { if (valid()) return refresh({ signal: current.signal, valid }) })
      .then(() => { if (valid()) lastError = '' })
      .catch((error) => { if (valid()) publish(error.message || '刷新失败，请稍后重试') })
      .finally(() => {
        running = null
        publish()
        if (rerun && !paused && !hidden() && !stopped) { rerun = false; request() }
      })
    publish()
    return running
  }
  function visibility() {
    if (hidden()) cancel()
    else if (!paused) { if (running) rerun = true; else request() }
    publish()
  }
  return {
    request, cancel,
    start() {
      if (started || stopped) return
      started = true
      target.addEventListener('visibilitychange', visibility)
      timer = setInterval(() => { if (!paused) request() }, 3000)
      request()
      publish()
    },
    toggle() { paused = !paused; if (paused) cancel(); else if (running) rerun = true; else request(); publish() },
    stop() { stopped = true; clearInterval(timer); cancel(); target.removeEventListener('visibilitychange', visibility); publish() },
  }
}
