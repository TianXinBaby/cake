import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:5180/src/shop/phase10-preview.html'
const output = path.resolve('../reports/phase10-evidence/browser')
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
    await until('!!window.phase10Preview && !!document.querySelector("#app > *")', 'preview mounted')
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
    profile = await fs.mkdtemp(path.join(os.tmpdir(), `cake-phase10-${name}-`))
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
    const pagesToCheck = [
      ['ui01', '/login', '账号登录'], ['ui08', '/register', '顾客注册'], ['ui07', '/profile', '个人中心'],
      ['ui12', '/merchants', '选择心仪的蛋糕店'], ['ui13', '/merchants/9007199254740993', '本店蛋糕'],
      ['ui02', '/shop/9007199254740993', '经典奶油'], ['ui10', '/shop/products/18446744073709551611', '购买数量'],
      ['ui09', '/checkout', '履约与联系信息'], ['ui03', '/orders/mine', 'MOCK202612100077'],
    ]
    for (const [id, route, expected] of pagesToCheck) for (const width of [1366, 390]) await scenario(`${id}-${width}`, async () => {
      await navigate(route, { width }); await text(expected)
      ok(`${id}-${width}: expected page with mock adapter`)
      ok(`${id}-${width}: unique h1`, await evaluate('document.querySelectorAll("h1").length===1'))
      await overflow(`${id}-${width}`)
      ok(`${id}-${width}: images have dimensions and object fit`, await evaluate('[...document.querySelectorAll(".product-image img")].every(i=>i.getBoundingClientRect().width>0 && getComputedStyle(i).objectFit!=="fill")'))
      await screenshot(`${id}-${width}`, true)
    })
    await scenario('keyboard-login', async () => {
      await navigate('/login'); await click('#login-username'); await key('Tab')
      ok('keyboard: Tab moves from phone to password', await evaluate('document.activeElement.id==="login-password"'))
      const outline = await evaluate('getComputedStyle(document.activeElement).outlineStyle')
      ok('keyboard: focus remains visible', outline !== 'none')
      await screenshot('login-keyboard')
    })
    await scenario('registration-errors-success', async () => {
      await navigate('/register', { width: 390 }); await click('.register-submit')
      await until('document.querySelectorAll("[aria-invalid=true]").length===4', 'registration required errors')
      ok('register: four local required errors prevent request', await evaluate('!phase10Preview.seen.some(r=>r.url==="/auth/register")'))
      await input('#register-phone', '13800138002'); await input('#register-nickname', '模拟昵称'); await input('#register-password', 'mock-pass'); await input('#register-confirm-password', 'mock-pass')
      await click('.register-submit'); await text('手机号已注册')
      ok('register: duplicate phone field linked to error', await evaluate('document.querySelector("#register-phone").getAttribute("aria-describedby").includes("errors")'))
      await screenshot('register-duplicate-390', true)
      await input('#register-phone', '13800138009'); await click('.register-submit'); await until('phase10Preview.application.router.currentRoute.value.path==="/login"', 'registration returned to login')
      ok('register: returns to login without authentication', await evaluate('phase10Preview.application.router.currentRoute.value.path==="/login" && !phase10Preview.auth.isAuthenticated'))
      ok('register: request whitelist excludes role/status/binding/confirmation', await evaluate('phase10Preview.seen.filter(r=>r.url==="/auth/register").every(r=>Object.keys(r.body).sort().join(",")==="nickname,password,phone")'))
    })
    await scenario('profile-errors-password', async () => {
      await navigate('/profile', { width: 390 }); await text('账号资料')
      await input('#profile-nickname', '字段错误'); await click('.profile-nickname-form button[type=submit]'); await text('请重新输入昵称')
      ok('profile: multiple server field messages and draft retained', await evaluate('document.querySelector("#profile-nickname").value==="字段错误" && document.body.textContent.includes("该昵称格式不正确")'))
      await screenshot('profile-field-errors-390', true)
      await input('#profile-nickname', '新的模拟昵称'); await click('.profile-nickname-form button[type=submit]'); await text('昵称已保存')
      await input('#profile-old-password', 'wrong-pass'); await input('#profile-new-password', 'new-pass'); await input('#profile-confirm-password', 'new-pass'); await click('.profile-password-form button[type=submit]'); await text('原密码错误')
      ok('profile: wrong original password retains session', await evaluate('phase10Preview.auth.isAuthenticated'))
      await input('#profile-old-password', 'old-pass'); await click('.profile-password-form button[type=submit]'); await text('密码修改成功，请重新登录')
      ok('profile: successful change clears auth', await evaluate('!phase10Preview.auth.isAuthenticated'))
    })
    await scenario('merchant-search-pagination-detail', async () => {
      await navigate('/merchants'); await text('奶油星球')
      await click('.cake-pagination button:last-child'); await until('phase10Preview.seen.some(r=>r.url==="/merchants" && r.params.page===2)', 'merchant next page')
      ok('merchants: pagination sends page two')
      await input('#merchant-keyword', '莓好'); await click('.merchant-search button[type=submit]'); await until('document.querySelectorAll(".cake-merchant-card").length===1 || document.querySelectorAll(".merchant-list-grid a").length===1', 'merchant filter')
      ok('merchants: search resets page one and filters', await evaluate('phase10Preview.seen.filter(r=>r.url==="/merchants").at(-1).params.page===1 && phase10Preview.seen.at(-1).params.keyword==="莓好"'))
      await click('.merchant-list-grid a'); await text('本店蛋糕')
      ok('merchant detail: all product/category calls carry selected big ID', await evaluate('phase10Preview.seen.filter(r=>["/products","/categories"].includes(r.url)).every(r=>r.params.merchantId==="9007199254740994")'))
    })
    await scenario('shop-filter-soldout', async () => {
      await navigate('/shop/9007199254740993'); await text('已售罄'); await click('.shop-categories button:last-child')
      await until('phase10Preview.seen.some(r=>r.url==="/products" && r.params.categoryId==="7")', 'category filter')
      ok('shop: category query remains in current merchant')
      await navigate('/shop/products/18446744073709551612'); await text('已售罄，无法下单')
      ok('product detail: soldout cannot order', await evaluate('document.querySelector(".product-detail-actions button").disabled'))
      await screenshot('soldout-detail-390', true)
    })
    await scenario('cross-shop-confirmation', async () => {
      await navigate('/shop/9007199254740993', { cart: '1', width: 390 }); await text('经典奶油')
      await evaluate('void(phase10Preview.application.router.push("/shop/9007199254740994"))')
      await until('!!document.querySelector(".el-message-box")', 'switch shop confirmation')
      await screenshot('switch-shop-390')
      await click('.el-message-box__btns button:first-child'); await wait(100)
      ok('switch cancel: original route and cart retained', await evaluate('phase10Preview.application.router.currentRoute.value.path==="/shop/9007199254740993" && phase10Preview.cart.merchantId==="9007199254740993" && phase10Preview.cart.count===1'))
      await evaluate('void(phase10Preview.application.router.push("/shop/9007199254740994"))')
      await until('!!document.querySelector(".el-message-box")', 'second switch confirmation'); await click('.el-message-box__btns button:last-child'); await text('第二家独立店铺')
      ok('switch confirm: target route and cleared cart', await evaluate('phase10Preview.application.router.currentRoute.value.path==="/shop/9007199254740994" && !phase10Preview.cart.hasItems'))
    })
    await scenario('checkout-network-idempotency', async () => {
      await navigate('/checkout'); await text('履约与联系信息'); await input('#checkout-address', '模拟配送地址')
      await evaluate('phase10Preview.setScenario("network-retry")'); await click('.checkout-submit'); await text('网络连接异常')
      ok('checkout: network error preserves contact input', await evaluate('document.querySelector("#checkout-address").value==="模拟配送地址"'))
      await click('.checkout-submit'); await text('后端金额合计 ¥129.00')
      ok('checkout: unchanged retry uses same request ID', await evaluate('(()=>{const r=phase10Preview.seen.filter(r=>r.method==="post" && r.url==="/orders");return r.length===2 && r[0].body.requestId===r[1].body.requestId})()'))
      ok('checkout: no client prices/totals/status fields', await evaluate('phase10Preview.seen.filter(r=>r.method==="post" && r.url==="/orders").every(r=>Object.keys(r.body).sort().join(",")==="address,items,merchantId,orderType,phone,receiver,remark,requestId" && Object.keys(r.body.items[0]).sort().join(",")==="productId,quantity")'))
      await screenshot('checkout-backend-amount', true)
    })
    await scenario('checkout-pickup-mixed-cart', async () => {
      await navigate('/checkout', { width: 390 }); await text('履约与联系信息'); await click('input[type=radio][value="2"]')
      ok('checkout: pickup hides delivery address', await evaluate('!document.querySelector("#checkout-address")'))
      await evaluate('phase10Preview.cart.items[0].merchantId="9007199254740994"'); await click('.checkout-submit'); await text('选购内容包含不同店铺')
      ok('checkout: mixed merchant blocked before request', await evaluate('!phase10Preview.seen.some(r=>r.method==="post" && r.url==="/orders")'))
      await screenshot('checkout-mixed-store-390', true)
    })
    await scenario('orders-payment-failure-success-timeline', async () => {
      await navigate('/orders/mine', { width: 390 }); await text('历史商品快照')
      ok('orders: paid order has no pay/cancel buttons', await evaluate('!document.querySelectorAll(".order-card")[1].querySelector(".danger-button,.primary-button")'))
      await click('.order-card:first-child .order-actions button:first-child'); await until('!!document.querySelector(".cake-order-timeline,.order-timeline") || !!document.querySelector(".order-detail ol")', 'timeline')
      await click('.order-card:first-child .order-actions .primary-button'); await text('模拟支付，不发生真实扣款')
      await until('document.querySelector("[role=dialog]").contains(document.activeElement)', 'payment dialog focus')
      await key('Tab', 8)
      ok('payment dialog: keyboard focus contained', await evaluate('document.querySelector("[role=dialog]").contains(document.activeElement)'))
      const bounds = await evaluate('(()=>{const r=document.querySelector("[role=dialog]").getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,bottom:r.bottom,w:innerWidth,h:innerHeight}})()')
      ok('payment dialog: fits mobile viewport', bounds.x>=0 && bounds.right<=bounds.w && bounds.y>=0 && bounds.bottom<=bounds.h)
      await screenshot('payment-dialog-390')
      await key('Escape'); await until('!document.querySelector("[role=dialog]")', 'Escape closes payment dialog')
      ok('payment dialog: Escape restores opener focus', await evaluate('document.activeElement===document.querySelector(".order-card:first-child .order-actions .primary-button")'))
      await click('.order-card:first-child .order-actions .primary-button')
      await click('[role=dialog] input[value=fail]'); await click('[role=dialog] .primary-button'); await text('模拟支付失败，订单状态未改变')
      await until('!document.querySelector("[role=dialog]") && !document.querySelector(".order-card:first-child .order-actions .primary-button").disabled', 'payment failure refresh completed')
      ok('payment failure409: fresh order fetched and remains pending', await evaluate('phase10Preview.orders[0].status===0 && phase10Preview.seen.filter(r=>r.url==="/orders/77").length>=3'))
      await click('.order-card:first-child .order-actions .primary-button'); await click('[role=dialog] .primary-button'); await text('模拟支付成功，等待商家接单')
      await until('!document.querySelector(".order-card:first-child .danger-button")', 'paid actions refreshed')
      ok('payment success: order has no customer cancel action', await evaluate('!document.querySelector(".order-card:first-child .danger-button") && phase10Preview.orders[0].status===7'))
      await screenshot('orders-paid-390', true)
    })
    await scenario('orders-cancel-validation', async () => {
      await navigate('/orders/mine'); await text('历史商品快照'); await click('.order-card:first-child .danger-button'); await click('[role=dialog] .primary-button'); await text('取消原因须为1～200个字符')
      ok('cancel: required reason prevents request', await evaluate('!phase10Preview.seen.some(r=>r.url.endsWith("/cancel"))'))
      await input('#customer-cancel-reason', '顾客演示取消'); await click('[role=dialog] .primary-button'); await text('订单已取消，库存已回补')
      await until('!document.querySelector(".order-card:first-child .danger-button")', 'cancelled actions refreshed')
      ok('cancel: confirmed reason submitted and terminal actions absent', await evaluate('phase10Preview.seen.some(r=>r.url==="/orders/77/cancel" && r.body.reason==="顾客演示取消") && !document.querySelector(".order-card:first-child .danger-button")'))
    })
    await scenario('orders-countdown-expiry', async () => {
      await navigate('/orders/mine', { scenario: 'countdown' }); await text('MOCK202612100077')
      await until('document.body.textContent.includes("已超时，等待系统确认最终状态")', 'countdown expiry')
      ok('timeout: pay button disabled without client status mutation', await evaluate('document.querySelector(".order-card:first-child .primary-button").disabled && phase10Preview.orders[0].status===0'))
      ok('timeout: refreshes backend detail', await evaluate('phase10Preview.seen.filter(r=>r.url==="/orders/77").length>=2'))
      await screenshot('orders-expired')
    })
    await scenario('unavailable-empty-loading-errors', async () => {
      await navigate('/merchants/999'); await text('店铺不存在或已停用'); ok('404: friendly unavailable shop and return list', await evaluate(`!!document.querySelector('.cake-error-state a[href="/merchants"]')`))
      await navigate('/shop/products/999'); await text('商品不存在或已下架'); ok('404: unavailable product')
      await navigate('/merchants', { scenario: 'empty', width: 390 }); await text('暂无符合条件的店铺'); await screenshot('empty-merchants-390')
      ok('empty: distinct from failure')
      await navigate('/merchants', { scenario: 'loading', width: 390 }); await text('正在加载店铺'); await screenshot('loading-merchants-390'); ok('loading: readable live status', await evaluate('!!document.querySelector("[role=status][aria-busy=true]")'))
      await navigate('/merchants', { scenario: 'server-error' }); await text('操作失败，请稍后重试'); ok('500: safe feedback hides private server details', await evaluate('!document.body.textContent.includes("private SQL") && !!document.querySelector(".cake-error-state button")'))
      await evaluate('phase10Preview.setScenario("normal")'); await click('.cake-error-state button'); await text('奶油星球'); ok('500: retry recovers public page')
    })
    await scenario('authentication-roles', async () => {
      await navigate('/orders/mine', { anonymous: '1' }); await text('账号登录'); ok('anonymous: protected page redirects to login with source', await evaluate('phase10Preview.application.router.currentRoute.value.query.redirect==="/orders/mine"'))
      await navigate('/profile', { scenario: 'unauthorized' }); await text('账号登录'); ok('40102: clears auth and returns login', await evaluate('!phase10Preview.auth.isAuthenticated'))
      for (const role of ['ADMIN', 'MERCHANT', 'CUSTOMER']) {
        await navigate('/profile', { role }); await text('账号资料'); ok(`${role}: own profile uses matching role layout`, await evaluate(`!!document.querySelector('.${role.toLowerCase()}-shell')`))
        if (role === 'MERCHANT') ok('merchant: readonly big binding ID', await evaluate('document.querySelector("[data-testid=profile-merchant]").textContent.includes("9007199254740993")'))
      }
      await navigate('/orders/mine', { role: 'MERCHANT' }); await text('无权限访问顾客订单'); ok('role: merchant blocked from customer orders')
    })
    await scenario('anonymous-selection-and-role-login', async () => {
      await navigate('/shop/products/18446744073709551611', { anonymous: '1' }); await text('购买数量')
      await click('.product-detail-actions button'); await until('phase10Preview.application.router.currentRoute.value.path==="/login"', 'anonymous selection redirected')
      ok('anonymous product selection: login keeps checkout target and cart', await evaluate('phase10Preview.application.router.currentRoute.value.query.redirect==="/checkout" && phase10Preview.cart.hasItems'))
      for (const [role, destination] of [['CUSTOMER', '/merchants'], ['MERCHANT', '/merchant/orders'], ['ADMIN', '/admin/merchants']]) {
        await navigate('/login', { role }); await input('#login-username', '13800138002'); await input('#login-password', 'mock-pass'); await click('.login-submit')
        await until(`phase10Preview.application.router.currentRoute.value.path===${JSON.stringify(destination)}`, `login ${role} destination`)
        ok(`${role}: login follows server role to ${destination}`)
      }
    })
    ok('no uncaught JavaScript exceptions', errors.length === 0)
    ok('no Vue/component console warnings or errors', warnings.length === 0)
  } catch (error) { failures.push({ label: 'browser infrastructure', reason: error.stack }) }
  finally {
    const result = failures.length ? 'FAIL' : 'PASS'
    await fs.writeFile(path.join(output, `${name}-checks.json`), JSON.stringify({ result, apiMode: 'MOCK: real Chrome/Edge with in-memory Axios adapter; no backend or database connection', browser: version?.Browser, viewportSizes: ['1366x768', '390x844'], checks, failures, errors, warnings, screenshots, temporaryProfile: profile }, null, 2))
    console.log(JSON.stringify({ browser: name, version: version?.Browser, result, checks: checks.length, failures: failures.map((failure) => ({ label: failure.label, reason: failure.reason.split('\n')[0] })), screenshots: screenshots.length }))
    if (failures.length) process.exitCode = 1
    if (ws?.readyState === WebSocket.OPEN) { try { await cdp('Browser.close') } catch {} ws.close() }
    browser?.kill()
  }
}
