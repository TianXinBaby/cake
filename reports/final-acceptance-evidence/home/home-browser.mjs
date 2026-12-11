#!/usr/bin/env node
/**
 * 首页 HomeView 真实浏览器自检（原生 CDP，无第三方依赖）。
 *
 * 目标：真实 Chrome/Edge 无头浏览器打开真实 Vite（http://127.0.0.1:5173）
 * 与真实 Spring Boot 后端（http://127.0.0.1:8080），确认根路径 `/` 不再是空白出口，
 * 并验证 1366x768 / 1920x1080 / 390x844 三种尺寸的匿名首页、三种登录角色的首页导航。
 *
 * 运行前置（由 Lead 启动，脚本不启动/停止服务）：
 *   - Vite dev server 127.0.0.1:5173（/api 代理到 8080）
 *   - 真实后端 JAR 127.0.0.1:8080 + 隔离 MySQL（测试库 cake_order_system_phase13_test）
 *
 * 凭据通过环境变量注入，不写入本文件与证据：
 *   HOME_ADMIN_PHONE / HOME_ADMIN_PASSWORD
 *   HOME_MERCHANT_PHONE / HOME_MERCHANT_PASSWORD
 *   HOME_CUSTOMER_PHONE / HOME_CUSTOMER_PASSWORD
 *
 * 用法（工作目录不限）：
 *   node.exe reports/final-acceptance-evidence/home/home-browser.mjs
 *   node.exe reports/final-acceptance-evidence/home/home-browser.mjs --browser=edge
 *   node.exe reports/final-acceptance-evidence/home/home-browser.mjs --dry-run
 *
 * 证据输出：本脚本所在目录下的 PNG 截图 + home-checks.json（不含密码、JWT、Authorization）。
 */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPT_FILE = fileURLToPath(import.meta.url)
const OUTPUT_DIR = path.dirname(SCRIPT_FILE)
const SITE_URL = process.env.HOME_SITE_URL || 'http://127.0.0.1:5173'
const BACKEND_URL = process.env.HOME_BACKEND_URL || 'http://127.0.0.1:8080'
const BROWSERS = {
  chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
}
const VIEWPORTS = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '390x844', width: 390, height: 844, mobile: true },
]
const ROLE_ACCOUNTS = [
  { role: 'ADMIN', label: '平台管理员', envPhone: 'HOME_ADMIN_PHONE', envPassword: 'HOME_ADMIN_PASSWORD', navEntry: '平台管理', hasOrders: false },
  { role: 'MERCHANT', label: '商家', envPhone: 'HOME_MERCHANT_PHONE', envPassword: 'HOME_MERCHANT_PASSWORD', navEntry: '商家中心', hasOrders: false },
  { role: 'CUSTOMER', label: '顾客', envPhone: 'HOME_CUSTOMER_PHONE', envPassword: 'HOME_CUSTOMER_PASSWORD', navEntry: '我的订单', hasOrders: true },
]
const HERO_IMAGE_SELECTOR = '.home-hero img'
const CONSOLE_NOISE = [
  /\[vite\]/i,
  /net::ERR_/i,
  /Failed to load resource/i,
  /WebSocket connection to/i,
  /Download the Vue Devtools/i,
  /DevTools failed to load source map/i,
  /favicon/i,
]
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const isoNow = () => new Date().toISOString()
const firstLine = (value) => String(value ?? '').split(/\r?\n/)[0].slice(0, 300)
const phoneSuffix = (phone) => String(phone ?? '').slice(-4)

function parseArgs(argv) {
  const options = { browser: 'chrome', dryRun: false }
  for (const argument of argv) {
    if (argument === '--dry-run') options.dryRun = true
    else if (argument.startsWith('--browser=')) {
      const name = argument.slice('--browser='.length).trim().toLowerCase()
      if (!BROWSERS[name]) throw new Error(`未知浏览器：${name}；可选 chrome、edge`)
      options.browser = name
    } else if (argument === '--help' || argument === '-h') {
      console.log('用法：node.exe home-browser.mjs [--browser=chrome|edge] [--dry-run]')
      process.exit(0)
    } else if (argument === '--') continue
    else throw new Error(`未知参数：${argument}`)
  }
  return options
}

function accountOf(role) {
  const definition = ROLE_ACCOUNTS.find((item) => item.role === role)
  const phone = process.env[definition.envPhone] || ''
  const password = process.env[definition.envPassword] || ''
  return { ...definition, phone, password, configured: Boolean(phone && password) }
}

// ---------------------------------------------------------------------------
// 前置检查：服务与数据必须真实存在。
// ---------------------------------------------------------------------------
async function preflight(options) {
  const executable = BROWSERS[options.browser]
  await fs.access(executable).catch(() => { throw new Error(`浏览器不存在：${executable}`) })
  const site = await fetch(`${SITE_URL}/`, { signal: AbortSignal.timeout(5000) }).catch((error) => {
    throw new Error(`Vite 前端不可达：${firstLine(error.message)}（脚本不自行启动服务）`)
  })
  if (!site.ok) throw new Error(`Vite 前端返回 HTTP ${site.status}`)
  const html = await site.text()
  if (!html.includes('id="app"')) throw new Error('5173 响应不是预期 Vite 应用页面')
  const backend = await fetch(`${BACKEND_URL}/api/merchants`, { signal: AbortSignal.timeout(5000) }).catch((error) => {
    throw new Error(`真实后端不可达：${firstLine(error.message)}`)
  })
  const body = await backend.json().catch(() => null)
  if (!body || body.code !== 200 || !Array.isArray(body.data?.records)) {
    throw new Error('8080 /api/merchants 未返回统一信封与真实店铺数据')
  }
  return { executable, merchantRecords: body.data.records.length }
}

async function ensureCustomer(account, problems) {
  if (!account.configured) {
    problems.push('未通过环境变量提供 CUSTOMER_PHONE / CUSTOMER_PASSWORD，跳过顾客登录场景')
    return false
  }
  const login = async () => {
    const response = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: account.phone, password: account.password }),
      signal: AbortSignal.timeout(10000),
    })
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  const current = await login()
  if (current.body?.code === 200) return true
  const registration = await fetch(`${BACKEND_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: account.phone, nickname: '首页验收顾客', password: account.password }),
    signal: AbortSignal.timeout(10000),
  })
  const registered = await registration.json().catch(() => null)
  if (registered?.code !== 200) {
    problems.push(`顾客账号登录失败且注册失败：HTTP ${registration.status} / code ${registered?.code}`)
    return false
  }
  const retry = await login()
  if (retry.body?.code !== 200) {
    problems.push(`顾客账号注册成功后登录仍失败：code ${retry.body?.code}`)
    return false
  }
  return true
}

// ---------------------------------------------------------------------------
// 极简 CDP 客户端。
// ---------------------------------------------------------------------------
class Page {
  constructor(label, ws) {
    this.label = label
    this.ws = ws
    this.serial = 0
    this.pending = new Map()
    this.requests = []
    this.requestIds = new Map()
    this.consoleErrors = []
    this.pageErrors = []
    this.consoleNoise = []
    ws.addEventListener('message', (event) => this.onMessage(event))
  }

  static async connect(label, wsUrl) {
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', () => reject(new Error(`${label} CDP 连接失败`)), { once: true })
    })
    return new Page(label, ws)
  }

  onMessage(event) {
    let data
    try { data = JSON.parse(event.data) } catch { return }
    if (data.id) {
      const call = this.pending.get(data.id)
      if (!call) return
      clearTimeout(call.timer)
      this.pending.delete(data.id)
      if (data.error) call.reject(new Error(`${this.label} CDP ${call.method} 失败：${JSON.stringify(data.error)}`))
      else call.resolve(data.result)
      return
    }
    const params = data.params || {}
    if (data.method === 'Network.requestWillBeSent') {
      const url = String(params.request?.url || '')
      if (!url.includes('/api/')) return
      const entry = {
        method: String(params.request?.method || 'GET'),
        path: url.replace(SITE_URL, '').split('?')[0],
        status: null,
        ts: Date.now(),
      }
      this.requests.push(entry)
      this.requestIds.set(params.requestId, entry)
    } else if (data.method === 'Network.responseReceived') {
      const tracked = this.requestIds.get(params.requestId)
      if (tracked) tracked.status = params.response?.status ?? null
    } else if (data.method === 'Runtime.exceptionThrown') {
      const text = String(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || '未知异常')
      if (isNoise(text)) this.consoleNoise.push({ source: 'exception', text: firstLine(text) })
      else this.pageErrors.push(firstLine(text))
    } else if (data.method === 'Runtime.consoleAPICalled') {
      const type = String(params.type || '')
      if (type !== 'error' && type !== 'warning') return
      const text = (params.args || []).map((argument) => argument.value ?? argument.description ?? '').join(' ')
      if (isNoise(text)) this.consoleNoise.push({ source: `console.${type}`, text: firstLine(text) })
      else if (type === 'error') this.consoleErrors.push(firstLine(text))
      else this.consoleNoise.push({ source: 'console.warning', text: firstLine(text) })
    } else if (data.method === 'Log.entryAdded') {
      const entry = params.entry || {}
      const text = String(entry.text || '')
      if (entry.level === 'error') {
        if (isNoise(text)) this.consoleNoise.push({ source: 'log', text: firstLine(text) })
        else this.consoleErrors.push(firstLine(text))
      }
    }
  }

  send(method, params = {}, timeout = 25000) {
    const id = ++this.serial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`${this.label} CDP ${method} 超时`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async enable() {
    await this.send('Page.enable')
    await this.send('Runtime.enable')
    await this.send('Network.enable')
    try { await this.send('Log.enable') } catch { /* 可选 */ }
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) {
      throw new Error(`[${this.label}] evaluate 异常：${firstLine(result.exceptionDetails.exception?.description || result.exceptionDetails.text)}`)
    }
    return result.result?.value
  }

  async until(expression, label, timeout = 12000) {
    const deadline = Date.now() + timeout
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return true
      } catch (error) {
        lastError = error
      }
      await wait(80)
    }
    throw new Error(`${this.label} 等待超时：${label}${lastError ? `（${firstLine(lastError.message)}）` : ''}`)
  }

  async navigate(url) {
    await this.send('Page.navigate', { url })
    await this.until('document.readyState === "complete" || document.readyState === "interactive"', `加载 ${url}`)
    await this.until('!!document.querySelector("#app > *")', `应用挂载 ${url}`)
    await wait(250)
  }

  async setViewport(viewport) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: Boolean(viewport.mobile),
    })
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: Boolean(viewport.mobile) }).catch(() => {})
    await wait(150)
  }

  async click(selector) {
    await this.until(`!!document.querySelector(${JSON.stringify(selector)})`, `元素 ${selector}`, 10000)
    const point = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: rect.width, height: rect.height };
    })()`)
    if (point.width < 1 || point.height < 1) throw new Error(`${selector} 不可见，无法点击`)
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x: point.x, y: point.y })
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: point.x, y: point.y })
    await wait(120)
  }

  async fill(selector, value) {
    await this.click(selector)
    const filled = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(element, ${JSON.stringify(String(value))});
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return element.value;
    })()`)
    if (String(filled) !== String(value)) throw new Error(`输入未生效：${selector}`)
    await wait(80)
  }

  async key(key, code = key) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code })
    await wait(120)
  }

  async screenshot(name, { full = false } = {}) {
    const safe = String(name).replace(/[^a-z0-9._-]+/gi, '-')
    const file = `${safe}.png`
    const params = { format: 'png', fromSurface: true }
    if (full) {
      const metrics = await this.send('Page.getLayoutMetrics')
      const content = metrics.cssContentSize || metrics.contentSize || { width: 0, height: 0 }
      params.captureBeyondViewport = true
      params.clip = { x: 0, y: 0, width: Math.max(1, Math.ceil(content.width)), height: Math.max(1, Math.ceil(content.height)), scale: 1 }
    }
    const shot = await this.send('Page.captureScreenshot', params)
    const buffer = Buffer.from(shot.data, 'base64')
    if (buffer.length < 4000) throw new Error(`截图内容过小，疑似空白：${file}（${buffer.length} bytes）`)
    await fs.writeFile(path.join(OUTPUT_DIR, file), buffer)
    return { file, bytes: buffer.length, full }
  }

  async close() {
    try { this.ws.close() } catch { /* 忽略 */ }
  }
}

function isNoise(text) {
  return CONSOLE_NOISE.some((pattern) => pattern.test(String(text ?? '')))
}

// 页面内采集与断言所需的 DOM 数据。
const collectDom = `(() => {
  const text = (selector) => document.querySelector(selector)?.textContent.trim() ?? null;
  const visible = (selector) => {
    const element = document.querySelector(selector);
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const navLinks = Array.from(document.querySelectorAll('nav[aria-label="首页导航"] a')).map((link) => ({
    text: link.textContent.trim(),
    href: link.getAttribute('href'),
    current: link.getAttribute('aria-current'),
  }));
  const heroImages = Array.from(document.querySelectorAll('.home-hero img')).map((image) => ({
    src: image.getAttribute('src'),
    loaded: Boolean(image.complete && image.naturalWidth > 0),
    naturalWidth: image.naturalWidth,
  }));
  const cards = Array.from(document.querySelectorAll('.home-shop-grid .cake-merchant-card')).map((card) => ({
    name: card.querySelector('h3')?.textContent.trim() ?? null,
    link: card.querySelector('.home-shop-link')?.getAttribute('href') ?? null,
  }));
  return {
    path: location.pathname + location.search,
    appChildren: document.querySelector('#app')?.children.length ?? 0,
    h1: text('h1'),
    heroTitle: text('#home-hero-title'),
    heroDescription: text('.home-hero-description'),
    heroActions: Array.from(document.querySelectorAll('.home-hero-actions a')).map((link) => ({
      text: link.textContent.trim(),
      href: link.getAttribute('href'),
    })),
    navLinks,
    userLabel: text('.home-user-copy strong'),
    roleLabel: text('.home-user-copy small'),
    hasLogin: Boolean(document.querySelector('.home-login')),
    hasRegister: Boolean(document.querySelector('.home-register')),
    hasSignOut: Boolean(document.querySelector('.home-signout')),
    services: Array.from(document.querySelectorAll('.home-service-card h3')).map((node) => node.textContent.trim()),
    featuredTitle: text('#home-featured-title'),
    featuredDescription: text('.home-featured .home-section-description'),
    featuredCards: cards,
    featuredLoading: Boolean(document.querySelector('.home-featured .cake-loading-state')),
    moreLink: document.querySelector('.home-more-link')?.getAttribute('href') ?? null,
    searchTitle: text('#home-search-title'),
    footerCopyright: text('.home-footer-copyright'),
    notice: text('[data-home-notice]'),
    menuToggleVisible: visible('.home-menu-toggle'),
    menuOpen: document.querySelector('#home-menu')?.classList.contains('is-open') ?? false,
    heroImages,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    viewport: { width: window.innerWidth, height: window.innerHeight },
  };
})()`

function summarize(dom) {
  return {
    path: dom.path,
    h1: dom.h1,
    navLabels: dom.navLinks.map((link) => link.text),
    userLabel: dom.userLabel,
    roleLabel: dom.roleLabel,
    featuredCards: dom.featuredCards,
    services: dom.services,
    heroActions: dom.heroActions,
    notice: dom.notice,
    heroImagesLoaded: dom.heroImages.every((image) => image.loaded),
    overflowX: dom.overflowX,
    viewport: dom.viewport,
  }
}

function assertHomeBase(dom, checks, checksPrefix) {
  const push = (name, ok, detail) => checks.push({ check: `${checksPrefix}.${name}`, ok: Boolean(ok), detail })
  push('root-not-blank', dom.appChildren > 0, `#app children=${dom.appChildren}`)
  push('hero-title', dom.heroTitle === '把每一份甜蜜，送到重要的人身边', dom.heroTitle)
  push('hero-description', dom.heroDescription === '发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。', dom.heroDescription)
  push('hero-image-main', dom.heroActions.some((link) => link.text.includes('浏览蛋糕店') && link.href === '/merchants'), JSON.stringify(dom.heroActions))
  push('services-4', JSON.stringify(dom.services) === JSON.stringify(['多家蛋糕店选择', '多种蛋糕规格', '配送和到店自提', '订单进度查询']), JSON.stringify(dom.services))
  push('featured-title', dom.featuredTitle === '发现心仪的蛋糕店', dom.featuredTitle)
  push('featured-description', dom.featuredDescription === '挑选一家喜欢的店铺，开启甜蜜体验。', dom.featuredDescription)
  push('featured-real-api', !dom.featuredLoading && dom.featuredCards.length >= 1, `cards=${JSON.stringify(dom.featuredCards)}`)
  push('featured-more-link', dom.moreLink === '/merchants', dom.moreLink)
  push('search-title', dom.searchTitle === '按店名，找到想去的那一家', dom.searchTitle)
  push('footer-copyright', dom.footerCopyright === '© 2026 蛋糕店订单管理系统', dom.footerCopyright)
  push('hero-images-loaded', dom.heroImages.every((image) => image.loaded), JSON.stringify(dom.heroImages))
  push('no-horizontal-overflow', dom.overflowX <= 2, `overflowX=${dom.overflowX}px`)
}

function assertAnonymous(dom, checks, prefix) {
  assertHomeBase(dom, checks, prefix)
  const push = (name, ok, detail) => checks.push({ check: `${prefix}.${name}`, ok: Boolean(ok), detail })
  const labels = dom.navLinks.map((link) => link.text)
  push('nav-anonymous', JSON.stringify(labels) === JSON.stringify(['首页', '商家列表']), JSON.stringify(labels))
  push('login-register', dom.hasLogin && dom.hasRegister && !dom.hasSignOut, `login=${dom.hasLogin} register=${dom.hasRegister} signout=${dom.hasSignOut}`)
  push('no-my-orders', !labels.includes('我的订单'), JSON.stringify(labels))
  push('no-role-entry', !labels.includes('平台管理') && !labels.includes('商家中心'), JSON.stringify(labels))
  push('banner-only-primary', dom.heroActions.length === 1 && dom.heroActions[0].href === '/merchants', JSON.stringify(dom.heroActions))
}

function assertRole(dom, role, checks, prefix) {
  assertHomeBase(dom, checks, prefix)
  const push = (name, ok, detail) => checks.push({ check: `${prefix}.${name}`, ok: Boolean(ok), detail })
  const labels = dom.navLinks.map((link) => link.text)
  push('user-info', Boolean(dom.userLabel) && dom.roleLabel === role.label, `${dom.userLabel} / ${dom.roleLabel}`)
  push('sign-out-visible', dom.hasSignOut && !dom.hasLogin && !dom.hasRegister, `signout=${dom.hasSignOut}`)
  push('nav-has-home-and-merchants', labels.includes('首页') && labels.includes('商家列表'), JSON.stringify(labels))
  push('nav-has-personal-center', labels.includes('个人中心'), JSON.stringify(labels))
  if (role.role === 'CUSTOMER') {
    push('nav-my-orders', labels.includes('我的订单'), JSON.stringify(labels))
    push('banner-my-orders', dom.heroActions.some((link) => link.text.includes('我的订单') && link.href === '/orders/mine'), JSON.stringify(dom.heroActions))
    push('no-admin-merchant-entry', !labels.includes('平台管理') && !labels.includes('商家中心'), JSON.stringify(labels))
  } else {
    push('nav-role-entry', labels.includes(role.navEntry), JSON.stringify(labels))
    push('no-my-orders', !labels.includes('我的订单'), JSON.stringify(labels))
    push('banner-only-primary', dom.heroActions.length === 1 && dom.heroActions[0].href === '/merchants', JSON.stringify(dom.heroActions))
  }
}

// ---------------------------------------------------------------------------
// 浏览器进程管理。
// ---------------------------------------------------------------------------
class BrowserHost {
  constructor(profileDir, executable, name) {
    this.profileDir = profileDir
    this.executable = executable
    this.name = name
    this.process = null
    this.port = null
    this.version = null
    this.browserWs = null
    this.serial = 0
    this.pending = new Map()
  }

  static async start(executable, name) {
    const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), `cake-home-${name}-`))
    const host = new BrowserHost(profileDir, executable, name)
    try {
      await host.launch()
      return host
    } catch (error) {
      await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  async launch() {
    this.process = spawn(this.executable, [
      '--headless=new',
      '--disable-gpu',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-networking',
      '--hide-scrollbars',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0',
      `--user-data-dir=${this.profileDir}`,
      'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    let port = null
    for (let attempt = 0; attempt < 200 && !port; attempt += 1) {
      try {
        const raw = await fs.readFile(path.join(this.profileDir, 'DevToolsActivePort'), 'utf8')
        port = Number(raw.split('\n')[0]) || null
      } catch { /* 启动中 */ }
      if (!port) await wait(100)
    }
    if (!port) throw new Error(`${this.name} 浏览器 CDP 端口未就绪`)
    this.port = port
    this.version = await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(8000) })).json()
    this.browserWs = new WebSocket(this.version.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      this.browserWs.addEventListener('open', resolve, { once: true })
      this.browserWs.addEventListener('error', () => reject(new Error('浏览器级 CDP 连接失败')), { once: true })
    })
    this.browserWs.addEventListener('message', (event) => {
      let data
      try { data = JSON.parse(event.data) } catch { return }
      const call = this.pending.get(data.id)
      if (!call) return
      clearTimeout(call.timer)
      this.pending.delete(data.id)
      if (data.error) call.reject(new Error(`浏览器级 CDP ${call.method} 失败`))
      else call.resolve(data.result)
    })
  }

  bcdp(method, params = {}, timeout = 20000) {
    const id = ++this.serial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`浏览器级 CDP ${method} 超时`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer })
      this.browserWs.send(JSON.stringify({ id, method, params }))
    })
  }

  async newPage(label) {
    const targetId = (await this.bcdp('Target.createTarget', { url: 'about:blank', background: false })).targetId
    let target = null
    for (let attempt = 0; attempt < 150 && !target; attempt += 1) {
      const targets = await (await fetch(`http://127.0.0.1:${this.port}/json/list`, { signal: AbortSignal.timeout(8000) })).json()
      target = targets.find((item) => item.id === targetId && item.webSocketDebuggerUrl)
      if (!target) await wait(100)
    }
    if (!target) throw new Error(`${label} 标签页 CDP 未就绪`)
    const page = await Page.connect(label, target.webSocketDebuggerUrl)
    await page.enable()
    return page
  }

  async targetPage(targetId) {
    const targets = await (await fetch(`http://127.0.0.1:${this.port}/json/list`, { signal: AbortSignal.timeout(8000) })).json()
    return targets.find((item) => item.id === targetId) || null
  }

  async close() {
    try { if (this.browserWs?.readyState === WebSocket.OPEN) await this.bcdp('Browser.close', {}, 5000) } catch { /* 忽略 */ }
    try { this.browserWs?.close() } catch { /* 忽略 */ }
    try { this.process?.kill() } catch { /* 忽略 */ }
    await fs.rm(this.profileDir, { recursive: true, force: true }).catch(() => {})
  }
}

// ---------------------------------------------------------------------------
// 场景执行。
// ---------------------------------------------------------------------------
async function waitFeatured(page, timeout = 15000) {
  await page.until(`!!document.querySelector('.home-shop-grid .cake-merchant-card') && !document.querySelector('.home-featured .cake-loading-state')`, '真实店铺卡片', timeout)
}

async function waitHomeImages(page, timeout = 15000) {
  const expression = `Array.from(document.querySelectorAll('.home-hero img')).length > 0 && Array.from(document.querySelectorAll('.home-hero img')).every((image) => image.complete && image.naturalWidth > 0)`
  try {
    await page.until(expression, '真实蛋糕图片加载完成', timeout)
  } catch (error) {
    const state = await page.evaluate(`(() => ({
      count: document.querySelectorAll('.home-hero img').length,
      images: Array.from(document.querySelectorAll('.home-hero img')).map((image) => ({
        src: image.getAttribute('src'), complete: image.complete, naturalWidth: image.naturalWidth,
        currentSrc: image.currentSrc, loading: image.loading,
      })),
      heroVisible: Boolean(document.querySelector('.home-hero')),
      resources: performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/images/')).map((entry) => ({ name: entry.name, transferSize: entry.transferSize })),
    }))()`).catch(() => null)
    throw new Error(`${error.message}；图片状态=${JSON.stringify(state)}`)
  }
}

async function scenarioAnonymous(host, viewport, checks, screenshots) {
  const label = `anonymous-${viewport.name}`
  const page = await host.newPage(label)
  const result = { scenario: label, viewport: viewport.name, role: null, screenshots: [], consoleErrors: [], pageErrors: [] }
  try {
    await page.setViewport(viewport)
    await page.navigate(`${SITE_URL}/`)
    await waitFeatured(page)
    await waitHomeImages(page)
    const dom = await page.evaluate(collectDom)
    assertAnonymous(dom, checks, label)
    const viewportShot = await page.screenshot(`${viewport.name}-anonymous-viewport`)
    result.screenshots.push(viewportShot.file)
    screenshots.push(viewportShot.file)
    const fullShot = await page.screenshot(`${viewport.name}-anonymous-full`, { full: true })
    result.screenshots.push(fullShot.file)
    screenshots.push(fullShot.file)
    result.dom = summarize(dom)

    if (viewport.mobile) {
      const menuCheck = `document.querySelector('.home-menu-toggle')?.getBoundingClientRect().width > 0`
      const visible = await page.evaluate(menuCheck)
      checks.push({ check: `${label}.mobile-menu-toggle-visible`, ok: Boolean(visible), detail: String(visible) })
      if (visible) {
        await page.click('.home-menu-toggle')
        await page.until(`document.querySelector('#home-menu').classList.contains('is-open')`, '移动端菜单展开')
        const openShot = await page.screenshot(`${viewport.name}-anonymous-menu-open`)
        result.screenshots.push(openShot.file)
        screenshots.push(openShot.file)
        checks.push({ check: `${label}.mobile-menu-opens`, ok: true, detail: `aria-expanded=${await page.evaluate("document.querySelector('.home-menu-toggle').getAttribute('aria-expanded')")}` })
        await page.key('Escape')
        await page.until(`!document.querySelector('#home-menu').classList.contains('is-open')`, 'Escape 收起菜单')
        checks.push({ check: `${label}.mobile-menu-escape`, ok: true, detail: 'Escape 后收起' })
      }
    }

    // 权限异常提示经 ?notice= 在首页顶部以 role=alert 渲染。
    await page.navigate(`${SITE_URL}/?notice=admin-forbidden`)
    await page.until(`document.querySelector('[data-home-notice]')?.getAttribute('role') === 'alert'`, '权限异常提示')
    const noticeText = await page.evaluate("document.querySelector('[data-home-notice]').textContent.trim()")
    checks.push({ check: `${label}.notice-rendered`, ok: noticeText === '无权限访问平台管理，请使用管理员账号。', detail: noticeText })
    const noticeShot = await page.screenshot(`${viewport.name}-anonymous-notice`)
    result.screenshots.push(noticeShot.file)
    screenshots.push(noticeShot.file)

    result.apiRequests = page.requests
    result.consoleErrors = page.consoleErrors
    result.pageErrors = page.pageErrors
    result.consoleNoise = page.consoleNoise
    checks.push({ check: `${label}.no-console-errors`, ok: page.consoleErrors.length === 0, detail: JSON.stringify(page.consoleErrors) })
    checks.push({ check: `${label}.no-page-errors`, ok: page.pageErrors.length === 0, detail: JSON.stringify(page.pageErrors) })
    const merchantRequest = page.requests.find((request) => request.path === '/api/merchants' && request.method === 'GET')
    checks.push({ check: `${label}.real-merchants-api`, ok: Boolean(merchantRequest && [200, 304].includes(merchantRequest.status)), detail: JSON.stringify(merchantRequest || null) })
  } finally {
    await page.close()
  }
  return result
}

async function scenarioRole(host, viewport, role, checks, screenshots, problems) {
  const label = `${role.role.toLowerCase()}-${viewport.name}`
  const page = await host.newPage(label)
  const result = { scenario: label, viewport: viewport.name, role: role.role, screenshots: [], consoleErrors: [], pageErrors: [] }
  try {
    await page.setViewport(viewport)
    await page.navigate(`${SITE_URL}/login?redirect=/`)
    await page.until(`!!document.querySelector('#login-username') && !!document.querySelector('#login-password')`, '登录表单')
    await page.fill('#login-username', role.phone)
    await page.fill('#login-password', role.password)
    await page.click('.login-submit')
    await page.until(`location.pathname === '/'`, '登录后回到首页', 20000)
    await page.until(`!!document.querySelector('.home-user-copy small')`, '首页当前用户信息', 15000)
    await waitFeatured(page)
    await waitHomeImages(page)
    await wait(350)
    await page.until(`!document.querySelector('.el-message')`, '登录提示消失', 8000).catch(() => {})
    const dom = await page.evaluate(collectDom)
    assertRole(dom, role, checks, label)
    const viewportShot = await page.screenshot(`${role.role.toLowerCase()}-${viewport.name}-viewport`)
    result.screenshots.push(viewportShot.file)
    screenshots.push(viewportShot.file)
    const fullShot = await page.screenshot(`${role.role.toLowerCase()}-${viewport.name}-full`, { full: true })
    result.screenshots.push(fullShot.file)
    screenshots.push(fullShot.file)
    result.dom = summarize(dom)
    result.apiRequests = page.requests
    result.consoleErrors = page.consoleErrors
    result.pageErrors = page.pageErrors
    result.consoleNoise = page.consoleNoise
    checks.push({ check: `${label}.no-console-errors`, ok: page.consoleErrors.length === 0, detail: JSON.stringify(page.consoleErrors) })
    checks.push({ check: `${label}.no-page-errors`, ok: page.pageErrors.length === 0, detail: JSON.stringify(page.pageErrors) })
    const merchantRequest = page.requests.find((request) => request.path === '/api/merchants' && request.method === 'GET')
    checks.push({ check: `${label}.real-merchants-api`, ok: Boolean(merchantRequest && [200, 304].includes(merchantRequest.status)), detail: JSON.stringify(merchantRequest || null) })
  } catch (error) {
    problems.push(`${label}：${firstLine(error.message)}`)
  } finally {
    await page.close()
  }
  return result
}

// ---------------------------------------------------------------------------
// 主流程。
// ---------------------------------------------------------------------------
async function main() {
  const options = parseArgs(process.argv.slice(2))
  const startedAt = isoNow()
  const problems = []
  const checks = []
  const screenshots = []
  const scenarios = []
  let host
  let version = null
  let accounts = {}

  try {
    const preflightResult = await preflight(options)
    // 账号环境变量校验（先于启动浏览器，缺失只跳过对应场景，不伪造结果）。
    accounts = Object.fromEntries(ROLE_ACCOUNTS.map((role) => [role.role, accountOf(role.role)]))
    const customerReady = await ensureCustomer(accounts.CUSTOMER, problems)
    accounts.CUSTOMER.usable = customerReady
    for (const role of ['ADMIN', 'MERCHANT']) {
      accounts[role].usable = accounts[role].configured
      if (!accounts[role].configured) problems.push(`未提供 ${role} 账号环境变量，跳过该角色场景`)
    }

    if (options.dryRun) {
      await fs.writeFile(path.join(OUTPUT_DIR, 'home-checks.json'), JSON.stringify({
        status: 'DRY-RUN', startedAt, siteUrl: SITE_URL, backendUrl: BACKEND_URL,
        merchantRecords: preflightResult.merchantRecords, browsers: BROWSERS, viewports: VIEWPORTS,
        accountsConfigured: Object.fromEntries(Object.entries(accounts).map(([role, value]) => [role, value.configured])),
        problems,
      }, null, 2), 'utf8')
      console.log('dry-run 通过：服务可达、浏览器存在、账号配置状态已记录（未启动浏览器）')
      return 0
    }

    host = await BrowserHost.start(preflightResult.executable, options.browser)
    version = host.version?.Browser || 'unknown'
    console.log(`浏览器：${options.browser} ${version}`)

    for (const viewport of VIEWPORTS) {
      console.log(`\n[匿名] ${viewport.name}`)
      scenarios.push(await scenarioAnonymous(host, viewport, checks, screenshots))
    }

    for (const role of ROLE_ACCOUNTS) {
      const account = accounts[role.role]
      if (!account.usable) {
        checks.push({ check: `${role.role.toLowerCase()}-login`, ok: false, detail: '账号未配置或登录失败，场景跳过' })
        continue
      }
      console.log(`\n[${role.role}] 1366x768 登录态首页`)
      scenarios.push(await scenarioRole(host, VIEWPORTS[0], account, checks, screenshots, problems))
    }
  } catch (error) {
    problems.push(firstLine(error.message))
    console.error(`失败：${firstLine(error.message)}`)
  } finally {
    if (host) await host.close()
  }

  const failedChecks = checks.filter((item) => !item.ok)
  const status = problems.length === 0 && failedChecks.length === 0 && checks.length > 0 ? 'PASS' : 'FAIL'
  const evidence = {
    status,
    startedAt,
    finishedAt: isoNow(),
    siteUrl: SITE_URL,
    backendUrl: BACKEND_URL,
    browser: options.browser,
    browserVersion: version,
    viewports: VIEWPORTS.map((viewport) => `${viewport.width}x${viewport.height}`),
    scenarioRoles: ['anonymous', ...ROLE_ACCOUNTS.map((role) => role.role)],
    credentials: '通过环境变量注入；证据只记录手机号后四位，不记录密码或 JWT',
    accountPhoneSuffixes: Object.fromEntries(Object.entries(accounts).map(([role, value]) => [role, phoneSuffix(value.phone)])),
    screenshots,
    checks,
    failedChecks,
    problems,
    scenarios,
  }
  await fs.writeFile(path.join(OUTPUT_DIR, 'home-checks.json'), JSON.stringify(evidence, null, 2), 'utf8')
  console.log(`\n结果：${status}；检查 ${checks.length} 项，失败 ${failedChecks.length} 项，问题 ${problems.length} 条；截图 ${screenshots.length} 张`)
  if (failedChecks.length) console.log(`失败检查：\n${failedChecks.map((item) => `- ${item.check}: ${item.detail}`).join('\n')}`)
  if (problems.length) console.log(`问题：\n${problems.map((item) => `- ${item}`).join('\n')}`)
  return status === 'PASS' ? 0 : 1
}

main().then((code) => process.exit(code)).catch((error) => {
  console.error('未捕获异常：', error)
  process.exit(1)
})
