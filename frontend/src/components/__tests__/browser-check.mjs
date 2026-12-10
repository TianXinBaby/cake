import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:5179/src/components/__tests__/phase9-preview.html'
const output = path.resolve('node_modules/.cache/phase9-evidence/browser')
await fs.mkdir(output, { recursive: true })
const browsers = [
  ['chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
  ['edge', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],
]
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
for (const [name, executable] of browsers) {
  const checks = [], errors = [], warnings = [], screenshots = [], contrast = []
  let browser, ws, serial = 0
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
    const deadline = Date.now() + 15000
    while (Date.now() < deadline) { if (await evaluate(expression)) return; await wait(75) }
    throw new Error(`Timed out: ${label}`)
  }
  async function click(selector) {
    await until(`!!document.querySelector(${JSON.stringify(selector)})`, selector)
    const point = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()`)
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  }
  async function key(key, modifiers = 0) {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, modifiers })
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, modifiers })
  }
  async function screenshot(label, full = false) {
    const metrics = await cdp('Page.getLayoutMetrics')
    const data = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(full ? { clip: { x: 0, y: 0, width: metrics.cssContentSize.width, height: metrics.cssContentSize.height, scale: 1 } } : {}) })
    const file = `${name}-${label}.png`
    const buffer = Buffer.from(data.data, 'base64')
    assert(buffer.length > 3000, 'nontrivial screenshot')
    await fs.writeFile(path.join(output, file), buffer); screenshots.push(file)
  }
  async function navigate(query, width = 1366, height = 768) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
    await cdp('Page.navigate', { url: base + '?' + new URLSearchParams(query) })
    await until('!!window.phase9Preview && !!document.querySelector("#app > *")', 'preview mounted')
    await wait(180)
  }
  async function overflow(label) {
    const measurement = await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
    ok(`${label}: no page horizontal overflow (${measurement.scroll}/${measurement.width})`, measurement.scroll <= measurement.width)
  }
  try {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), `cake-phase9-${name}-`))
    browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    let port
    for (let i = 0; i < 150; i++) {
      try { port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); if (port) break } catch {}
      await wait(100)
    }
    assert(port, 'browser CDP available')
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    ws = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
    ws.addEventListener('message', (event) => {
      const data = JSON.parse(event.data)
      if (data.id) { const call = pending.get(data.id); if (!call) return; clearTimeout(call.timer); pending.delete(data.id); data.error ? call.reject(new Error(JSON.stringify(data.error))) : call.resolve(data.result); return }
      if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text)
      if (data.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(data.params.type)) warnings.push(data.params.args.map((arg) => arg.value || arg.description).join(' '))
    })
    await cdp('Page.enable'); await cdp('Runtime.enable')
    for (const role of ['customer', 'merchant', 'admin']) {
      for (const [width, height] of [[1366, 768], [390, 844]]) {
        const label = `${role}-${width}`
        await navigate({ role }, width, height)
        ok(`${label}: single header and main`, await evaluate('document.querySelectorAll("header").length===1 && document.querySelectorAll("main").length===1'))
        ok(`${label}: correct role layout`, await evaluate(`!!document.querySelector('.${role}-shell')`))
        ok(`${label}: no future page links`, await evaluate(`![...document.querySelectorAll('nav a')].some(a=>a.getAttribute('href').includes('dashboard') || a.getAttribute('href').includes('admin/orders'))`))
        await overflow(label)
        await screenshot(label, true)
        if (width === 390) {
          ok(`${label}: navigation starts collapsed`, await evaluate('getComputedStyle(document.querySelector(".admin-sidebar")).display==="none"'))
          await click('.cake-nav-toggle')
          ok(`${label}: responsive menu opens`, await evaluate('document.querySelector(".cake-nav-toggle").getAttribute("aria-expanded")==="true" && getComputedStyle(document.querySelector(".admin-sidebar")).display!=="none"'))
          await evaluate('document.querySelector(".admin-sidebar a").focus()'); await key('Escape')
          ok(`${label}: Escape closes menu and restores focus`, await evaluate('document.activeElement.classList.contains("cake-nav-toggle") && document.querySelector(".cake-nav-toggle").getAttribute("aria-expanded")==="false"'))
        }
        await click('#open-confirm')
        await until('!!document.querySelector("[role=dialog]") && document.querySelector("[role=dialog]").contains(document.activeElement)', 'dialog focus')
        await key('Tab', 8)
        ok(`${label}: Shift+Tab stays inside dialog`, await evaluate('document.activeElement===document.querySelector("[role=dialog] button:last-child")'))
        await key('Tab')
        ok(`${label}: Tab wraps to cancel`, await evaluate('document.activeElement===document.querySelector("[role=dialog] button")'))
        await screenshot(`${label}-dialog`)
        await key('Escape')
        await until('!document.querySelector("[role=dialog]")', 'cancel dialog')
        ok(`${label}: focus returns to opener`, await evaluate('document.activeElement.id==="open-confirm"'))
        await click('#open-confirm')
        await until('!!document.querySelector("[role=dialog] button.primary-button")', 'confirm button')
        await evaluate('document.querySelector("[role=dialog] button.primary-button").click();document.querySelector("[role=dialog] button.primary-button").click()')
        ok(`${label}: confirm synchronously locks duplicate submission`, await evaluate('document.querySelector("[role=dialog] button.primary-button").disabled'))
        await until('!document.querySelector("[role=dialog]")', 'confirmation finished')
        ok(`${label}: confirmation emitted once`, await evaluate('document.body.textContent.includes("确认 1 次")'))
        await click('#validate-form')
        await until('!!document.querySelector("input[name=name][aria-invalid=true]")', 'field error')
        ok(`${label}: field error references exist`, await evaluate('document.querySelector("input[name=name]").getAttribute("aria-describedby").split(" ").every(id=>document.getElementById(id))'))
        ok(`${label}: inclusive end date`, await evaluate('document.querySelector("input[name=endDate]").value==="2026-11-30"'))
        ok(`${label}: range granularity control is readable`, await evaluate('document.querySelector(".cake-statistics-range .cake-select").getBoundingClientRect().width>=150'))
        ok(`${label}: disabled button cannot act`, await evaluate('[...document.querySelectorAll("button")].some(b=>b.disabled && b.textContent.includes("不可用"))'))
        if (width === 1366) {
          const ratios = await evaluate(`(() => {
            const s=getComputedStyle(document.querySelector('.cake-role-shell'));
            const rgb=x=>x.trim().match(/[a-f0-9]{2}/gi).slice(0,3).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
            const lum=x=>{const c=rgb(x);return c[0]*.2126+c[1]*.7152+c[2]*.0722};
            return ['primary','text','text-muted','success','warning','danger','info'].map(k=>{const fg=s.getPropertyValue('--cake-color-'+k);const bg=s.getPropertyValue('--cake-color-'+(['primary','text','text-muted'].includes(k)?'surface':k+'-soft'));const a=lum(fg),b=lum(bg);return {token:k,foreground:fg.trim(),background:bg.trim(),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})
          })()`)
          contrast.push({ role, ratios })
          ok(`${label}: core token text contrast >=4.5`, ratios.every((ratio) => ratio.ratio >= 4.5))
          const control = await evaluate(`(() => {
            const s=getComputedStyle(document.querySelector('.cake-role-shell'));
            const lum=x=>{const c=x.trim().match(/[a-f0-9]{2}/gi).slice(0,3).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722};
            const fg=s.getPropertyValue('--cake-color-control-border'),bg=s.getPropertyValue('--cake-color-surface');const a=lum(fg),b=lum(bg);
            return {foreground:fg.trim(),background:bg.trim(),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),inputShadow:getComputedStyle(document.querySelector('.cake-input .el-input__wrapper')).boxShadow,selectShadow:getComputedStyle(document.querySelector('.cake-select .el-select__wrapper')).boxShadow}
          })()`)
          contrast.push({ role, control })
          ok(`${label}: public control boundary contrast >=3`, control.ratio >= 3)
          ok(`${label}: input/select boundaries are visibly drawn`, control.inputShadow !== 'none' && control.selectShadow !== 'none')
        }
      }
    }
    await navigate({ role: 'customer' }, 320, 740); await overflow('customer-320'); await screenshot('customer-320', true)
    for (const status of [401,403,404,409,423,500]) {
      await click(`[data-error-status="${status}"]`)
      ok(`HTTP ${status}: readable alert`, await evaluate('!!document.querySelector(".cake-error-state[role=alert]")'))
    }
    await screenshot('error-feedback')
    await click('.cake-error-state button')
    ok('error retry emits action', await evaluate('document.body.textContent.includes("已重试 1 次")'))
    const pagesToCheck = [
      ['CUSTOMER', '/login', '登录'], ['CUSTOMER', '/shop/5', '草莓奶油蛋糕'],
      ['CUSTOMER', '/shop/products/21', '草莓奶油蛋糕'], ['CUSTOMER', '/checkout', '确认订单'],
      ['CUSTOMER', '/orders/mine', '我的订单'], ['MERCHANT', '/merchant/orders', 'PREVIEW202612100077'],
      ['MERCHANT', '/merchant/products', '草莓奶油蛋糕'], ['MERCHANT', '/merchant/categories', '经典奶油'],
      ['ADMIN', '/admin/merchants', '奶油星球'], ['ADMIN', '/admin/users', '顾客'],
    ]
    for (const [role, route, text] of pagesToCheck) {
      for (const width of [1366, 390]) {
        await navigate({ role, path: route }, width, width === 390 ? 844 : 768)
        await until(`document.body.textContent.includes(${JSON.stringify(text)})`, `existing page ${route}`)
        if (route === '/login') await until('!!document.querySelector(".login-form input[type=password]") && window.phase9Preview.application.router.currentRoute.value.path === "/login"', 'anonymous login form')
        await overflow(`${route}-${width}`)
        ok(`${route}-${width}: existing page rendered with fixture adapter`)
        if (route !== '/login') {
          ok(`${route}-${width}: common logout visible`, await evaluate('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="退出登录")'))
          ok(`${route}-${width}: no duplicated page header/main`, await evaluate('document.querySelectorAll(".shop-header,.admin-header").length===1 && document.querySelectorAll("main").length===1'))
        }
        await screenshot(`existing-${route.replaceAll('/', '-').slice(1)}-${width}`)
      }
    }
    ok('no uncaught JavaScript errors', errors.length === 0)
    ok('no Vue/component console warnings or errors', warnings.length === 0)
    await fs.writeFile(path.join(output, `${name}-checks.json`), JSON.stringify({ result: 'PASS', browser: version.Browser, checks, contrast, errors, warnings, screenshots, apiMode: 'in-memory Axios adapter; no backend or database connection' }, null, 2))
    console.log(JSON.stringify({ browser: version.Browser, result: 'PASS', checks: checks.length, screenshots: screenshots.length }))
  } catch (error) {
    try { await screenshot('failure') } catch {}
    await fs.writeFile(path.join(output, `${name}-checks.json`), JSON.stringify({ result: 'FAIL', reason: error.stack, checks, contrast, errors, warnings, screenshots }, null, 2))
    console.error(`${name}: ${error.stack}`); process.exitCode = 1
  } finally {
    if (ws?.readyState === WebSocket.OPEN) { try { await cdp('Browser.close') } catch {} ws.close() }
    browser?.kill()
  }
}
