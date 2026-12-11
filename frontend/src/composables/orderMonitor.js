// 通用订单只读轮询调度：默认 3000 毫秒周期、单个在途周期、页面可见性与取消清理。
// Phase 11 商家订单与 Phase 13 补充的顾客订单复用同一实现，避免两份定时器竞态逻辑漂移。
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
