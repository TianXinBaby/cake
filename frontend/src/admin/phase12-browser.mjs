import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:5183/src/admin/phase12-preview.html'
const output = path.resolve('../reports/phase12-evidence/browser')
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
    await until('!!window.phase12Preview && !!document.querySelector("#app > *")', 'preview mounted')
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
    profile = await fs.mkdtemp(path.join(os.tmpdir(), `cake-phase12-${name}-`))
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
    const pagesToCheck = [['ui14','/admin/merchants','当前商家名称'],['ui15','/admin/users','顾客1'],['ui16','/admin/orders','MOCK202612110000'],['ui17','/admin/dashboard','排行商品历史快照']]
    async function loaded() { await until('!document.querySelector("[aria-busy=true]")','loaded'); await wait(100) }
    async function selectOption(selector, label) { await click(selector); await wait(250); await clickText(label,'.el-select-dropdown__item'); await wait(100) }
    for (const [id, route, expected] of pagesToCheck) for (const width of [1366,1920,390]) await scenario(`${id}-${width}`, async () => {
      await navigate(route,{width}); await text(expected); await loaded(); await overflow(`${id}-${width}`)
      ok(`${id}-${width}: one page title`,await evaluate('document.querySelectorAll("h1").length===1'))
      ok(`${id}-${width}: four admin routes`,await evaluate('document.querySelectorAll("aside nav a").length===4'))
      ok(`${id}-${width}: blue gray theme`,await evaluate('getComputedStyle(document.documentElement).getPropertyValue("--cake-color-primary").trim()==="#3567d4"'))
      if(id==='ui17') {
        await until('document.querySelectorAll(".cake-chart-surface svg").length===2','actual ECharts SVG')
        ok(`${id}-${width}: actual SVG charts`)
        ok(`${id}-${width}: precise server amount`,await evaluate('document.body.textContent.includes("123,456,789,012,345.67")'))
        await click('details summary'); await text('销售额与已完成订单量统计明细')
        ok(`${id}-${width}: retained zero bucket`,await evaluate('document.querySelector("details").textContent.includes("0.00")'))
      }
      await screenshot(`${id}-${width}`,true)
      if(width===390) {
        await click('.cake-nav-toggle');ok(`${id}: mobile navigation opens`,await evaluate('document.querySelector(".cake-nav-toggle").getAttribute("aria-expanded")==="true"'))
        await evaluate('document.querySelector("aside a").focus()');await key('Escape');ok(`${id}: mobile Escape returns focus`,await evaluate('document.activeElement===document.querySelector(".cake-nav-toggle")'))
      }
    })
    for(const width of [1366,390]) await scenario(`merchant-forms-${width}`,async()=>{
      await navigate('/admin/merchants',{width});await text('当前商家名称');await loaded()
      await clickText('详情','.admin-table tbody tr:first-child button');await text('商家详情');ok('merchant account/business phone distinct',await evaluate('document.querySelector(".merchant-detail").textContent.includes("13900000000")&&document.querySelector(".merchant-detail").textContent.includes("13800138002")'));await screenshot(`merchant-detail-${width}`,true)
      await clickText('关闭详情');await clickText('创建商家');await modalFits(`create merchant ${width}`);await screenshot(`merchant-create-${width}`)
      await input('#merchant-password','mock-pass');await key('Escape');await until('!document.querySelector("[role=dialog]")','form closed');await clickText('创建商家');ok('reopened merchant password cleared',await evaluate('document.querySelector("#merchant-password").value===""'))
      for(const [name,value] of Object.entries({accountPhone:'13800138009',nickname:'专用Mock商家',password:'mock-pass',name:'Mock新店铺',phone:'13600136009',address:'Mock地址',description:'Mock测试'}))await input(`#merchant-${name}`,value)
      await clickText('创建','[role=dialog] button');await until('!document.querySelector("[role=dialog]")','created');await text('Mock新店铺')
      ok('single atomic create with whitelisted fields',await evaluate('(()=>{const r=phase12Preview.seen.filter(x=>x.method==="post");return r.length===1&&r[0].url==="/admin/merchants"&&Object.keys(r[0].body).sort().join(",")==="accountPhone,address,description,name,nickname,password,phone"})()'))
      await clickText('编辑','.admin-table tbody tr:first-child button');await modalFits(`edit merchant ${width}`);ok('edit does not expose account controls',await evaluate('!document.querySelector("#merchant-accountPhone")&&!document.querySelector("#merchant-password")'));await key('Escape')
      await clickText('停用','.admin-table tbody tr:first-child button');await modalFits(`disable shop ${width}`);ok('shop status waits for confirmation',await evaluate('!phase12Preview.seen.some(x=>x.method==="patch")'));await screenshot(`shop-disable-${width}`);await key('Escape')
      await clickText('停用','.admin-table tbody tr:first-child button');await confirm();await until('!document.querySelector("[role=dialog]")','shop disabled');await loaded();ok('shop status has only status payload',await evaluate('phase12Preview.seen.filter(x=>x.method==="patch").every(x=>Object.keys(x.body).join(",")==="status")'))
    })
    await scenario('duplicate-merchant',async()=>{
      await navigate('/admin/merchants',{scenario:'duplicate'});await text('当前商家名称');await clickText('创建商家')
      for(const [name,value] of Object.entries({accountPhone:'13800138009',nickname:'专用Mock商家',password:'mock-pass',name:'重复账号店铺',phone:'13600136009',address:'Mock地址'}))await input(`#merchant-${name}`,value)
      await clickText('创建','[role=dialog] button');await text('手机号已注册');ok('duplicate keeps input and allows retry',await evaluate('document.querySelector("#merchant-name").value==="重复账号店铺"&&!document.querySelector(".dialog-actions .primary-button").disabled'));await screenshot('duplicate-merchant')
    })
    await scenario('customer-controls',async()=>{
      await navigate('/admin/users');await text('顾客1');await loaded();await clickText('详情','.admin-table tbody tr:first-child button');await text('顾客详情')
      ok('sensitive fields never shown',await evaluate('!["PRIVATE_PASSWORD_HASH","PRIVATE_TOKEN_VERSION","PRIVATE_FAIL_COUNT","PRIVATE_LOCK_CONTROL"].some(x=>document.body.textContent.includes(x))'))
      ok('no role editing or delete',await evaluate('!document.querySelector("[name=role]")&&!Array.from(document.querySelectorAll("button")).some(x=>/删除|提权|创建管理员/.test(x.textContent))'));await screenshot('customer-detail',true)
      await clickText('停用','.admin-table tbody tr:first-child button');ok('customer status no write before confirm',await evaluate('!phase12Preview.seen.some(x=>x.method==="patch")'));await confirm();await until('!document.querySelector("[role=dialog]")','customer disabled');await loaded();ok('customer patch only status',await evaluate('phase12Preview.seen.filter(x=>x.method==="patch").every(x=>Object.keys(x.body).join(",")==="status")'))
      await input('#user-keyword','顾客2');await clickText('查询');await loaded();ok('customer search forwarded',await evaluate('phase12Preview.seen.filter(x=>x.url==="/admin/users").at(-1).params.keyword==="顾客2"'))
    })
    await scenario('orders-read-only-and-range',async()=>{
      await navigate('/admin/orders',{scenario:'rogue-actions'});await text('MOCK202612110000');await loaded();await click('[data-order-detail]');await text('商品历史快照');await text('订单生命周期')
      ok('historical snapshots preserved',await evaluate('document.querySelector(".admin-order-detail").textContent.includes("下单历史店名")&&document.querySelector(".admin-order-detail").textContent.includes("6寸 · 历史规格")'))
      ok('rogue actions cannot become write buttons',await evaluate('!Array.from(document.querySelectorAll("main button")).some(x=>/^(接单|拒单|制作|配送|完成|取消订单|退款|模拟支付|自提核验)$/.test(x.textContent.trim()))'))
      ok('all platform order requests GET only',await evaluate('phase12Preview.seen.filter(x=>x.url.startsWith("/admin/orders")).every(x=>x.method==="get")'));await screenshot('order-detail',true)
      await nativeValue('#admin-orders-start','2026-12-01T00:00:00');await nativeValue('#admin-orders-end','2026-12-02T00:00:00');await clickText('查询订单');await loaded()
      ok('order endpoints exact Beijing half-open',await evaluate('(()=>{const q=phase12Preview.seen.filter(x=>x.url==="/admin/orders").at(-1).params;return q.startTime==="2026-12-01T00:00:00+08:00"&&q.endTime==="2026-12-02T00:00:00+08:00"})()'))
      await selectOption('.admin-merchant-filter .el-select','商家2 · 多店经营（已停用）');await clickText('查询订单');await loaded();ok('order merchant filter exact string ID',await evaluate('phase12Preview.seen.filter(x=>x.url==="/admin/orders").at(-1).params.merchantId==="9007199254740994"'))
      await navigate('/admin/orders',{scenario:'not-found'});await text('MOCK202612110000');await click('[data-order-detail]');await text('订单不存在');await screenshot('order-not-found')
    })
    await scenario('statistics-month-and-merchant',async()=>{
      await navigate('/admin/dashboard');await text('排行商品历史快照');await loaded()
      ok('ranking current shop and historical product labels',await evaluate('document.querySelector(".admin-statistics-ranking").textContent.includes("当前商家名称")&&document.querySelector(".admin-statistics-ranking").textContent.includes("成交历史规格")'))
      await selectOption('.admin-merchant-filter .el-select','商家2 · 多店经营（已停用）');await clickText('应用范围');await loaded();ok('both statistics endpoints use selected shop',await evaluate('["/admin/stats/sales","/admin/stats/hot-products"].every(url=>phase12Preview.seen.filter(x=>x.url===url).at(-1).params.merchantId==="9007199254740994")'))
      await selectOption('.cake-statistics-range .el-select','按月');await until('!!document.querySelector("input[type=month]")','month');await clickText('应用范围');await loaded();await text('月销售额趋势')
      ok('month half-open params match on both requests',await evaluate('(()=>{const s=phase12Preview.seen.filter(x=>x.url==="/admin/stats/sales").at(-1).params,h=phase12Preview.seen.filter(x=>x.url==="/admin/stats/hot-products").at(-1).params;return s.granularity==="month"&&s.startDate.endsWith("-01")&&s.endDate.endsWith("-01")&&s.startDate===h.startDate&&s.endDate===h.endDate})()'));await screenshot('statistics-month',true)
      await clickText('返回全平台统计');await loaded();ok('return all platform omits merchantId',await evaluate('!Object.hasOwn(phase12Preview.seen.filter(x=>x.url==="/admin/stats/sales").at(-1).params,"merchantId")'))
    })
    for(const [id,route] of pagesToCheck) await scenario(`${id}-empty-errors-access`,async()=>{
      await navigate(route,{scenario:'empty'});await loaded();await until('document.body.textContent.includes("暂无")','empty text');await screenshot(`${id}-empty`,true);ok(`${id}: empty state`)
      await navigate(route,{scenario:'server-error'});await loaded();await until('!!document.querySelector("[role=alert]")','error feedback');ok(`${id}: safe error`,await evaluate('!document.body.textContent.includes("PRIVATE_SQL_STACK")'));await screenshot(`${id}-error`)
      for(const role of ['anonymous','MERCHANT','CUSTOMER']) {await navigate(route,{role});await text(role==='anonymous'?'账号登录':'无权限访问平台管理');ok(`${id}: ${role} no admin requests`,await evaluate('!phase12Preview.seen.some(x=>x.url.startsWith("/admin/"))'))}
    })
    await scenario('session-and-401',async()=>{
      await navigate('/admin/orders');await text('MOCK202612110000');await evaluate('phase12Preview.store.clearAuthentication()');await text('账号登录');ok('session change removes platform data',await evaluate('!document.body.textContent.includes("MOCK20261211")'))
      await navigate('/admin/dashboard',{scenario:'unauthorized'});await text('账号登录');ok('40102 clears authentication',await evaluate('!phase12Preview.store.isAuthenticated'))
      await navigate('/admin/orders',{scenario:'forbidden'});await loaded();await until('!!document.querySelector("[role=alert]")','403 feedback');ok('403 shown without private details',await evaluate('!document.body.textContent.includes("MOCK20261211")'))
    })
    ok('no uncaught JavaScript exceptions',errors.length===0)
    ok('no Vue/component console warnings or errors',warnings.length===0)
  } catch(error){failures.push({label:'browser infrastructure',reason:error.stack})}
  finally {
    const result=failures.length?'FAIL':'PASS'
    await fs.writeFile(path.join(output,`${name}-checks.json`),JSON.stringify({result,apiMode:'MOCK: actual Chrome/Edge with in-memory Axios adapter; no backend/database',browser:version?.Browser,viewportSizes:['1366x768','1920x768','390x844'],checks,failures,errors,warnings,screenshots,temporaryProfile:profile},null,2))
    console.log(JSON.stringify({browser:name,version:version?.Browser,result,checks:checks.length,failures:failures.map(x=>({label:x.label,reason:x.reason.split('\n')[0]})),screenshots:screenshots.length}))
    if(failures.length)process.exitCode=1
    if(ws?.readyState===WebSocket.OPEN){try{await cdp('Browser.close')}catch{}ws.close()}
    browser?.kill()
  }
}
