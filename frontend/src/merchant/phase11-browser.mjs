import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:5181/src/merchant/phase11-preview.html'
const output = path.resolve('../reports/phase11-evidence/browser')
await fs.mkdir(output, { recursive: true })
const browsers = [
  ['chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
  ['edge', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],
]
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
for (const [name, executable] of browsers) {
  const checks = [], failures = [], errors = [], warnings = [], screenshots = []
  let browser, ws, serial = 0, version, profile
  const pending = new Map()
  function ok(label, value = true) { assert(value, label); checks.push(label) }
  function cdp(method, params = {}) {
    const id = ++serial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout ${method}`)) }, 15000)
      pending.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  async function until(expression, label) {
    const deadline = Date.now() + 10000
    while (Date.now() < deadline) { if (await evaluate(expression)) return; await wait(60) }
    throw new Error(`Timed out: ${label}`)
  }
  async function click(selector) {
    await until(`!!document.querySelector(${JSON.stringify(selector)})`, selector)
    const point = await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2} })()`)
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  }
  async function key(key, modifiers = 0) {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, modifiers })
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, modifiers })
  }
  async function input(selector, value) {
    await click(selector)
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).select()`)
    await cdp('Input.insertText', { text: value })
    await wait(35)
  }
  async function screenshot(label, full = false) {
    const metrics = await cdp('Page.getLayoutMetrics')
    const data = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(full ? { clip: { x: 0, y: 0, width: metrics.cssContentSize.width, height: metrics.cssContentSize.height, scale: 1 } } : {}) })
    const file = `${name}-${label}.png`, buffer = Buffer.from(data.data, 'base64')
    assert(buffer.length > 3000, 'nontrivial screenshot')
    await fs.writeFile(path.join(output, file), buffer); screenshots.push(file)
  }
  async function navigate(route, { width = 1366, height = width < 700 ? 844 : 768, ...query } = {}) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
    await cdp('Page.navigate', { url: base + '?' + new URLSearchParams({ path: route, ...query }) })
    await until('!!window.phase11Preview && !!document.querySelector("#app > *")', 'preview mounted')
    await wait(170)
  }
  async function text(text) { await until(`document.body.textContent.includes(${JSON.stringify(text)})`, text) }
  async function overflow(label) {
    const size = await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
    ok(`${label}: no page horizontal overflow (${size.scroll}/${size.width})`, size.scroll <= size.width)
  }
  async function scenario(label, run) {
    try { await run() }
    catch (error) { failures.push({ label, reason: error.stack }); try { await screenshot(`failure-${label.replace(/[^a-z0-9-]/gi, '-')}`) } catch {} }
  }
  try {
    profile = await fs.mkdtemp(path.join(os.tmpdir(), `cake-phase11-${name}-`))
    browser = spawn(executable, ['--headless=new', '--disable-gpu', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    let port
    for (let i = 0; i < 150; i++) {
      try { port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); if (port) break } catch {}
      await wait(100)
    }
    assert(port, 'browser CDP available')
    version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    ws = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
    ws.addEventListener('message', (event) => {
      const data = JSON.parse(event.data)
      if (data.id) { const call=pending.get(data.id);if (!call) return;clearTimeout(call.timer);pending.delete(data.id);data.error ? call.reject(new Error(JSON.stringify(data.error))) : call.resolve(data.result);return }
      if (data.method === 'Runtime.exceptionThrown') errors.push({ description: data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text, url: data.params.exceptionDetails.url, stack: data.params.exceptionDetails.stackTrace })
      if (data.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(data.params.type)) warnings.push(data.params.args.map((arg) => arg.value || arg.description).join(' '))
    })
    await cdp('Page.enable'); await cdp('Runtime.enable')
    async function clickText(label, scope = 'button') {
      await until(`Array.from(document.querySelectorAll(${JSON.stringify(scope)})).some(el=>el.textContent.trim()===${JSON.stringify(label)}&&!el.disabled)`, label)
      await evaluate(`(() => {const el=Array.from(document.querySelectorAll(${JSON.stringify(scope)})).find(el=>el.textContent.trim()===${JSON.stringify(label)}&&!el.disabled);el.setAttribute('data-browser-target','true')})()`)
      await click('[data-browser-target]'); await evaluate('document.querySelector("[data-browser-target]")?.removeAttribute("data-browser-target")')
    }
    async function modalFits(label) {
      await until('!!document.querySelector("[role=dialog]")', label)
      const value = await evaluate('(() => {const r=document.querySelector("[role=dialog]").getBoundingClientRect();return {fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,focus:document.querySelector("[role=dialog]").contains(document.activeElement)}})()')
      ok(`${label}: dialog within viewport`, value.fits); ok(`${label}: keyboard focus inside`, value.focus)
    }
    async function confirm() { await click('[role=dialog] .dialog-actions .primary-button') }
    async function nativeValue(selector,value) {
      await evaluate(`(() => {const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})()`)
      await wait(70)
    }
    const pagesToCheck = [['ui04','/merchant/products','新鲜草莓'],['ui11','/merchant/categories','经典奶油'],['ui05','/merchant/orders','MOCK202612100077'],['ui06','/merchant/dashboard','热销商品 TOP 10']]
    for (const [id,route,expected] of pagesToCheck) for (const width of [1366,390]) await scenario(`${id}-${width}`,async()=>{
      await navigate(route,{width});await text(expected); await until('!document.querySelector("[aria-busy=true]")','loaded')
      ok(`${id}-${width}: unique h1`,await evaluate('document.querySelectorAll("h1").length===1'))
      await overflow(`${id}-${width}`)
      ok(`${id}-${width}: blue gray role layout`,await evaluate('!!document.querySelector(".merchant-shell")&&getComputedStyle(document.documentElement).getPropertyValue("--cake-color-primary").trim()==="#3567d4"'))
      ok(`${id}-${width}: four merchant navigation entries`,await evaluate('document.querySelectorAll("aside nav a").length===4'))
      if(id==='ui06') {
        await until('document.querySelectorAll(".cake-chart-surface svg").length===2','ECharts SVG')
        ok(`${id}-${width}: actual ECharts line/bar SVG rendered`)
        await click('details summary');await text('销售额与已完成订单量统计明细')
        ok(`${id}-${width}: accessible exact zero-filled table`,await evaluate('document.querySelectorAll("details tbody tr").length>=1 && document.querySelector("details").textContent.includes("0.00")'))
        ok(`${id}-${width}: current shop name and historical product snapshot`,await evaluate('document.body.textContent.includes("当前商家名称")&&document.body.textContent.includes("历史规格")'))
      }
      await screenshot(`${id}-${width}`,true)
    })
    for(const width of [1366,390]) await scenario(`catalog-dialogs-${width}`,async()=>{
      await navigate('/merchant/products',{width});await text('新鲜草莓');await clickText('新增商品');await modalFits(`product create ${width}`);await screenshot(`product-create-${width}`);await key('Escape')
      await clickText('编辑','.admin-table tbody tr:first-child button');await modalFits(`product edit ${width}`)
      ok(`product edit ${width}: stock absent`,await evaluate('!document.querySelector("#product-stock")'))
      await screenshot(`product-edit-${width}`);await key('Escape')
      await clickText('库存','.admin-table tbody tr:first-child button');await modalFits(`stock ${width}`);await screenshot(`stock-${width}`);await key('Escape')
      ok(`stock ${width}: focus returned to opener`,await evaluate('document.activeElement?.textContent.trim()==="库存"'))
      await navigate('/merchant/categories',{width});await text('经典奶油');await clickText('新增分类');await modalFits(`category create ${width}`);await screenshot(`category-create-${width}`);await key('Escape')
      await navigate('/merchant/orders',{width});await text('MOCK202612100077');await click('[data-order-id="77"] [data-action=cancel]');await modalFits(`order reject ${width}`);await screenshot(`order-reject-${width}`);await key('Escape')
      await click('[data-order-id="78"] [data-action=complete]');await modalFits(`pickup ${width}`);await screenshot(`pickup-${width}`);await key('Escape')
    })
    await scenario('stock-validation-and-conflict',async()=>{
      await navigate('/merchant/products');await text('新鲜草莓');await clickText('库存','.admin-table tbody tr:first-child button')
      for(const invalid of ['0','0.5','-13','2147483647']){await input('#stock-delta',invalid);await confirm();await wait(100);ok(`invalid delta ${invalid}: no stock mutation`,await evaluate('phase11Preview.seen.filter(x=>x.method==="patch"&&x.url.endsWith("/stock")).length===0'))}
      await input('#stock-delta','-3');await confirm();await until('!document.querySelector("[role=dialog]")','stock success')
      ok('negative delta: expectedStock and signed delta submitted',await evaluate('phase11Preview.seen.some(x=>x.url.endsWith("/stock")&&x.body.delta===-3&&x.body.expectedStock===12)'))
      await navigate('/merchant/products',{scenario:'stock-conflict'});await text('新鲜草莓');await clickText('库存','.admin-table tbody tr:first-child button');await input('#stock-delta','1');await confirm();await text('库存已变化')
      ok('40911: refreshes expected stock and preserves retry',await evaluate('document.querySelector("#stock-expected").value==="9"&&!!document.querySelector("[role=dialog]")'))
      await screenshot('stock-conflict');await key('Escape')
      await navigate('/merchant/products',{scenario:'not-found'});await text('新鲜草莓');await clickText('编辑','.admin-table tbody tr:first-child button');await text('商品详情读取失败')
      ok('404 detail: stale row never becomes editable form',await evaluate('!document.querySelector(".product-dialog")'))
    })
    await scenario('category-constraints',async()=>{
      await navigate('/merchant/categories');await text('经典奶油');await clickText('新增分类');await input('#category-name','经典奶油');await confirm();await text('分类名称已存在')
      ok('category duplicate: failed input retained',await evaluate('document.querySelector("#category-name").value==="经典奶油"'))
      await input('#category-name','本轮模拟新分类');await confirm();await until('!document.querySelector("[role=dialog]")','category created');await text('本轮模拟新分类')
      ok('category create: no client merchantId/status',await evaluate('phase11Preview.seen.filter(x=>x.url==="/merchant/categories"&&x.method==="post").every(x=>!Object.hasOwn(x.body,"merchantId")&&!Object.hasOwn(x.body,"status"))'))
      await clickText('删除','.admin-table tbody tr:first-child button');await confirm();await text('分类仍有商品');ok('referenced category: backend constraint retained')
      await screenshot('category-constraint')
    })
    await scenario('delivery-lifecycle',async()=>{
      await navigate('/merchant/orders');await text('MOCK202612100077')
      for(const [action,status] of [['accept',1],['start',5],['dispatch',2],['complete',3]]){
        await click(`[data-order-id="77"] [data-action=${action}]`);await confirm();await until(`phase11Preview.orders[0].status===${status}&&!document.querySelector("[role=dialog]")`,action);await wait(100);ok(`delivery ${action}: confirmed and server state ${status}`)
      }
      ok('terminal order: no write actions',await evaluate(`document.querySelector('[data-order-id="77"]').querySelectorAll('[data-action]:not([data-action=detail])').length===0`))
      await click('[data-order-id="77"] [data-action=detail]');await text('订单生命周期');ok('detail: all ten lifecycle fields retained',await evaluate('document.querySelectorAll(".merchant-order-lifecycle > div").length===10'));await screenshot('delivery-completed',true)
    })
    await scenario('pickup-verification',async()=>{
      await navigate('/merchant/orders');await text('MOCK202612100078');await click('[data-order-id="78"] [data-action=complete]')
      ok('pickup: complete disabled before two-field verification',await evaluate('document.querySelector("[data-confirm-action]").disabled'))
      await input('#merchant-pickup-no','MOCK202612100078');await input('#merchant-pickup-phone','13800138002');await confirm();await until('phase11Preview.orders[1].status===3&&!document.querySelector("[role=dialog]")','pickup complete');ok('pickup: verification allows completion')
    })
    await scenario('restore-failure',async()=>{
      await navigate('/merchant/orders',{scenario:'restore-error'});await text('MOCK202612100077');await click('[data-order-id="77"] [data-action=cancel]');await input('#merchant-order-reason','库存容量不足仍需拒单');await confirm();await text('本次取消未执行')
      ok('restoration failure: original state/reason remain and submit recovers',await evaluate('phase11Preview.orders[0].status===7&&document.querySelector("#merchant-order-reason").value==="库存容量不足仍需拒单"&&!document.querySelector("[data-confirm-action]").disabled'))
      ok('restoration failure: internal stack never shown',await evaluate('!document.body.textContent.includes("private restore")'));await screenshot('restore-failure')
      await evaluate('phase11Preview.setScenario("normal")');await confirm();await until('phase11Preview.orders[0].status===4&&!document.querySelector("[role=dialog]")','cancel retry');ok('restoration failure: explicit retry succeeds using server response')
    })
    await scenario('statistics-range-and-empty',async()=>{
      await navigate('/merchant/dashboard');await text('热销商品 TOP 10');await until('document.querySelectorAll(".cake-chart-surface svg").length===2','charts loaded')
      await click('.cake-statistics-range .el-select');await wait(300);await clickText('按月','.el-select-dropdown__item');await until('!!document.querySelector("input[type=month]")','month selection');await clickText('应用范围');await until('phase11Preview.seen.some(x=>x.url.endsWith("/stats/sales")&&x.params.granularity==="month")','month query');await text('月销售额趋势')
      ok('month: first-of-month half-open range for both endpoints',await evaluate('(()=>{const s=phase11Preview.seen.filter(x=>x.url.endsWith("/stats/sales")).at(-1),h=phase11Preview.seen.filter(x=>x.url.endsWith("/stats/hot-products")).at(-1);return s.params.startDate.endsWith("-01")&&s.params.endDate.endsWith("-01")&&s.params.startDate===h.params.startDate&&s.params.endDate===h.params.endDate})()'))
      await screenshot('statistics-month',true)
      await navigate('/merchant/dashboard',{scenario:'empty'});await text('所选范围暂无热销商品');await until('document.querySelectorAll(".cake-chart-surface svg").length===2','zero charts');ok('empty statistics: retains zero-filled chart series');await screenshot('statistics-empty',true)
      await navigate('/merchant/dashboard',{scenario:'server-error'});await text('操作失败');ok('statistics 500: safe feedback',await evaluate('!document.body.textContent.includes("private SQL")'));await screenshot('statistics-error')
    })
    await scenario('isolation-and-access',async()=>{
      for(const [id,route] of pagesToCheck){
        await navigate(`${route}?merchantId=999`);await until('!document.querySelector("[aria-busy=true]")','loaded')
        ok(`${id}: URL merchantId ignored by API white lists`,await evaluate('phase11Preview.seen.filter(x=>x.url.startsWith("/merchant/")).every(x=>!Object.hasOwn(x.params||{},"merchantId")&&!Object.hasOwn(x.body||{},"merchantId"))'))
        await navigate(route,{anonymous:'1'});await text('账号登录');ok(`${id}: anonymous redirected`)
        for(const role of ['ADMIN','CUSTOMER']){await navigate(route,{role});await text('无权限访问商家中心');ok(`${id}: ${role} rejected before data request`,await evaluate('!phase11Preview.seen.some(x=>x.url.startsWith("/merchant/"))'))}
      }
      await navigate('/merchant/dashboard',{scenario:'unauthorized'});await text('账号登录');ok('40102: clears auth',await evaluate('!phase11Preview.auth.isAuthenticated'))
      await navigate('/merchant/dashboard',{scenario:'forbidden'});await text('无权');ok('403: no data or shop switch control',await evaluate('!document.body.textContent.includes("当前商家名称")&&!document.querySelector("[name=merchantId]")'))
    })
    ok('no uncaught JavaScript exceptions',errors.length===0)
    ok('no Vue/component console warnings or errors',warnings.length===0)
  } catch(error){failures.push({label:'browser infrastructure',reason:error.stack})}
  finally {
    const result=failures.length?'FAIL':'PASS'
    await fs.writeFile(path.join(output,`${name}-checks.json`),JSON.stringify({result,apiMode:'MOCK: actual Chrome/Edge with in-memory Axios adapter; no backend/database',browser:version?.Browser,viewportSizes:['1366x768','390x844'],checks,failures,errors,warnings,screenshots,temporaryProfile:profile},null,2))
    console.log(JSON.stringify({browser:name,version:version?.Browser,result,checks:checks.length,failures:failures.map(x=>({label:x.label,reason:x.reason.split('\n')[0]})),screenshots:screenshots.length}))
    if(failures.length)process.exitCode=1
    if(ws?.readyState===WebSocket.OPEN){try{await cdp('Browser.close')}catch{}ws.close()}
    browser?.kill()
  }
}
