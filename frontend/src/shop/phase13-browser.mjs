#!/usr/bin/env node
/**
 * Phase 13 补充：真实浏览器双端联调（CDP）脚本。
 *
 * 目标：用真实 Chrome/Edge 无头浏览器驱动【真实 Vite 前端 + 真实 Spring Boot JAR（127.0.0.1:8080）
 * + 隔离 MySQL 命名管道实例】完成顾客端「我的订单」3 秒自动刷新与商家端 UI-05 3 秒自动刷新的
 * 双端联调验证。绝无 Mock API、内存 adapter 或假数据；所有订单数据都来自真实 HTTP 接口。
 *
 * 运行方式（工作目录 frontend）：
 *   node.exe src/shop/phase13-browser.mjs
 *   node.exe src/shop/phase13-browser.mjs --browsers=chrome
 *   node.exe src/shop/phase13-browser.mjs --dry-run
 *   node.exe src/shop/phase13-browser.mjs --help
 *
 * 证据输出：<repo>/reports/phase13-evidence/browser/{chrome,edge}-checks.json 与截图。
 * 运行前置（由 Lead 提供，脚本不启动/停止这些服务）：
 *   1) Vite dev server http://127.0.0.1:5173（代理 /api → 127.0.0.1:8080）；
 *   2) 真实后端 JAR 127.0.0.1:8080 + 隔离 MySQL 命名管道实例；
 *   3) backend/target/phase13-evidence/fixture.json（运行期读取，密码只进内存，不写脚本/证据/日志）。
 *
 * 安全约束：密码、JWT 只保存在进程内存；证据 JSON 只写角色、手机号后四位、商家/商品/订单 ID；
 * 日志与证据不输出 Authorization、密码或请求体中的个人联系方式。
 */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPT_FILE = fileURLToPath(import.meta.url)
const SCRIPT_DIR = path.dirname(SCRIPT_FILE)
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..', '..')
const SITE_URL = process.env.PHASE13_SITE_URL || 'http://127.0.0.1:5173'
const BACKEND_URL = process.env.PHASE13_BACKEND_URL || 'http://127.0.0.1:8080'
const EVIDENCE_DIR = path.join(REPO_ROOT, 'reports', 'phase13-evidence', 'browser')
const FIXTURE_PATH = path.join(REPO_ROOT, 'backend', 'target', 'phase13-evidence', 'fixture.json')
const API_MODE = 'REAL HTTP backend + REAL MySQL isolated test DB; no mock adapter'
const VIEWPORT = { width: 1366, height: 768 }
const MOBILE_VIEWPORT = { width: 390, height: 844 }
const BROWSER_DEFINITIONS = [
  // Lead 约定：337 已被 HTTP 联调真实取消；Chrome 使用 expiredOrderIds[1]=338，Edge 使用 expiredOrderIds[2]=339。
  { name: 'chrome', label: 'Chrome', executable: 'C:/Program Files/Google/Chrome/Application/chrome.exe', expiredIndex: 1 },
  { name: 'edge', label: 'Edge', executable: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', expiredIndex: 2 },
]
const REQUIRED_SCENARIOS = [
  ['R1', '顾客真实 UI 登录→选店选品→结算下单→模拟支付→待接单'],
  ['R2', '商家真实 UI 登录→3 秒自动刷新发现待接单→接单确认'],
  ['R3', '顾客页无手动操作 ≤6 秒自动变待制作且恰好 1 条提醒'],
  ['R4', '商家 start/dispatch/complete 逐步履约，顾客自动更新，明细与时间线保持打开'],
  ['R5', '同一状态变化提醒去重（完成后 ≥5 秒仍 1 条）'],
  ['R6', '分页/状态筛选保留，自动刷新请求携带 status=3'],
  ['R7', '页面隐藏 DOM 模拟暂停轮询，恢复 visible ≤1.5 秒立即刷新'],
  ['R8', 'CDP 离线异常行内提示唯一，恢复 ≤6 秒消失且继续更新'],
  ['R9', '手动刷新按钮触发真实 GET /api/orders 并更新时间'],
  ['R10', '支付后 allowedActions 无支付/取消按钮且轮询不产生写请求'],
  ['R11', '真实后端 40908 超时支付，刷新后显示已取消且无支付按钮'],
  ['R12', 'customer2 访问 customer1 订单返回 40402 且页面不泄露他人订单'],
  ['R13', '退出登录后 4 秒无新的 /api/orders 请求'],
  ['R14', '证据边界、浏览器版本、390x844 响应式与无未捕获异常'],
]

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const isoNow = () => new Date().toISOString()
const firstLine = (value) => String(value ?? '').split(/\r?\n/)[0].slice(0, 400)
const sanitizeId = (value) => String(value ?? '').replace(/[^0-9]/g, '')
const phoneSuffix = (phone) => String(phone ?? '').slice(-4)

class FatalError extends Error {
  constructor(message) {
    super(message)
    this.name = 'FatalError'
  }
}

function printUsage() {
  console.log(`Phase 13 真实浏览器双端联调脚本（CDP，真实前端 + 真实后端 + 隔离 MySQL）

用法：
  node.exe src/shop/phase13-browser.mjs [--browsers=chrome,edge] [--dry-run] [--help]

参数：
  --browsers=chrome|edge       只运行指定浏览器（可逗号分隔）；默认依次运行 chrome、edge
  --dry-run                    只做静态自检（fixture 结构、浏览器可执行文件、场景清单），不启动浏览器
  --help                       显示本帮助

运行前置（脚本不自行启动/停止，需 Lead 保障就绪）：
  - Vite dev server：${SITE_URL}（代理 /api → ${BACKEND_URL}）
  - 真实后端 JAR + 隔离 MySQL：${BACKEND_URL}
  - 测试夹具：${FIXTURE_PATH}
证据输出：${EVIDENCE_DIR}
  - chrome-checks.json / edge-checks.json / 各场景截图 / failure-*.png
退出码：所有浏览器均 PASS 且无 uncaught JS 异常/console error 时为 0，否则 1；前置不可达时立即非 0 退出。`)
}

function parseArgs(argv) {
  const options = { help: false, dryRun: false, browsers: BROWSER_DEFINITIONS.map((browser) => browser.name) }
  for (const argument of argv) {
    if (argument === '--help' || argument === '-h') options.help = true
    else if (argument === '--dry-run') options.dryRun = true
    else if (argument.startsWith('--browsers=')) {
      const requested = argument.slice('--browsers='.length).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
      const unknown = requested.filter((name) => !BROWSER_DEFINITIONS.some((browser) => browser.name === name))
      if (unknown.length) throw new FatalError(`未知浏览器：${unknown.join(', ')}；可选 chrome、edge`)
      if (!requested.length) throw new FatalError('--browsers= 不能为空')
      options.browsers = requested
    } else if (argument === '--') continue
    else throw new FatalError(`未知参数：${argument}（使用 --help 查看用法）`)
  }
  return options
}

// ---------------------------------------------------------------------------
// fixture：运行期读取；密码只进内存，绝不落盘/落日志/进证据。
// ---------------------------------------------------------------------------
function normalizeFixture(raw) {
  const fail = (message) => { throw new FatalError(`fixture.json 结构不符：${message}（文件：${FIXTURE_PATH}）`) }
  if (!raw || typeof raw !== 'object') fail('根节点必须是 JSON 对象')
  const readUser = (key) => {
    const value = raw[key]
    if (!value || typeof value !== 'object') fail(`缺少 ${key} 对象`)
    const phone = String(value.phone ?? value.username ?? '')
    const password = String(value.password ?? '')
    if (!/^1[3-9]\d{9}$/.test(phone)) fail(`${key}.phone 不是有效大陆手机号`)
    if (!password) fail(`${key}.password 缺失（密码只允许存在于 gitignore 的 fixture.json）`)
    return { phone, password }
  }
  const customer1 = readUser('customer1')
  const customer2 = readUser('customer2')
  const merchantUser = readUser('merchant')
  const merchantRaw = raw.merchant && typeof raw.merchant === 'object' ? raw.merchant : {}
  const merchantId = sanitizeId(merchantRaw.merchantId ?? raw.merchantId)
  const merchantName = String(merchantRaw.merchantName ?? raw.merchantName ?? '').trim()
  const productId = sanitizeId(raw.productId)
  const categoryId = sanitizeId(raw.categoryId ?? raw.productCategoryId)
  let expiredOrderIds = raw.expiredOrderIds ?? raw.expiredOrderId ?? []
  if (!Array.isArray(expiredOrderIds)) expiredOrderIds = [expiredOrderIds]
  expiredOrderIds = expiredOrderIds.map(sanitizeId).filter(Boolean)
  if (!merchantId) fail('merchant.merchantId 缺失或不是十进制 ID')
  if (!merchantName) fail('merchant.merchantName 缺失')
  if (!productId) fail('productId 缺失或不是十进制 ID')
  if (expiredOrderIds.length < 2) fail(`expiredOrderIds 至少需要 2 个（Chrome 用第 1 个、Edge 用第 2 个），实际 ${expiredOrderIds.length} 个`)
  return {
    customer1,
    customer2,
    merchant: { phone: merchantUser.phone, password: merchantUser.password, merchantId, merchantName },
    categoryId,
    productId,
    expiredOrderIds,
    transport: String(raw.transport ?? ''),
    database: String(raw.database ?? ''),
  }
}

async function loadFixture({ required }) {
  let text
  try {
    text = await fs.readFile(FIXTURE_PATH, 'utf8')
  } catch (error) {
    if (!required) return null
    throw new FatalError(`读取测试夹具失败：${FIXTURE_PATH}（${firstLine(error.message)}）。`
      + ' 请确认 Lead 已生成 phase13-evidence/fixture.json。')
  }
  // PowerShell WriteAllText/Set-Content 可能带 UTF-8 BOM，JSON.parse 不接受。
  text = text.replace(/^\uFEFF/, '')
  let raw
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new FatalError(`fixture.json 不是合法 JSON：${firstLine(error.message)}`)
  }
  return normalizeFixture(raw)
}

function fixtureEvidence(fixture, state) {
  return {
    merchantId: fixture.merchant.merchantId,
    productId: fixture.productId,
    orderId: state.orderId ?? null,
    expiredOrderId: state.expiredOrderId ?? null,
    phoneSuffixes: {
      customer1: phoneSuffix(fixture.customer1.phone),
      customer2: phoneSuffix(fixture.customer2.phone),
      merchant: phoneSuffix(fixture.merchant.phone),
    },
  }
}

// ---------------------------------------------------------------------------
// 前置检查：站点/后端必须由 Lead 启动；不可达时输出明确错误并非 0 退出。
// ---------------------------------------------------------------------------
async function preflight(fixture, browserDefinitions) {
  const problems = []
  for (const browser of browserDefinitions) {
    try {
      await fs.access(browser.executable)
    } catch {
      problems.push(`${browser.label} 可执行文件不存在：${browser.executable}`)
    }
  }
  if (problems.length) throw new FatalError(`浏览器不可用：\n  - ${problems.join('\n  - ')}`)
  if (!fixture) throw new FatalError(`缺少测试夹具：${FIXTURE_PATH}`)

  let siteResponse
  try {
    siteResponse = await fetch(`${SITE_URL}/`, { signal: AbortSignal.timeout(5000) })
  } catch (error) {
    throw new FatalError(`Vite 前端 ${SITE_URL} 不可达（${firstLine(error.message)}）。`
      + ' 本脚本不自行启动服务，请 Lead 先启动 Vite dev server 并确认 5173 端口。')
  }
  if (!siteResponse.ok) throw new FatalError(`Vite 前端 ${SITE_URL} 返回 HTTP ${siteResponse.status}，无法开展真实联调。`)
  const html = await siteResponse.text()
  if (!html.includes('id="app"')) {
    throw new FatalError(`Vite 前端 ${SITE_URL} 响应不是预期应用页面（缺少 #app 挂载点），请确认 5173 是真实 Vite dev server。`)
  }

  let backendResponse
  try {
    backendResponse = await fetch(`${BACKEND_URL}/api/orders`, { signal: AbortSignal.timeout(5000) })
  } catch (error) {
    throw new FatalError(`真实后端 ${BACKEND_URL} 不可达（${firstLine(error.message)}）。`
      + ' 请 Lead 先启动真实 Spring Boot JAR + 隔离 MySQL 命名管道实例。')
  }
  let backendBody = null
  try { backendBody = await backendResponse.json() } catch { /* 下面统一判定 */ }
  if (!backendBody || !Number.isInteger(backendBody.code)) {
    throw new FatalError(`真实后端 ${BACKEND_URL}/api/orders 响应不是统一信封 JSON（HTTP ${backendResponse.status}），请确认 8080 为真实后端 JAR。`)
  }
  if (backendResponse.status === 200 && backendBody.code === 200) {
    // 匿名读取成功说明鉴权可能未生效；仍继续，但记入警告由运行期证据体现。
    return [{ label: 'preflight', detail: '匿名 GET /api/orders 返回 200，后端鉴权可能未按预期生效' }]
  }
  return []
}

// ---------------------------------------------------------------------------
// 页面注入钩子：
//  1) 无头多标签环境下 Chrome 把后台标签标记为 hidden。真实业务实现依据 document.visibilityState
//     暂停轮询；本脚本用 DOM 覆盖保证两个联调标签默认均为 visible（R7 再显式模拟 hidden，
//     证据中明确标注为 DOM 模拟，不是操作系统切窗）。
//  2) 监听 Element Plus 全局消息与 unhandled rejection，用于 R8/R14 统计。
//  3) Vite HMR 断线恢复时会 location.reload()，会清空仅存于内存的登录令牌；拦截 vite-ping
//     子协议的 WebSocket，防止 dev server 自动刷新破坏联调状态（仅影响开发服务器重连，不影响业务请求）。
// ---------------------------------------------------------------------------
const PAGE_HOOKS = `(() => {
  if (window.__phase13Installed) return;
  window.__phase13Installed = true;
  let visibilityOverride = 'visible';
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilityOverride });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => visibilityOverride === 'hidden' });
  } catch (error) { window.__phase13VisibilityError = String(error); }
  window.__cakeSetVisibility = (state) => {
    visibilityOverride = state;
    document.dispatchEvent(new Event('visibilitychange'));
    return document.visibilityState;
  };
  const NativeWebSocket = window.WebSocket;
  class InertWebSocket {
    constructor(url, protocols) {
      this.url = String(url); this.protocols = protocols; this.readyState = 0;
      window.__phase13PingGuard = (window.__phase13PingGuard || 0) + 1;
    }
    addEventListener() {} removeEventListener() {} send() {} close() {}
  }
  window.WebSocket = new Proxy(NativeWebSocket, {
    construct(target, args) {
      const protocols = args[1];
      if (protocols === 'vite-ping' || (Array.isArray(protocols) && protocols.includes('vite-ping'))) {
        return new InertWebSocket(args[0], protocols);
      }
      return new target(...args);
    },
  });
  // Vite 7 在浏览器支持 SharedWorker 时用 SharedWorker 执行断线重连探测；该探测成功后会
  // location.reload()，会清空仅存内存的登录态。用惰性 SharedWorker 屏蔽该探测（不影响业务代码）。
  if (window.SharedWorker) {
    const NativeSharedWorker = window.SharedWorker;
    window.SharedWorker = new Proxy(NativeSharedWorker, {
      construct() {
        window.__phase13PingGuard = (window.__phase13PingGuard || 0) + 1;
        return {
          port: { postMessage() {}, addEventListener() {}, removeEventListener() {}, start() {}, close() {}, onmessage: null },
        };
      },
    });
  }
  window.__phase13GlobalMessages = [];
  const recordMessage = (node) => {
    if (!node || node.nodeType !== 1) return;
    const candidates = [];
    if (node.matches && node.matches('.el-message')) candidates.push(node);
    if (node.querySelectorAll) candidates.push(...node.querySelectorAll('.el-message'));
    for (const element of candidates) {
      window.__phase13GlobalMessages.push({
        type: String(element.className || ''),
        text: (element.textContent || '').trim().slice(0, 160),
        at: Date.now(),
      });
    }
  };
  const startObserver = () => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) for (const node of mutation.addedNodes) recordMessage(node);
    });
    observer.observe(document.documentElement || document, { subtree: true, childList: true });
    window.__phase13Observer = observer;
  };
  if (document.documentElement) startObserver();
  else document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  window.__phase13Rejections = [];
  window.addEventListener('unhandledrejection', (event) => {
    window.__phase13Rejections.push(String(event.reason && (event.reason.stack || event.reason.message || event.reason)));
  });
})();`

const CONSOLE_NOISE_PATTERNS = [
  /\[vite\]/i,
  /net::ERR_/i,
  /ERR_INTERNET_DISCONNECTED/i,
  /Failed to load resource/i,
  /WebSocket connection to/i,
  /Download the Vue Devtools/i,
  /DevTools failed to load source map/i,
]

function isEnvironmentNoise(text) {
  return CONSOLE_NOISE_PATTERNS.some((pattern) => pattern.test(String(text ?? '')))
}

// ---------------------------------------------------------------------------
// 单页面 CDP 客户端：导航、点击、输入、截图、Network 记录、DOM 断言辅助。
// ---------------------------------------------------------------------------
class Page {
  constructor(ctx, label, targetId, ws) {
    this.ctx = ctx
    this.label = label
    this.targetId = targetId
    this.ws = ws
    this.serial = 0
    this.pending = new Map()
    this.requests = []
    this.byRequestId = new Map()
    this.secretToken = null
    this.ws.addEventListener('message', (event) => this.handleMessage(event))
  }

  static async connect(ctx, label, targetId, wsUrl) {
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    return new Page(ctx, label, targetId, ws)
  }

  handleMessage(event) {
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
    switch (data.method) {
      case 'Network.requestWillBeSent': {
        const request = params.request || {}
        const entry = {
          requestId: params.requestId,
          method: String(request.method || 'GET'),
          url: String(request.url || ''),
          ts: Date.now(),
          status: null,
          failed: false,
          errorText: '',
          postData: typeof request.postData === 'string' ? request.postData.slice(0, 4000) : null,
        }
        this.requests.push(entry)
        this.byRequestId.set(params.requestId, entry)
        this.captureAuthorization(params.requestId, request.headers)
        break
      }
      case 'Network.requestWillBeSentExtraInfo': {
        this.captureAuthorization(params.requestId, params.headers)
        break
      }
      case 'Network.responseReceived': {
        const entry = this.byRequestId.get(params.requestId)
        if (entry) {
          entry.status = params.response?.status ?? null
          entry.mimeType = params.response?.mimeType ?? ''
        }
        break
      }
      case 'Network.loadingFailed': {
        const entry = this.byRequestId.get(params.requestId)
        if (entry) {
          entry.failed = true
          entry.errorText = String(params.errorText || '')
        }
        break
      }
      case 'Runtime.exceptionThrown': {
        const details = params.exceptionDetails || {}
        const description = String(details.exception?.description || details.text || '未知异常')
        if (isEnvironmentNoise(description)) {
          this.ctx.logs.push({ page: this.label, source: 'exception-noise', text: firstLine(description) })
        } else {
          this.ctx.errors.push({ page: this.label, kind: 'uncaught-exception', text: firstLine(description), url: details.url || '', stack: (details.stackTrace?.callFrames || []).slice(0, 12) })
        }
        break
      }
      case 'Runtime.consoleAPICalled': {
        const type = String(params.type || '')
        if (type !== 'error' && type !== 'warning') break
        const text = (params.args || []).map((argument) => argument.value ?? argument.description ?? '').join(' ')
        const record = { page: this.label, kind: `console.${type}`, text: firstLine(text) }
        if (isEnvironmentNoise(text)) this.ctx.logs.push({ ...record, source: 'console-noise' })
        else if (type === 'error') this.ctx.errors.push(record)
        else this.ctx.warnings.push(record)
        break
      }
      case 'Log.entryAdded': {
        const entry = params.entry || {}
        if (entry.level === 'error') this.ctx.logs.push({ page: this.label, source: `log-${entry.source || 'unknown'}`, text: firstLine(entry.text || '') })
        break
      }
      default:
        break
    }
  }

  captureAuthorization(requestId, headers) {
    if (!headers) return
    for (const [name, value] of Object.entries(headers)) {
      if (String(name).toLowerCase() !== 'authorization') continue
      const match = /^Bearer\s+(.+)$/i.exec(String(value))
      if (!match) continue
      const entry = this.byRequestId.get(requestId)
      if (entry) entry.authorized = true
      if (!this.secretToken) this.secretToken = match[1]
    }
  }

  send(method, params = {}, timeout = 25000) {
    const id = ++this.serial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`${this.label} CDP ${method} 超时（${timeout}ms）`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async enableDomains() {
    await this.send('Page.enable')
    await this.send('Runtime.enable')
    await this.send('Network.enable', { maxTotalBufferSize: 64 * 1024 * 1024, maxResourceBufferSize: 8 * 1024 * 1024 })
    try { await this.send('Log.enable') } catch { /* Log 域可选 */ }
    try { await this.send('Network.setCacheDisabled', { cacheDisabled: true }) } catch { /* 非关键 */ }
  }

  async installHooks() {
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_HOOKS })
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) {
      const description = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '页面执行异常'
      throw new Error(`[${this.label}] evaluate 异常：${firstLine(description)}`)
    }
    return result.result?.value
  }

  async until(expression, label, timeout = 10000) {
    const deadline = Date.now() + timeout
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return Date.now()
      } catch (error) {
        lastError = error
      }
      await wait(60)
    }
    throw new Error(`等待超时：${label}${lastError ? `（最近错误：${firstLine(lastError.message)}）` : ''}`)
  }

  async waitPath(expectedPath, timeout = 20000) {
    return this.until(`location.pathname === ${JSON.stringify(expectedPath)}`, `路由 ${expectedPath}`, timeout)
  }

  async currentPath() {
    return this.evaluate('location.pathname')
  }

  async currentUrl() {
    return this.evaluate('location.pathname + location.search')
  }

  async bodyText() {
    return this.evaluate('document.body.textContent || ""')
  }

  async navigate(url) {
    await this.send('Page.navigate', { url })
    await this.until('document.readyState === "complete" || document.readyState === "interactive"', `页面加载 ${url}`, 25000)
    await this.until('!!document.querySelector("#app > *")', `应用挂载 ${url}`, 25000)
    await wait(200)
  }

  async setViewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
    await wait(120)
  }

  async setVisibility(state) {
    const value = await this.evaluate(`window.__cakeSetVisibility(${JSON.stringify(state)})`)
    await wait(80)
    return value
  }

  async setOffline(offline) {
    await this.send('Network.emulateNetworkConditions', {
      offline: Boolean(offline),
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
      connectionType: offline ? 'none' : 'wifi',
    })
  }

  async click(selector) {
    await this.until(`!!document.querySelector(${JSON.stringify(selector)})`, `元素 ${selector}`, 10000)
    const point = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    })()`)
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x: point.x, y: point.y })
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: point.x, y: point.y })
    this.ctx.interactions.push({ page: this.label, selector, at: Date.now() })
    await wait(90)
  }

  async clickText(label, scope = 'button') {
    const marker = 'data-e2e-text-target'
    const found = await this.evaluate(`(() => {
      const elements = Array.from(document.querySelectorAll(${JSON.stringify(scope)}));
      const element = elements.find((node) => node.textContent.trim() === ${JSON.stringify(label)} && !node.disabled);
      if (!element) return false;
      element.setAttribute(${JSON.stringify(marker)}, '1');
      return true;
    })()`)
    if (!found) throw new Error(`未找到可点击元素「${label}」（范围：${scope}）`)
    await this.click(`[${marker}="1"]`)
    await this.evaluate(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
  }

  async markAndClick(findExpression, description) {
    const marker = 'data-e2e-mark-target'
    const found = await this.evaluate(`(() => {
      const element = (${findExpression});
      if (!element) return false;
      element.setAttribute(${JSON.stringify(marker)}, '1');
      return true;
    })()`)
    if (!found) throw new Error(`未找到可点击目标：${description}`)
    await this.click(`[${marker}="1"]`)
    await this.evaluate(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
  }

  async input(selector, value) {
    await this.click(selector)
    await this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (element.select) element.select(); return true })()`)
    try {
      await this.send('Input.insertText', { text: String(value) })
      await wait(80)
      const current = await this.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`)
      if (current === String(value)) return
      throw new Error(`输入值未生效（当前长度 ${String(current ?? '').length}）`)
    } catch (error) {
      await this.nativeValue(selector, value)
      this.ctx.notes.push(`${this.label}: 「${selector}」使用原生事件回退输入（${firstLine(error.message)}）`)
    }
  }

  async nativeValue(selector, value) {
    await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      element.value = ${JSON.stringify(String(value))};
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return element.value;
    })()`)
    await wait(80)
    const current = await this.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`)
    if (String(current) !== String(value)) throw new Error(`原生事件输入失败：${selector}`)
  }

  async setSelect(selector, value) {
    await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.value = ${JSON.stringify(String(value))};
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    await wait(120)
    return this.selectValue(selector)
  }

  async selectValue(selector) {
    return this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); return element ? element.value : null })()`)
  }

  async screenshot(label, { full = false } = {}) {
    const safeLabel = String(label).replace(/[^a-z0-9._-]+/gi, '-')
    const file = `${this.ctx.browserName}-${safeLabel}.png`
    const params = { format: 'png', fromSurface: true }
    if (full) {
      const metrics = await this.send('Page.getLayoutMetrics')
      const content = metrics.cssContentSize || metrics.contentSize || { width: VIEWPORT.width, height: VIEWPORT.height }
      params.captureBeyondViewport = true
      params.clip = {
        x: 0,
        y: 0,
        width: Math.max(1, Math.ceil(content.width)),
        height: Math.max(1, Math.ceil(content.height)),
        scale: 1,
      }
    }
    const screenshot = await this.send('Page.captureScreenshot', params)
    const buffer = Buffer.from(screenshot.data, 'base64')
    if (buffer.length < 3000) throw new Error(`截图内容过小，疑似空白：${file}（${buffer.length} bytes）`)
    await fs.writeFile(path.join(this.ctx.outputDir, file), buffer)
    this.ctx.screenshots.push(file)
    return file
  }

  // ---- Network 事件辅助 ----
  requestsSince(sinceTs, filter = null) {
    return this.requests.filter((entry) => entry.ts >= sinceTs && (!filter || filter(entry)))
  }

  async waitRequest(predicate, { since = 0, timeout = 6000, description = '网络请求' } = {}) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const hit = this.requests.find((entry) => entry.ts >= since && predicate(entry))
      if (hit) return hit
      await wait(40)
    }
    throw new Error(`${this.label}：等待 ${description} 超时（${timeout}ms）`)
  }

  async waitSettled(entry, timeout = 10000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if (entry.status !== null || entry.failed) return entry
      await wait(40)
    }
    throw new Error(`${this.label}：等待请求响应超时：${entry.method} ${entry.url}`)
  }

  async waitResponse(predicate, { since = 0, timeout = 8000, description = '响应' } = {}) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const hit = this.requests.find((entry) => entry.ts >= since && predicate(entry) && (entry.status !== null || entry.failed))
      if (hit) return hit
      await wait(40)
    }
    throw new Error(`${this.label}：等待 ${description} 超时（${timeout}ms）`)
  }

  async fetchJson(relativeUrl, { method = 'GET', body = null, token = null, timeout = 20000 } = {}) {
    const headers = {}
    if (body !== null) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`
    const expression = `(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ${Number(timeout)});
      try {
        const response = await fetch(${JSON.stringify(relativeUrl)}, {
          method: ${JSON.stringify(method)},
          headers: ${JSON.stringify(headers)},
          body: ${body === null ? 'null' : `JSON.stringify(${JSON.stringify(body)})`},
          signal: controller.signal,
        });
        let parsed = null; let text = '';
        try { text = await response.text(); parsed = text ? JSON.parse(text) : null } catch { parsed = null }
        return { httpStatus: response.status, body: parsed, textLength: text.length, text: text.slice(0, 1000) };
      } finally { clearTimeout(timer); }
    })()`
    return this.evaluate(expression)
  }

  async captureToken(timeout = 10000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      if (this.secretToken) return this.secretToken
      await wait(50)
    }
    throw new Error(`${this.label}：未能从 Network.requestWillBeSent 捕获 Authorization Bearer（请求计数 ${this.requests.length}）`)
  }

  async close() {
    this.closed = true
    try { this.ws.close() } catch { /* 忽略 */ }
  }
}

// ---------------------------------------------------------------------------
// Network 请求分类辅助。
// ---------------------------------------------------------------------------
function pathnameOf(entry) {
  try { return new URL(entry.url).pathname } catch { return '' }
}

function searchParamsOf(entry) {
  try { return new URL(entry.url).searchParams } catch { return new URLSearchParams() }
}

function isOrderListRequest(entry) {
  return entry.method === 'GET' && pathnameOf(entry) === '/api/orders'
}

function isOrderDetailRequest(entry) {
  return entry.method === 'GET' && /^\/api\/orders\/\d+$/.test(pathnameOf(entry))
}

function isOrderPaymentRequest(entry, orderId = null) {
  const expected = orderId ? `/api/orders/${sanitizeId(orderId)}/payment` : null
  const pathname = pathnameOf(entry)
  return entry.method === 'POST' && /^\/api\/orders\/\d+\/payment$/.test(pathname)
    && (!expected || pathname === expected)
}

function customerOrderWrites(page) {
  return page.requests.filter((entry) => entry.method !== 'GET' && pathnameOf(entry).startsWith('/api/orders'))
}

function merchantOrderWrites(page) {
  return page.requests.filter((entry) => entry.method !== 'GET' && pathnameOf(entry).startsWith('/api/merchant/orders'))
}

// ---------------------------------------------------------------------------
// 浏览器进程 + DevTools 连接管理。
// ---------------------------------------------------------------------------
class BrowserHost {
  constructor(profileDir, browserName) {
    this.profileDir = profileDir
    this.browserName = browserName
    this.process = null
    this.port = null
    this.version = null
    this.browserWs = null
    this.browserSerial = 0
    this.browserPending = new Map()
  }

  static async start(executable, browserName) {
    const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), `cake-phase13-${browserName}-`))
    const host = new BrowserHost(profileDir, browserName)
    try {
      await host.launch(executable)
      return host
    } catch (error) {
      await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  async launch(executable) {
    this.process = spawn(executable, [
      '--headless=new',
      '--disable-gpu',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-networking',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0',
      `--user-data-dir=${this.profileDir}`,
      'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })

    let port = null
    for (let attempt = 0; attempt < 200; attempt += 1) {
      try {
        const raw = await fs.readFile(path.join(this.profileDir, 'DevToolsActivePort'), 'utf8')
        port = Number(raw.split('\n')[0])
        if (port) break
      } catch { /* 浏览器启动中 */ }
      await wait(100)
    }
    if (!port) throw new Error(`${this.browserName} 浏览器 CDP 端口未就绪（DevToolsActivePort 未生成）`)
    this.port = port
    const versionResponse = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(8000) })
    this.version = await versionResponse.json()

    this.browserWs = new WebSocket(this.version.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      this.browserWs.addEventListener('open', resolve, { once: true })
      this.browserWs.addEventListener('error', reject, { once: true })
    })
    this.browserWs.addEventListener('message', (event) => {
      let data
      try { data = JSON.parse(event.data) } catch { return }
      const call = this.browserPending.get(data.id)
      if (!call) return
      clearTimeout(call.timer)
      this.browserPending.delete(data.id)
      if (data.error) call.reject(new Error(`${this.browserName} CDP ${call.method} 失败：${JSON.stringify(data.error)}`))
      else call.resolve(data.result)
    })
  }

  bcdp(method, params = {}, timeout = 20000) {
    const id = ++this.browserSerial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.browserPending.delete(id)
        reject(new Error(`${this.browserName} 浏览器级 CDP ${method} 超时`))
      }, timeout)
      this.browserPending.set(id, { resolve, reject, timer, method })
      this.browserWs.send(JSON.stringify({ id, method, params }))
    })
  }

  async listTargets() {
    const response = await fetch(`http://127.0.0.1:${this.port}/json/list`, { signal: AbortSignal.timeout(8000) })
    return response.json()
  }

  async firstPageTarget(timeout = 15000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      try {
        const targets = await this.listTargets()
        const pages = targets.filter((target) => target.type === 'page')
        const blank = pages.find((target) => target.url === 'about:blank')
        if (blank) return blank
        if (pages.length) return pages[0]
      } catch { /* 浏览器启动中 */ }
      await wait(120)
    }
    throw new Error(`${this.browserName} 未找到可用的页面标签页`)
  }

  async createTarget(url = 'about:blank') {
    const result = await this.bcdp('Target.createTarget', { url, background: true })
    return result.targetId
  }

  async waitTarget(targetId, timeout = 15000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      try {
        const targets = await this.listTargets()
        const target = targets.find((item) => item.id === targetId)
        if (target?.webSocketDebuggerUrl) return target
      } catch { /* 标签页创建中 */ }
      await wait(100)
    }
    throw new Error(`${this.browserName} 标签页 ${targetId} 的 CDP WebSocket 未就绪`)
  }

  async closeTarget(targetId) {
    try { await this.bcdp('Target.closeTarget', { targetId }) } catch { /* 已关闭 */ }
  }

  async close() {
    try {
      if (this.browserWs?.readyState === WebSocket.OPEN) await this.bcdp('Browser.close', {}, 5000)
    } catch { /* 忽略 */ }
    try { this.browserWs?.close() } catch { /* 忽略 */ }
    try { this.process?.kill() } catch { /* 忽略 */ }
    await fs.rm(this.profileDir, { recursive: true, force: true }).catch(() => {})
  }
}

async function openInitialPage(ctx, host, url) {
  const target = await host.firstPageTarget()
  const page = await Page.connect(ctx, 'customer', target.id, target.webSocketDebuggerUrl)
  ctx.pages.push(page)
  await page.enableDomains()
  await page.installHooks()
  await page.setViewport(VIEWPORT.width, VIEWPORT.height)
  if (url) await page.navigate(url)
  return page
}

async function openTab(ctx, host, label, url = null) {
  const targetId = await host.createTarget('about:blank')
  const target = await host.waitTarget(targetId)
  const page = await Page.connect(ctx, label, targetId, target.webSocketDebuggerUrl)
  ctx.pages.push(page)
  await page.enableDomains()
  await page.installHooks()
  await page.setViewport(VIEWPORT.width, VIEWPORT.height)
  if (url) await page.navigate(url)
  return page
}

// ---------------------------------------------------------------------------
// 顾客订单页 DOM 契约辅助（[data-refresh-status]/[data-last-updated]/[data-order-notice]/
// article.order-card[data-order-id]，状态块 [data-order-status] + [data-status-name]）。
// ---------------------------------------------------------------------------
const dom = {
  cardSelector(orderId) {
    return `.order-card[data-order-id="${sanitizeId(orderId)}"]`
  },

  async cards(page) {
    return page.evaluate(`Array.from(document.querySelectorAll('.order-card[data-order-id]')).map((card) => {
      const block = card.querySelector('[data-order-status]');
      const name = card.querySelector('[data-status-name]');
      return {
        id: card.getAttribute('data-order-id'),
        status: block?.getAttribute('data-order-status') ?? null,
        statusNameAttr: name?.getAttribute('data-status-name') ?? null,
        statusNameText: name?.textContent.trim() ?? null,
      };
    })`)
  },

  async waitCard(page, orderId, timeout = 10000) {
    await page.until(`!!document.querySelector(${JSON.stringify(dom.cardSelector(orderId))})`, `订单卡 ${orderId}`, timeout)
  },

  async waitStatus(page, orderId, status, statusName, timeout = 8000) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    const expression = `(() => {
      const cards = Array.from(document.querySelectorAll(${selector}));
      if (!cards.length) return false;
      return cards.every((card) => {
        const block = card.querySelector('[data-order-status]');
        const name = card.querySelector('[data-status-name]');
        if (!block || !name) return false;
        const matchesName = name.getAttribute('data-status-name') === ${JSON.stringify(statusName)}
          || name.textContent.trim().includes(${JSON.stringify(statusName)});
        return block.getAttribute('data-order-status') === ${JSON.stringify(String(status))} && matchesName;
      });
    })()`
    return page.until(expression, `订单 ${orderId} 状态 ${status}/${statusName}`, timeout)
  },

  async statusOf(page, orderId) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    return page.evaluate(`(() => {
      const card = document.querySelector(${selector});
      if (!card) return null;
      const block = card.querySelector('[data-order-status]');
      const name = card.querySelector('[data-status-name]');
      return {
        status: block?.getAttribute('data-order-status') ?? null,
        statusNameAttr: name?.getAttribute('data-status-name') ?? null,
        statusNameText: name?.textContent.trim() ?? null,
      };
    })()`)
  },

  async cardButtonTexts(page, orderId) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    const groups = await page.evaluate(`Array.from(document.querySelectorAll(${selector})).map((card) =>
      Array.from(card.querySelectorAll('button')).map((button) => button.textContent.trim()))`)
    return [...new Set(groups.flat())]
  },

  async cardHasText(page, orderId, text) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    return page.evaluate(`Array.from(document.querySelectorAll(${selector})).some((card) => card.textContent.includes(${JSON.stringify(text)}))`)
  },

  async noticeDetail(page, orderId) {
    const selector = `[data-order-notice="${sanitizeId(orderId)}"]`
    return page.evaluate(`(() => {
      const nodes = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      return {
        count: nodes.length,
        entries: nodes.map((node) => ({
          to: node.getAttribute('data-order-notice-status'),
          text: node.textContent.trim(),
        })),
      };
    })()`)
  },

  async waitNoticeCount(page, orderId, count, timeout = 8000) {
    const selector = `[data-order-notice="${sanitizeId(orderId)}"]`
    return page.until(`document.querySelectorAll(${JSON.stringify(selector)}).length === ${Number(count)}`, `订单 ${orderId} 提醒容器数量 ${count}`, timeout)
  },

  async refreshInfo(page) {
    return page.evaluate(`(() => {
      const status = document.querySelector('[data-refresh-status]');
      const last = document.querySelector('[data-last-updated]');
      const error = document.querySelector('[data-refresh-error]');
      return {
        statusText: status ? status.textContent.trim() : null,
        statusAttr: status ? status.getAttribute('data-refresh-status') : null,
        lastUpdated: last ? last.textContent.trim() : null,
        errorText: error ? error.textContent.trim() : null,
        hasRefreshButton: !!document.querySelector('[data-refresh-orders]'),
      };
    })()`)
  },

  async lastUpdated(page) {
    return page.evaluate(`document.querySelector('[data-last-updated]')?.textContent.trim() ?? null`)
  },

  async customRefreshButton(page) {
    return page.evaluate(`!!document.querySelector('[data-refresh-orders]')`)
  },

  async openDetail(page, orderId) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    const opened = await page.evaluate(`(() => {
      const cards = Array.from(document.querySelectorAll(${selector}));
      for (const card of cards) {
        if (card.querySelector('.order-detail')) return true;
        const button = Array.from(card.querySelectorAll('button')).find((node) => node.textContent.trim() === '查看明细');
        if (button) { button.setAttribute('data-e2e-detail-open', '1'); return true; }
      }
      return false;
    })()`)
    if (!opened) throw new Error(`订单 ${orderId} 卡内未找到「查看明细」按钮`)
    const marked = await page.evaluate(`!!document.querySelector('[data-e2e-detail-open="1"]')`)
    if (marked) {
      await page.click('[data-e2e-detail-open="1"]')
      await page.evaluate(`document.querySelector('[data-e2e-detail-open="1"]')?.removeAttribute('data-e2e-detail-open')`)
    }
    await page.until(`(() => {
      const cards = Array.from(document.querySelectorAll(${selector}));
      return cards.some((card) => !!card.querySelector('.order-detail'));
    })()`, `订单 ${orderId} 明细打开`, 8000)
  },

  async waitTimelineText(page, orderId, text, timeout = 8000) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    return page.until(`(() => {
      const cards = Array.from(document.querySelectorAll(${selector}));
      return cards.some((card) => {
        const detail = card.querySelector('.order-detail');
        return !!detail && !!detail.querySelector('.cake-timeline') && detail.textContent.includes(${JSON.stringify(text)});
      });
    })()`, `订单 ${orderId} 明细时间线包含「${text}」`, timeout)
  },

  async detailInfo(page, orderId) {
    const selector = JSON.stringify(dom.cardSelector(orderId))
    return page.evaluate(`(() => {
      const cards = Array.from(document.querySelectorAll(${selector}));
      const card = cards.find((node) => !!node.querySelector('.order-detail')) || null;
      if (!card) return { open: false, labels: [], times: [], timelineCount: 0 };
      const items = Array.from(card.querySelectorAll('.order-detail .cake-timeline li'));
      return {
        open: true,
        labels: items.map((item) => item.textContent.trim()),
        times: Array.from(card.querySelectorAll('.order-detail .cake-timeline time')).map((node) => node.textContent.trim()),
        timelineCount: card.querySelectorAll('.order-detail .cake-timeline').length,
      };
    })()`)
  },

  async globalMessages(page) {
    return page.evaluate('Array.isArray(window.__phase13GlobalMessages) ? window.__phase13GlobalMessages.slice() : []')
  },

  async globalErrorMessages(page) {
    const messages = await dom.globalMessages(page)
    return messages.filter((message) => /error/i.test(String(message.type || ''))
      || /异常|失败|错误/.test(String(message.text || '')))
  },

  async unhandledRejections(page) {
    return page.evaluate('Array.isArray(window.__phase13Rejections) ? window.__phase13Rejections.slice() : []')
  },

  async contractReport(page) {
    return page.evaluate(`({
      refreshStatus: !!document.querySelector('[data-refresh-status]'),
      lastUpdated: !!document.querySelector('[data-last-updated]'),
      refreshButton: !!document.querySelector('[data-refresh-orders]'),
      refreshError: !!document.querySelector('[data-refresh-error]'),
      noticeContainer: !!document.querySelector('[data-order-notice]'),
      orderCard: !!document.querySelector('article.order-card[data-order-id]'),
      statusBlock: !!document.querySelector('.order-card [data-order-status]'),
      statusName: !!document.querySelector('.order-card [data-status-name]'),
      statusFilter: !!document.querySelector('#orders-status'),
      orderDetail: !!document.querySelector('.order-detail'),
      timeline: !!document.querySelector('.cake-timeline'),
    })`)
  },
}

// ---------------------------------------------------------------------------
// 商家订单页 DOM 契约辅助（Phase 11 已交付的 [data-toggle-refresh] 等）。
// ---------------------------------------------------------------------------
const merchantDom = {
  rowSelector(orderId) {
    return `tr[data-order-id="${sanitizeId(orderId)}"]`
  },

  async rowInfo(page, orderId) {
    const selector = JSON.stringify(merchantDom.rowSelector(orderId))
    return page.evaluate(`(() => {
      const row = document.querySelector(${selector});
      if (!row) return { exists: false, text: '', actions: [], disabledActions: [] };
      const buttons = Array.from(row.querySelectorAll('[data-action]'));
      return {
        exists: true,
        text: row.textContent.trim(),
        actions: buttons.map((button) => button.getAttribute('data-action')),
        disabledActions: buttons.filter((button) => button.disabled).map((button) => button.getAttribute('data-action')),
      };
    })()`)
  },

  async waiting(page) {
    return page.evaluate(`(() => {
      const node = document.querySelector('[data-waiting-count]');
      if (!node) return { text: null, count: null };
      const text = node.textContent.trim();
      const match = text.match(/(\\d+)/);
      return { text, count: match ? Number(match[1]) : null };
    })()`)
  },

  async lastUpdated(page) {
    return page.evaluate(`document.querySelector('[data-last-updated]')?.textContent.trim() ?? null`)
  },

  async notices(page, orderId) {
    const selector = `[data-order-notice="${sanitizeId(orderId)}"]`
    return page.evaluate(`(() => {
      const nodes = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      return { count: nodes.length, texts: nodes.map((node) => node.textContent.trim()) };
    })()`)
  },

  async clickAction(page, orderId, action) {
    const selector = JSON.stringify(merchantDom.rowSelector(orderId))
    await page.markAndClick(`(() => {
      const row = document.querySelector(${selector});
      if (!row) return null;
      return Array.from(row.querySelectorAll('[data-action]')).find((button) =>
        button.getAttribute('data-action') === ${JSON.stringify(action)} && !button.disabled) || null;
    })()`, `商家订单 ${orderId} 操作 ${action}`)
    await page.until(`!!document.querySelector('[data-confirm-action]')`, `商家操作确认弹窗（${action}）`, 8000)
  },

  async clickConfirm(page) {
    await page.click('[data-confirm-action]')
  },

  async contractReport(page) {
    return page.evaluate(`({
      toggle: !!document.querySelector('[data-toggle-refresh]'),
      lastUpdated: !!document.querySelector('[data-last-updated]'),
      waitingCount: !!document.querySelector('[data-waiting-count]'),
      refreshError: !!document.querySelector('[data-refresh-error]'),
      orderRow: !!document.querySelector('tr[data-order-id]'),
      action: !!document.querySelector('[data-action]'),
      confirmAction: !!document.querySelector('[data-confirm-action]'),
    })`)
  },
}

// ---------------------------------------------------------------------------
// 通用断言 / 场景包装 / 耗时测量。
// ---------------------------------------------------------------------------
function ok(ctx, label, condition, detail = '') {
  if (!condition) throw new Error(`${label}${detail ? ` :: ${detail}` : ''}`)
  ctx.checks.push(label)
}

function note(ctx, text) {
  ctx.notes.push(text)
}

async function scenario(ctx, key, page, run) {
  const startedAt = Date.now()
  try {
    await run()
    ctx.timings[`scenario_${key}_ms`] = Date.now() - startedAt
    console.log(`[phase13][${ctx.browserName}] PASS ${key}`)
  } catch (error) {
    ctx.failures.push({ label: key, reason: String(error?.stack || error) })
    console.error(`[phase13][${ctx.browserName}] FAIL ${key}: ${firstLine(error?.message || error)}`)
    try {
      if (page) await page.screenshot(`failure-${key}`)
    } catch { /* 失败截图不是关键 */ }
  }
}

function interactionsSince(ctx, pageLabel, since) {
  return ctx.interactions.filter((item) => item.page === pageLabel && item.at >= since)
}

async function loginThroughUi(page, phone, password, expectedPath, timeout = 25000) {
  await page.navigate(`${SITE_URL}/login`)
  await page.until('!!document.querySelector("#login-username") && !!document.querySelector("#login-password") && !!document.querySelector(".login-submit")', '登录表单')
  await page.input('#login-username', phone)
  await page.input('#login-password', password)
  await page.click('.login-submit')
  await page.waitPath(expectedPath, timeout)
  await wait(250)
}

/**
 * 商家操作完成 → 顾客页 DOM 更新耗时测量：
 *  - 点击确认按钮后并行等待商家行完成下一状态与顾客订单卡状态；
 *  - latencyMs = 顾客检测时间 - 点击确认时间；merchantToCustomerMs = 顾客检测 - 商家完成检测。
 */
async function measureCustomerUpdate({ merchantPage, customerPage, orderId, merchantExpression, clientStatus, clientStatusName, merchantTimeout = 15000, customerTimeout = 8000, label = '状态更新' }) {
  const clickedAt = Date.now()
  await merchantDom.clickConfirm(merchantPage)
  const startedAt = Date.now()
  let merchantAt = null
  let customerAt = null
  const merchantPromise = merchantPage.until(merchantExpression, `${label} 商家端完成`, merchantTimeout).then((value) => { merchantAt = value; return value })
  const customerPromise = dom.waitStatus(customerPage, orderId, clientStatus, clientStatusName, customerTimeout).then((value) => { customerAt = value; return value })
  await Promise.all([merchantPromise, customerPromise])
  return {
    clickedAt,
    startedAt,
    merchantAt,
    customerAt,
    latencyMs: customerAt - startedAt,
    merchantToCustomerMs: customerAt - merchantAt,
  }
}

function httpSummary(result) {
  return `HTTP ${result.httpStatus} / code ${result.body?.code ?? 'n/a'} / msg ${firstLine(result.body?.msg ?? '')}`
}

// ---------------------------------------------------------------------------
// 单个浏览器全流程。
// ---------------------------------------------------------------------------
async function chooseExpiredOrder(page, token, fixture, definition, usedIds) {
  const designated = fixture.expiredOrderIds[definition.expiredIndex]
  const candidates = [designated, ...fixture.expiredOrderIds.filter((id) => id !== designated)]
  for (const id of candidates) {
    if (!id || usedIds.has(id)) continue
    const detail = await page.fetchJson(`/api/orders/${id}`, { token })
    if (detail.httpStatus !== 200 || detail.body?.code !== 200) continue
    if (detail.body?.data?.status !== 0) continue
    return { id, designated: id === designated }
  }
  throw new Error('fixture 中没有仍处于待付款状态（status=0）的超时未付订单，无法验证 40908')
}

async function runBrowserScenarios(ctx, host, definition, fixture) {
  const state = ctx.state
  let merchant = null
  let customer2 = null
  const customer = await openInitialPage(ctx, host, `${SITE_URL}/login`)
  state.customer = customer

  // ============ R1a：顾客真实 UI 登录 → 选店 → 选品 → 结算页 ============
  await scenario(ctx, 'R1a-customer-login-select-checkout', customer, async () => {
    await customer.until('!!document.querySelector("#login-username")', '顾客登录表单', 20000)
    await customer.screenshot('R1a-login-form')
    await customer.input('#login-username', fixture.customer1.phone)
    await customer.input('#login-password', fixture.customer1.password)
    ok(ctx, 'R1: 顾客1 通过真实登录表单输入手机号与密码', true)
    await customer.screenshot('R1a-login-filled')
    await customer.click('.login-submit')
    await customer.waitPath('/merchants', 25000)
    await customer.until(`document.body.textContent.includes(${JSON.stringify(fixture.merchant.merchantName)})`, '商家列表展示联调商家', 20000)
    ok(ctx, 'R1: 顾客1 真实 UI 登录成功并进入 /merchants', true)
    ok(ctx, 'R1: 商家列表展示联调商家', await customer.evaluate(`document.body.textContent.includes(${JSON.stringify(fixture.merchant.merchantName)})`))
    ok(ctx, 'R1: 顾客公共会话栏存在退出登录入口', await customer.evaluate(`Array.from(document.querySelectorAll('button')).some((button) => button.textContent.trim() === '退出登录')`))
    await customer.screenshot('R1a-merchants-list', { full: true })

    const merchantId = fixture.merchant.merchantId
    await customer.markAndClick(`(() => {
      const link = Array.from(document.querySelectorAll('a[href]')).find((node) => {
        const href = node.getAttribute('href') || '';
        return href.includes('/merchants/${merchantId}') && !href.endsWith('/merchants');
      });
      return link || null;
    })()`, '商家列表中的「查看店铺」链接')
    await customer.waitPath(`/merchants/${merchantId}`, 15000)
    await customer.until(`document.body.textContent.includes('进入本店商品')`, '店铺详情页', 20000)
    ok(ctx, 'R1: 从商家列表进入联调店铺详情页', true)
    await customer.screenshot('R1a-merchant-detail', { full: true })

    await customer.clickText('进入本店商品', 'a')
    await customer.waitPath(`/shop/${merchantId}`, 15000)
    await customer.until(`!!document.querySelector('a[href*="/shop/products/${fixture.productId}"]')`, 'fixture 商品卡片', 20000)
    ok(ctx, 'R1: 进入本店商品列表并找到 fixture 商品', true)
    await customer.screenshot('R1a-shop-products', { full: true })

    await customer.markAndClick(`document.querySelector('a[href*="/shop/products/${fixture.productId}"]')`, 'fixture 商品卡片链接')
    await customer.waitPath(`/shop/products/${fixture.productId}`, 15000)
    await customer.until('!!document.querySelector(".product-detail-actions button")', '商品详情页', 20000)
    ok(ctx, 'R1: 打开 fixture 商品详情页', true)
    await customer.screenshot('R1a-product-detail', { full: true })

    await customer.clickText('去确认订单', '.product-detail-actions button')
    await customer.waitPath('/checkout', 15000)
    await customer.until('!!document.querySelector("#checkout-address")', '结算表单', 20000)
    ok(ctx, 'R1: 加入选购后进入 /checkout', true)
    await customer.input('#checkout-receiver', 'Phase13顾客一')
    await customer.input('#checkout-phone', fixture.customer1.phone)
    await customer.input('#checkout-address', 'Phase13 实时联调配送地址 42 号')
    ok(ctx, 'R1: 填写配送联系人、电话与地址', await customer.evaluate(`document.querySelector('#checkout-address').value.includes('42 号')`))
    await customer.screenshot('R1a-checkout-filled', { full: true })
  })

  // ============ R2a：商家真实登录并建立自动刷新基线 ============
  await scenario(ctx, 'R2a-merchant-login-baseline', customer, async () => {
    merchant = await openTab(ctx, host, 'merchant')
    state.merchant = merchant
    await loginThroughUi(merchant, fixture.merchant.phone, fixture.merchant.password, '/merchant/orders', 30000)
    await merchant.until('!!document.querySelector("[data-last-updated]")', '商家最近更新时间', 20000)
    await merchant.until('!!document.querySelector("[data-waiting-count]")', '商家待接单数量', 20000)
    await merchant.until(`!document.querySelector('[data-last-updated]').textContent.includes('尚未完成刷新')`, '商家首轮自动刷新', 20000)
    const contract = await merchantDom.contractReport(merchant)
    ok(ctx, 'R2: 商家真实 UI 登录并进入 /merchant/orders', (await merchant.currentPath()) === '/merchant/orders')
    ok(ctx, 'R2: 商家自动刷新 DOM 契约齐全（toggle/last-updated/waiting-count）', contract.toggle && contract.lastUpdated && contract.waitingCount, JSON.stringify(contract))
    const baseline = await merchantDom.waiting(merchant)
    state.baselineWaiting = baseline.count
    ok(ctx, 'R2: 商家首轮自动刷新建立待接单基线', baseline.count !== null, JSON.stringify(baseline))
    if (baseline.count > 0) note(ctx, `商家基线待接单数量为 ${baseline.count}（可能为前一轮联调残留，不阻断本场景）`)
    ctx.timings.merchantBaselineWaiting = baseline.count
    await merchant.screenshot('R2a-merchant-baseline', { full: true })
  })

  // ============ R1b：提交订单 → 后端金额 → 模拟支付 → 待接单 ============
  await scenario(ctx, 'R1b-submit-order-payment', customer, async () => {
    if (!state.merchant) throw new Error('前置 R2a 未完成，无法保证双端时序')
    const submitStartedAt = Date.now()
    await customer.click('.checkout-submit')
    await customer.waitPath('/orders/mine', 25000)
    const createdId = await customer.evaluate(`(() => {
      const value = new URL(location.href).searchParams.get('created');
      return value && /^\\d+$/.test(value) ? value : null;
    })()`)
    if (!createdId) throw new Error('/orders/mine 未携带 created 订单 ID')
    state.orderId = createdId
    state.submitStartedAt = submitStartedAt
    await dom.waitCard(customer, createdId, 12000)
    ok(ctx, 'R1: 提交订单后跳转 /orders/mine?created=<订单ID>', true)
    ok(ctx, 'R1: 订单卡 data-order-id 与 created 参数一致', (await dom.cards(customer)).some((card) => card.id === createdId))

    const contract = await dom.contractReport(customer)
    ok(ctx, 'R1: 顾客自动刷新 DOM 契约齐全（refresh-status/last-updated/refresh-orders/order-card/status）', contract.refreshStatus && contract.lastUpdated && contract.refreshButton && contract.orderCard && contract.statusBlock && contract.statusName && contract.statusFilter, JSON.stringify(contract))

    state.customer1Token = await customer.captureToken(12000)
    ok(ctx, 'R1: 已从 Network.requestWillBeSent 捕获真实 Authorization Bearer', true)
    const createdResult = await customer.fetchJson(`/api/orders/${createdId}`, { token: state.customer1Token })
    ok(ctx, 'R1: 新订单后端详情 HTTP 200 / code 200', createdResult.httpStatus === 200 && createdResult.body?.code === 200, httpSummary(createdResult))
    const createdOrder = createdResult.body?.data ?? {}
    ok(ctx, 'R1: 订单卡显示后端返回的金额', String(createdOrder.totalAmount ?? '') !== '' && await dom.cardHasText(customer, createdId, createdOrder.totalAmount), `金额 ${createdOrder.totalAmount}`)
    ok(ctx, 'R1: 新订单后端状态 0/待付款', createdOrder.status === 0 && createdOrder.statusName === '待付款', JSON.stringify({ status: createdOrder.status, statusName: createdOrder.statusName }))
    ok(ctx, 'R1: 订单卡状态块显示后端 statusName 待付款', (await dom.statusOf(customer, createdId))?.statusNameAttr === '待付款')
    await customer.screenshot('R1b-order-created', { full: true })

    const payButtonFound = await customer.evaluate(`(() => {
      const cards = Array.from(document.querySelectorAll(${JSON.stringify(dom.cardSelector(createdId))}));
      for (const card of cards) {
        const button = Array.from(card.querySelectorAll('button')).find((node) => node.textContent.trim() === '模拟支付' && !node.disabled);
        if (button) { button.setAttribute('data-e2e-pay', '1'); return true; }
      }
      return false;
    })()`)
    if (!payButtonFound) throw new Error('订单卡内未找到可点击的「模拟支付」按钮')
    await customer.click('[data-e2e-pay="1"]')
    await customer.evaluate(`document.querySelector('[data-e2e-pay="1"]')?.removeAttribute('data-e2e-pay')`)
    await customer.until('!!document.querySelector("[role=dialog]")', '模拟支付确认弹窗', 15000)
    ok(ctx, 'R1: 模拟支付确认弹窗出现', await customer.evaluate(`document.querySelector('[role=dialog]').textContent.includes('模拟支付，不发生真实扣款')`))
    await customer.screenshot('R1b-payment-confirm-dialog')
    state.payConfirmClickedAt = Date.now()
    await customer.clickText('确认模拟支付', '[role=dialog] button')
    await customer.until('!document.querySelector("[role=dialog]")', '模拟支付提交完成', 20000)
    await dom.waitStatus(customer, createdId, 7, '待接单', 12000)
    const paidResult = await customer.fetchJson(`/api/orders/${createdId}`, { token: state.customer1Token })
    ok(ctx, 'R1: 后端支付后状态 7/待接单', paidResult.body?.data?.status === 7 && paidResult.body?.data?.statusName === '待接单', httpSummary(paidResult))
    ok(ctx, 'R1: 顾客订单卡显示后端 statusName「待接单」', (await dom.statusOf(customer, createdId))?.statusNameAttr === '待接单')
    state.payCompletedAt = Date.now()
    ctx.timings.customerSubmitToPaidMs = state.payCompletedAt - submitStartedAt
    await customer.screenshot('R1b-order-paid', { full: true })

    const buttonTexts = await dom.cardButtonTexts(customer, createdId)
    ok(ctx, 'R10: 支付成功后订单卡不再包含「模拟支付」「取消订单」按钮', !buttonTexts.some((text) => text.includes('模拟支付') || text.includes('取消订单')), buttonTexts.join(','))
    const globalErrors = await dom.globalErrorMessages(customer)
    ok(ctx, 'R10: 支付成功未触发全局错误消息', globalErrors.length === 0, JSON.stringify(globalErrors.slice(0, 3)))
  })

  // ============ R2b/R3：商家轮询发现待接单 → 接单 → 顾客自动更新 ============
  await scenario(ctx, 'R2b-R3-merchant-discovery-and-accept', merchant, async () => {
    if (!state.orderId || !merchant) throw new Error('前置 R1b/R2a 未完成')
    const orderId = state.orderId
    const payAt = state.payCompletedAt
    const discoveryExpression = `(() => {
      const row = document.querySelector(${JSON.stringify(merchantDom.rowSelector(orderId))});
      const notice = document.querySelector(${JSON.stringify(`[data-order-notice="${sanitizeId(orderId)}"]`)});
      const waiting = document.querySelector('[data-waiting-count]');
      const match = waiting ? waiting.textContent.match(/(\\d+)/) : null;
      const count = match ? Number(match[1]) : null;
      return Boolean((row && row.querySelector('[data-action="accept"]')) || notice || (count !== null && count > ${Number(state.baselineWaiting ?? 0)}));
    })()`
    const discoveredAt = await merchant.until(discoveryExpression, '商家自动刷新发现待接单', 12000)
    ctx.timings.merchantDiscoveryAfterCustomerPayMs = discoveredAt - (state.payConfirmClickedAt ?? payAt)
    ok(ctx, 'R2: 商家 3 秒自动刷新发现顾客刚支付的待接单订单', true)
    ok(ctx, 'R2: 商家发现耗时已记录（毫秒）', Number.isFinite(ctx.timings.merchantDiscoveryAfterCustomerPayMs))
    await merchant.until(`!!document.querySelector(${JSON.stringify(`${merchantDom.rowSelector(orderId)} [data-action="accept"]`)})`, '待接单行「接单」按钮', 6000)
    // 商家刷新顺序为：列表 load(true) → readWaitingOrders。列表行先渲染，待接单计数在其后同周期更新，
    // 因此这里等待计数增加而不是立即读取，避免读到上一轮基线值造成误判。
    await merchant.until(`(() => {
      const node = document.querySelector('[data-waiting-count]');
      if (!node) return false;
      const match = node.textContent.match(/(\\d+)/);
      return Boolean(match) && Number(match[1]) >= ${Number(state.baselineWaiting ?? 0) + 1};
    })()`, '商家待接单数量增加', 8000)
    const waiting = await merchantDom.waiting(merchant)
    ok(ctx, 'R2: 商家待接单数量增加', waiting.count !== null && waiting.count >= Number(state.baselineWaiting ?? 0) + 1, JSON.stringify(waiting))
    const merchantNotice = await merchantDom.notices(merchant, orderId)
    if (merchantNotice.count > 0) ok(ctx, 'R2: 商家新待接单提醒出现且唯一', merchantNotice.count === 1, `${merchantNotice.count}`)
    else note(ctx, 'R2: 商家以 [data-waiting-count] 数量变化体现发现（提醒容器未出现，符合契约「或」语义）')
    await merchant.screenshot('R2b-merchant-waiting-order', { full: true })

    await merchantDom.clickAction(merchant, orderId, 'accept')
    const dialogText = await merchant.evaluate(`document.querySelector('[role=dialog]')?.textContent ?? ''`)
    ok(ctx, 'R2: 接单确认弹窗出现', dialogText.includes('接单'), firstLine(dialogText))
    await merchant.screenshot('R2b-merchant-accept-dialog')

    const measurement = await measureCustomerUpdate({
      merchantPage: merchant,
      customerPage: customer,
      orderId,
      merchantExpression: `(() => {
        const row = document.querySelector(${JSON.stringify(merchantDom.rowSelector(orderId))});
        if (!row || document.querySelector('[data-confirm-action]')) return false;
        return !!row.querySelector('[data-action="start"]') && row.textContent.includes('待制作');
      })()`,
      clientStatus: 1,
      clientStatusName: '待制作',
      label: '商家接单',
    })
    state.acceptMeasurement = measurement
    ctx.timings.merchantAcceptToCustomerDomMs = measurement.latencyMs
    ctx.timings.merchantAcceptDetectionMinusMerchantMs = measurement.merchantToCustomerMs
    ok(ctx, 'R3: 商家接单完成到顾客 DOM 更新耗时已记录', Number.isFinite(measurement.merchantToCustomerMs), `${measurement.merchantToCustomerMs}ms`)
    ok(ctx, 'R3: 顾客页 ≤6 秒自动变为待制作', measurement.latencyMs <= 6000, `${measurement.latencyMs}ms`)
    await dom.waitNoticeCount(customer, orderId, 1, 8000)
    const notice = await dom.noticeDetail(customer, orderId)
    ok(ctx, 'R3: 顾客页恰好 1 条该订单状态更新提醒', notice.count === 1, `${notice.count}`)
    ok(ctx, 'R3: 提醒状态为后端 statusName 待制作', notice.entries.length === 1 && notice.entries[0].to === '1', JSON.stringify(notice.entries))
    ok(ctx, 'R3: 提醒文本含「待制作」与「商家已接单」语义', notice.entries.length === 1 && notice.entries.every((entry) => entry.text.includes('待制作') && /商家已接单/.test(entry.text)), notice.entries.map((entry) => entry.text).join(' | '))
    ok(ctx, 'R3: 顾客页未发生任何手动操作（仅等待自动刷新）', interactionsSince(ctx, 'customer', payAt).length === 0, JSON.stringify(interactionsSince(ctx, 'customer', payAt).slice(0, 3)))
    await customer.screenshot('R3-customer-accepted', { full: true })
  })

  // ============ R4：商家履约全流程 + 顾客详情不关闭 + 时间线 ============
  await scenario(ctx, 'R4-merchant-lifecycle-and-detail', merchant, async () => {
    if (!state.orderId || !merchant) throw new Error('前置场景未完成')
    const orderId = state.orderId

    await merchantDom.clickAction(merchant, orderId, 'start')
    await merchant.screenshot('R4-merchant-start-dialog')
    const startMeasurement = await measureCustomerUpdate({
      merchantPage: merchant,
      customerPage: customer,
      orderId,
      merchantExpression: `(() => {
        const row = document.querySelector(${JSON.stringify(merchantDom.rowSelector(orderId))});
        if (!row || document.querySelector('[data-confirm-action]')) return false;
        return !!row.querySelector('[data-action="dispatch"]') && row.textContent.includes('制作中');
      })()`,
      clientStatus: 5,
      clientStatusName: '制作中',
      label: '商家开始制作',
    })
    ctx.timings.merchantStartToCustomerDomMs = startMeasurement.latencyMs
    ok(ctx, 'R4: 商家开始制作后顾客 ≤6 秒自动显示「制作中」', startMeasurement.latencyMs <= 6000, `${startMeasurement.latencyMs}ms`)
    await dom.waitNoticeCount(customer, orderId, 2, 8000)
    const startNotice = await dom.noticeDetail(customer, orderId)
    ok(ctx, 'R4: 开始制作后累计 2 条提醒（每次变化 1 条，无重复）', startNotice.count === 2, `${startNotice.count}`)
    ok(ctx, 'R4: 制作中提醒文本含后端 statusName 与商家开始制作语义', startNotice.entries.some((entry) => entry.to === '5' && entry.text.includes('制作中') && /商家开始制作/.test(entry.text)), JSON.stringify(startNotice.entries))
    await customer.screenshot('R4-customer-making', { full: true })

    await dom.openDetail(customer, orderId)
    const beforeDispatchDetail = await dom.detailInfo(customer, orderId)
    ok(ctx, 'R4: dispatch 之前「查看明细」已打开', beforeDispatchDetail.open)
    await customer.screenshot('R4-customer-detail-before-dispatch', { full: true })

    await merchantDom.clickAction(merchant, orderId, 'dispatch')
    await merchant.screenshot('R4-merchant-dispatch-dialog')
    const dispatchMeasurement = await measureCustomerUpdate({
      merchantPage: merchant,
      customerPage: customer,
      orderId,
      merchantExpression: `(() => {
        const row = document.querySelector(${JSON.stringify(merchantDom.rowSelector(orderId))});
        if (!row || document.querySelector('[data-confirm-action]')) return false;
        return !!row.querySelector('[data-action="complete"]') && row.textContent.includes('配送中');
      })()`,
      clientStatus: 2,
      clientStatusName: '配送中',
      label: '商家确认配送',
    })
    ctx.timings.merchantDispatchToCustomerDomMs = dispatchMeasurement.latencyMs
    ok(ctx, 'R4: 商家确认配送后顾客 ≤6 秒自动显示「配送中」', dispatchMeasurement.latencyMs <= 6000, `${dispatchMeasurement.latencyMs}ms`)
    await dom.waitTimelineText(customer, orderId, '开始配送', 8000)
    const afterDispatchDetail = await dom.detailInfo(customer, orderId)
    ok(ctx, 'R4: dispatch 后订单明细仍保持打开', afterDispatchDetail.open)
    ok(ctx, 'R4: 明细时间线出现「开始配送」事件', afterDispatchDetail.labels.some((text) => text.includes('开始配送')), afterDispatchDetail.labels.join(' | '))
    ok(ctx, 'R4: 「开始配送」事件包含服务器时间', afterDispatchDetail.times.some((text) => /\d{4}/.test(text) && text !== '—'), afterDispatchDetail.times.join(','))
    await dom.waitNoticeCount(customer, orderId, 3, 8000)
    const dispatchNotice = await dom.noticeDetail(customer, orderId)
    ok(ctx, 'R4: 确认配送后累计 3 条提醒（每次变化 1 条，无重复）', dispatchNotice.count === 3, `${dispatchNotice.count}`)
    ok(ctx, 'R4: 配送中提醒文本含开始配送语义', dispatchNotice.entries.some((entry) => entry.to === '2' && entry.text.includes('配送中') && /开始配送/.test(entry.text)), JSON.stringify(dispatchNotice.entries))
    await customer.screenshot('R4-customer-dispatching-detail', { full: true })

    await merchantDom.clickAction(merchant, orderId, 'complete')
    await merchant.screenshot('R4-merchant-complete-dialog')
    const completeMeasurement = await measureCustomerUpdate({
      merchantPage: merchant,
      customerPage: customer,
      orderId,
      merchantExpression: `(() => {
        const row = document.querySelector(${JSON.stringify(merchantDom.rowSelector(orderId))});
        if (!row || document.querySelector('[data-confirm-action]')) return false;
        const actions = Array.from(row.querySelectorAll('[data-action]')).map((button) => button.getAttribute('data-action'));
        return actions.every((action) => action === 'detail') && row.textContent.includes('已完成');
      })()`,
      clientStatus: 3,
      clientStatusName: '已完成',
      label: '商家确认送达',
    })
    ctx.timings.merchantCompleteToCustomerDomMs = completeMeasurement.latencyMs
    ok(ctx, 'R4: 商家确认送达后顾客 ≤6 秒自动显示「已完成」', completeMeasurement.latencyMs <= 6000, `${completeMeasurement.latencyMs}ms`)
    await dom.waitNoticeCount(customer, orderId, 4, 8000)
    const completeNotice = await dom.noticeDetail(customer, orderId)
    ok(ctx, 'R4: 完成后累计 4 条提醒（accept/start/dispatch/complete 各 1 条）', completeNotice.count === 4, `${completeNotice.count}`)
    ok(ctx, 'R4: 完成提醒文本含后端 statusName 与订单已完成语义', completeNotice.entries.some((entry) => entry.to === '3' && entry.text.includes('已完成') && /订单已完成/.test(entry.text)), JSON.stringify(completeNotice.entries))
    await dom.waitTimelineText(customer, orderId, '订单完成', 8000)
    const afterCompleteDetail = await dom.detailInfo(customer, orderId)
    ok(ctx, 'R4: complete 后订单明细仍保持打开', afterCompleteDetail.open)
    ok(ctx, 'R4: 明细时间线出现「订单完成」事件', afterCompleteDetail.labels.some((text) => text.includes('订单完成')), afterCompleteDetail.labels.join(' | '))
    await customer.screenshot('R4-customer-completed-detail', { full: true })
    await merchant.screenshot('R4-merchant-completed-row', { full: true })
  })

  // ============ R5：同一状态变化只提醒一次 ============
  await scenario(ctx, 'R5-notice-dedupe', customer, async () => {
    if (!state.orderId) throw new Error('前置场景未创建订单，跳过')
    const orderId = state.orderId
    const startedAt = Date.now()
    await wait(6500)
    ctx.timings.noticeDedupeWaitMs = Date.now() - startedAt
    await dom.waitNoticeCount(customer, orderId, 4, 8000)
    const notice = await dom.noticeDetail(customer, orderId)
    ok(ctx, 'R5: 完成后 ≥5 秒该订单提醒仍为每个状态变化 1 条（累计 4 条）', notice.count === 4, `${notice.count}`)
    const statuses = notice.entries.map((entry) => entry.to).sort()
    ok(ctx, 'R5: 四次状态变化 1/5/2/3 各提醒恰好 1 次', statuses.length === 4 && new Set(statuses).size === 4 && ['1', '2', '3', '5'].every((status) => statuses.includes(status)), statuses.join(','))
    const completeEntries = notice.entries.filter((entry) => entry.to === '3')
    ok(ctx, 'R5: 「已完成」提醒唯一且文本正确', completeEntries.length === 1 && completeEntries[0].text.includes('已完成'), JSON.stringify(completeEntries))
    const card = await dom.statusOf(customer, orderId)
    ok(ctx, 'R5: 完成后订单卡保持已完成状态', card?.status === '3' && card?.statusNameAttr === '已完成', JSON.stringify(card))
    await customer.screenshot('R5-customer-dedupe', { full: true })
  })

  // ============ R6：分页/筛选保留 ============
  await scenario(ctx, 'R6-filter-retention', customer, async () => {
    if (!state.orderId) throw new Error('前置场景未创建订单，跳过')
    const urlBefore = await customer.currentUrl()
    const statusValue = await customer.setSelect('#orders-status', '3')
    ok(ctx, 'R6: 状态筛选已设为「已完成」', statusValue === '3', String(statusValue))
    const filterClickedAt = Date.now()
    await customer.clickText('查询', '.orders-filter button')
    const filterRequest = await customer.waitRequest((entry) => isOrderListRequest(entry) && searchParamsOf(entry).get('status') === '3', { since: filterClickedAt, timeout: 6000, description: '筛选查询 GET /api/orders（status=3）' })
    await customer.waitSettled(filterRequest)
    ok(ctx, 'R6: 筛选查询产生真实 GET /api/orders', true)
    ok(ctx, 'R6: 筛选查询携带 status=3', searchParamsOf(filterRequest).get('status') === '3', filterRequest.url)
    const filterAppliedAt = Date.now()
    await wait(7200)
    const filteredWindow = customer.requestsSince(filterAppliedAt, isOrderListRequest)
    ok(ctx, 'R6: ≥2 个轮询周期后自动刷新请求仍携带 status=3', filteredWindow.length >= 2 && filteredWindow.every((entry) => searchParamsOf(entry).get('status') === '3'), `请求 ${filteredWindow.length} 条；status=${filteredWindow.map((entry) => searchParamsOf(entry).get('status')).join(',')}`)
    ok(ctx, 'R6: 等待后筛选控件值未变', (await customer.selectValue('#orders-status')) === '3')
    ok(ctx, 'R6: 等待后 URL 未被重置', (await customer.currentUrl()) === urlBefore, `${urlBefore} -> ${await customer.currentUrl()}`)
    await customer.screenshot('R6-customer-filter-completed', { full: true })

    const restoreClickedAt = Date.now()
    await customer.setSelect('#orders-status', '')
    await customer.clickText('查询', '.orders-filter button')
    const restoreRequest = await customer.waitRequest((entry) => isOrderListRequest(entry) && !searchParamsOf(entry).has('status'), { since: restoreClickedAt, timeout: 6000, description: '恢复全部状态的 GET /api/orders' })
    await customer.waitSettled(restoreRequest)
    ok(ctx, 'R6: 恢复「全部状态」后查询请求不含 status', !searchParamsOf(restoreRequest).has('status'))
    ok(ctx, 'R6: 筛选控件已恢复「全部状态」', (await customer.selectValue('#orders-status')) === '')
    const restoreAppliedAt = Date.now()
    await wait(4200)
    const restoredWindow = customer.requestsSince(restoreAppliedAt, isOrderListRequest)
    ok(ctx, 'R6: 恢复后自动轮询同样保持全部状态', restoredWindow.length >= 1 && restoredWindow.every((entry) => !searchParamsOf(entry).has('status')), `请求 ${restoredWindow.length} 条`)
    ok(ctx, 'R6: 恢复后 URL 仍未被重置', (await customer.currentUrl()) === urlBefore)
    await customer.screenshot('R6-customer-filter-restored', { full: true })
  })

  // ============ R7：页面隐藏暂停 / 恢复立即刷新（DOM 模拟） ============
  await scenario(ctx, 'R7-visibility-pause-resume', customer, async () => {
    const probe = await customer.waitRequest(isOrderListRequest, { since: Date.now(), timeout: 6000, description: '隐藏前轮询请求' })
    await customer.waitSettled(probe)
    await wait(250)
    const hidden = await customer.setVisibility('hidden')
    const hideStartedAt = Date.now()
    ok(ctx, 'R7: 页面上下文模拟 document.visibilityState=hidden（DOM 模拟，非操作系统切窗）', hidden === 'hidden', String(hidden))
    await wait(400)
    const infoWhileHidden = await dom.refreshInfo(customer)
    ok(ctx, 'R7: [data-refresh-status] 体现自动刷新已暂停', /暂停|paused|hidden|已隐藏/i.test(`${infoWhileHidden.statusText ?? ''} ${infoWhileHidden.statusAttr ?? ''}`), JSON.stringify(infoWhileHidden))
    await customer.screenshot('R7-customer-hidden-simulated', { full: true })
    await wait(3700)
    const windowStart = hideStartedAt + 400
    const windowEnd = hideStartedAt + 4400
    const hiddenRequests = customer.requests.filter((entry) => isOrderListRequest(entry) && entry.ts >= windowStart && entry.ts <= windowEnd)
    ok(ctx, 'R7: 隐藏后 4 秒内无新的 GET /api/orders 轮询请求', hiddenRequests.length === 0, `命中 ${hiddenRequests.length} 条`)
    ctx.timings.hiddenWindowMs = windowEnd - windowStart
    note(ctx, `R7: 隐藏窗口 ${new Date(windowStart).toISOString()} ~ ${new Date(windowEnd).toISOString()}，visibilityState 为页面内 DOM 模拟`)

    const lastUpdatedBefore = await dom.lastUpdated(customer)
    const visibleAt = Date.now()
    const visible = await customer.setVisibility('visible')
    ok(ctx, 'R7: 恢复 document.visibilityState=visible', visible === 'visible', String(visible))
    const resumedRequest = await customer.waitRequest(isOrderListRequest, { since: visibleAt, timeout: 3000, description: '恢复 visible 立即刷新请求' })
    const resumeLatency = resumedRequest.ts - visibleAt
    ctx.timings.visibleResumeRequestMs = resumeLatency
    ok(ctx, 'R7: 恢复 visible 后 1.5 秒内出现新的 GET /api/orders 请求', resumeLatency <= 1500, `${resumeLatency}ms`)
    await customer.waitSettled(resumedRequest)
    await customer.until(`document.querySelector('[data-last-updated]')?.textContent.trim() !== ${JSON.stringify(lastUpdatedBefore)}`, '恢复后最近更新时间更新', 6000)
    ok(ctx, 'R7: 恢复后 [data-last-updated] 文本更新', (await dom.lastUpdated(customer)) !== lastUpdatedBefore)
    await customer.screenshot('R7-customer-visible-resumed', { full: true })
  })

  // ============ R8：CDP 断网异常与恢复 ============
  await scenario(ctx, 'R8-network-offline-recovery', customer, async () => {
    const errorsBefore = ctx.errors.length
    const rejectionsBefore = (await dom.unhandledRejections(customer)).length
    await customer.setOffline(true)
    const offlineStartedAt = Date.now()
    await customer.until('!!document.querySelector("[data-refresh-error]")', '离线后行内自动刷新错误提示', 12000)
    ctx.timings.offlineErrorVisibleMs = Date.now() - offlineStartedAt
    ok(ctx, 'R8: CDP 离线后出现行内自动刷新错误提示 [data-refresh-error]', true)
    const info = await dom.refreshInfo(customer)
    ok(ctx, 'R8: 行内错误提示包含刷新失败语义', /刷新失败|失败|异常/i.test(info.errorText ?? ''), firstLine(info.errorText))
    await customer.screenshot('R8-customer-offline')
    await wait(3800)
    const inlineCount = await customer.evaluate('document.querySelectorAll("[data-refresh-error]").length')
    const globalErrors = await dom.globalErrorMessages(customer)
    ok(ctx, 'R8: 行内刷新错误提示唯一（无重复元素）', inlineCount === 1, `${inlineCount}`)
    ok(ctx, 'R8: 离线期间全局错误消息 ≤1 条（未重复弹全局 el-message）', globalErrors.length <= 1, JSON.stringify(globalErrors.slice(0, 5)))

    const lastUpdatedBefore = await dom.lastUpdated(customer)
    const onlineStartedAt = Date.now()
    await customer.setOffline(false)
    await customer.until('!document.querySelector("[data-refresh-error]")', '恢复在线后行内错误消失', 8000)
    await customer.waitResponse((entry) => isOrderListRequest(entry) && entry.status !== null && entry.status >= 200 && entry.status < 400, { since: onlineStartedAt, timeout: 8000, description: '恢复在线后成功的 GET /api/orders' })
    await customer.until(`document.querySelector('[data-last-updated]')?.textContent.trim() !== ${JSON.stringify(lastUpdatedBefore)}`, '恢复在线后最近更新时间更新', 8000)
    const recoveryMs = Date.now() - onlineStartedAt
    ctx.timings.offlineRecoveryMs = recoveryMs
    ok(ctx, 'R8: 恢复在线后 ≤6 秒行内错误消失且最近更新时间继续更新', recoveryMs <= 6000, `${recoveryMs}ms`)
    ok(ctx, 'R8: 断网期间无未捕获 JavaScript 异常', ctx.errors.length === errorsBefore, JSON.stringify(ctx.errors.slice(errorsBefore, errorsBefore + 2)))
    ok(ctx, 'R8: 断网期间无未处理的 Promise 拒绝', (await dom.unhandledRejections(customer)).length === rejectionsBefore)
    ok(ctx, 'R8: 恢复后仍停留 /orders/mine 且会话保持', (await customer.currentPath()) === '/orders/mine' && await dom.customRefreshButton(customer))
    await customer.screenshot('R8-customer-recovered', { full: true })
  })

  // ============ R9：手动刷新入口 ============
  await scenario(ctx, 'R9-manual-refresh', customer, async () => {
    const lastBefore = await dom.lastUpdated(customer)
    const countBefore = customer.requests.filter(isOrderListRequest).length
    await customer.until('(() => { const button = document.querySelector("[data-refresh-orders]"); return !!button && !button.disabled })()', '顾客手动刷新按钮可用', 8000)
    const clickStartedAt = Date.now()
    await customer.click('[data-refresh-orders]')
    const refreshed = await customer.waitRequest(isOrderListRequest, { since: clickStartedAt, timeout: 7000, description: '手动刷新触发的 GET /api/orders' })
    await customer.waitSettled(refreshed)
    ok(ctx, 'R9: 点击 [data-refresh-orders] 产生真实 GET /api/orders', true)
    await customer.until(`document.querySelector('[data-last-updated]')?.textContent.trim() !== ${JSON.stringify(lastBefore)}`, '手动刷新后最近更新时间', 6000)
    ok(ctx, 'R9: 手动刷新后 [data-last-updated] 变化', (await dom.lastUpdated(customer)) !== lastBefore)
    const countAfter = customer.requests.filter(isOrderListRequest).length
    ok(ctx, 'R9: 手动刷新触发新的列表读取', countAfter > countBefore, `${countBefore} -> ${countAfter}`)
    ctx.timings.manualRefreshMs = Date.now() - clickStartedAt
    await customer.screenshot('R9-customer-manual-refresh', { full: true })
  })

  // ============ R10：allowedActions 与写请求审计 ============
  await scenario(ctx, 'R10-allowed-actions-write-audit', customer, async () => {
    if (!state.orderId || !merchant) throw new Error('前置场景未完成')
    const orderId = state.orderId
    const card = await dom.statusOf(customer, orderId)
    ok(ctx, 'R10: 已完成订单卡状态 3/已完成', card?.status === '3' && card?.statusNameAttr === '已完成', JSON.stringify(card))
    const buttons = await dom.cardButtonTexts(customer, orderId)
    ok(ctx, 'R10: 订单卡不再出现「模拟支付」「取消订单」按钮', !buttons.some((text) => text.includes('模拟支付') || text.includes('取消订单')), buttons.join(','))

    const customerWrites = customerOrderWrites(customer)
    const createWrites = customerWrites.filter((entry) => pathnameOf(entry) === '/api/orders')
    const paymentWrites = customerWrites.filter((entry) => isOrderPaymentRequest(entry))
    const cancelWrites = customerWrites.filter((entry) => /\/cancel$/.test(pathnameOf(entry)))
    const patchWrites = customerWrites.filter((entry) => entry.method === 'PATCH')
    ok(ctx, 'R10: 顾客端下单写请求仅 1 次', createWrites.length === 1, `${createWrites.length}`)
    ok(ctx, 'R10: 顾客端支付写请求仅 1 次且来自真实 UI 点击', paymentWrites.length === 1 && pathnameOf(paymentWrites[0]) === `/api/orders/${orderId}/payment`, paymentWrites.map((entry) => `${entry.method} ${pathnameOf(entry)}`).join(','))
    ok(ctx, 'R10: 顾客端无取消写请求', cancelWrites.length === 0)
    ok(ctx, 'R10: 顾客端无 PATCH 改状态写请求', patchWrites.length === 0)
    const pollWrites = customer.requestsSince(state.payCompletedAt ?? 0).filter((entry) => pathnameOf(entry).startsWith('/api/orders') && entry.method !== 'GET' && !isOrderPaymentRequest(entry))
    ok(ctx, 'R10: 支付后轮询未产生任何写请求', pollWrites.length === 0, pollWrites.map((entry) => `${entry.method} ${pathnameOf(entry)}`).join(','))

    const merchantWrites = merchantOrderWrites(merchant)
    const acceptWrites = merchantWrites.filter((entry) => /\/accept$/.test(pathnameOf(entry)))
    const statusWrites = merchantWrites.filter((entry) => entry.method === 'PATCH' && /\/status$/.test(pathnameOf(entry)))
    ok(ctx, 'R10: 商家写请求全部来自真实 UI 操作（accept 1 + status 3）', merchantWrites.length === 4 && acceptWrites.length === 1 && statusWrites.length === 3, merchantWrites.map((entry) => `${entry.method} ${pathnameOf(entry)}`).join(' ; '))
    ok(ctx, 'R10: 商家写请求均命中本订单', merchantWrites.every((entry) => pathnameOf(entry).includes(`/${orderId}`)))
    await customer.screenshot('R10-customer-allowed-actions', { full: true })
  })

  // ============ R11：真实后端 40908 超时支付 ============
  await scenario(ctx, 'R11-expired-payment-40908', customer, async () => {
    if (!state.customer1Token || !state.orderId) throw new Error('前置场景未完成')
    const errorsBefore = ctx.errors.length
    state.usedExpiredIds = state.usedExpiredIds || new Set()
    const choice = await chooseExpiredOrder(customer, state.customer1Token, fixture, definition, state.usedExpiredIds)
    state.usedExpiredIds.add(choice.id)
    state.expiredOrderId = choice.id
    if (!choice.designated) note(ctx, `R11: fixture.expiredOrderIds[${definition.expiredIndex}] 已被前置任务取消，回退使用超时订单 ${choice.id}`)
    await dom.waitCard(customer, choice.id, 10000)
    const attemptsBefore = customer.requests.filter((entry) => isOrderPaymentRequest(entry, choice.id)).length
    const cardBefore = await dom.statusOf(customer, choice.id)
    ok(ctx, 'R11: fixture 超时未付订单卡存在且初始为待付款', cardBefore?.status === '0', JSON.stringify(cardBefore))
    const startedAt = Date.now()
    const paymentResult = await customer.fetchJson(`/api/orders/${choice.id}/payment`, { method: 'POST', body: { result: 'success' }, token: state.customer1Token })
    ctx.timings.expiredPaymentResponseMs = Date.now() - startedAt
    ok(ctx, 'R11: 页面上下文携带真实 Bearer 请求超时订单支付返回 HTTP 409', paymentResult.httpStatus === 409, httpSummary(paymentResult))
    ok(ctx, 'R11: 超时支付业务 code 为 40908', paymentResult.body?.code === 40908, httpSummary(paymentResult))
    ok(ctx, 'R11: 40908 响应不返回订单支付成功数据', paymentResult.body?.data == null, JSON.stringify(paymentResult.body?.data ?? null))
    await customer.until('(() => { const button = document.querySelector("[data-refresh-orders]"); return !!button && !button.disabled })()', '顾客手动刷新按钮可用', 8000)
    await customer.click('[data-refresh-orders]')
    await dom.waitStatus(customer, choice.id, 4, '已取消', 12000)
    ok(ctx, 'R11: 手动刷新后超时订单卡显示「已取消」', true)
    const buttonsAfter = await dom.cardButtonTexts(customer, choice.id)
    ok(ctx, 'R11: 已取消订单卡无「模拟支付」按钮', !buttonsAfter.some((text) => text.includes('模拟支付')), buttonsAfter.join(','))
    const detailResult = await customer.fetchJson(`/api/orders/${choice.id}`, { token: state.customer1Token })
    const expiredOrder = detailResult.body?.data ?? {}
    ok(ctx, 'R11: 40908 后 GET 详情 status=4', expiredOrder.status === 4, JSON.stringify({ status: expiredOrder.status }))
    ok(ctx, 'R11: 40908 后 cancelReason=UNPAID_TIMEOUT', expiredOrder.cancelReason === 'UNPAID_TIMEOUT', String(expiredOrder.cancelReason))
    ok(ctx, 'R11: 40908 后 allowedActions 为空', Array.isArray(expiredOrder.allowedActions) && expiredOrder.allowedActions.length === 0, JSON.stringify(expiredOrder.allowedActions))
    await wait(1000)
    const attemptsAfter = customer.requests.filter((entry) => isOrderPaymentRequest(entry, choice.id)).length
    ok(ctx, 'R11: 未发起第二次支付请求（仅本次 40908 探针）', attemptsAfter === attemptsBefore + 1, `${attemptsBefore} -> ${attemptsAfter}`)
    ok(ctx, 'R11: 40908 场景无未捕获 JavaScript 异常', ctx.errors.length === errorsBefore)
    await customer.screenshot('R11-customer-expired-cancelled', { full: true })
  })

  // ============ R12：非本人订单越权拒绝 ============
  await scenario(ctx, 'R12-non-owner-isolation', customer, async () => {
    if (!state.orderId || !state.customer1Token) throw new Error('前置场景未完成')
    const orderId = state.orderId
    customer2 = await openTab(ctx, host, 'customer2')
    state.customer2 = customer2
    await loginThroughUi(customer2, fixture.customer2.phone, fixture.customer2.password, '/merchants', 30000)
    state.customer2Token = await customer2.captureToken(12000)
    ok(ctx, 'R12: customer2 在第二个真实浏览器标签页完成 UI 登录', true)
    const forbidden = await customer2.fetchJson(`/api/orders/${orderId}`, { token: state.customer2Token })
    ok(ctx, 'R12: customer2 访问 customer1 订单详情返回 HTTP 404', forbidden.httpStatus === 404, httpSummary(forbidden))
    ok(ctx, 'R12: 越权详情业务 code 为 40402', forbidden.body?.code === 40402, httpSummary(forbidden))
    ok(ctx, 'R12: 越权详情响应无订单数据', forbidden.body?.data == null, JSON.stringify(forbidden.body?.data ?? null))

    await customer2.clickText('我的订单', 'a')
    await customer2.waitPath('/orders/mine', 15000)
    await wait(1200)
    const customer2Cards = await dom.cards(customer2)
    ok(ctx, 'R12: customer2 的订单列表不显示 customer1 订单', customer2Cards.every((card) => card.id !== orderId), customer2Cards.map((card) => card.id).join(','))
    await customer2.screenshot('R12-customer2-orders', { full: true })

    const customer1List = await customer.fetchJson('/api/orders?page=1&size=10', { token: state.customer1Token })
    const serverIds = (customer1List.body?.data?.records ?? []).map((record) => String(record.id))
    const customer1Cards = await dom.cards(customer)
    ok(ctx, 'R12: customer1 订单卡与后端本人订单完全一致', serverIds.length > 0 && customer1Cards.length === serverIds.length && customer1Cards.every((card) => serverIds.includes(card.id)), `DOM ${customer1Cards.length} / 后端 ${serverIds.length}`)
    const customer1Text = await customer.bodyText()
    ok(ctx, 'R12: customer1 页面不出现 customer2 手机号或昵称', !customer1Text.includes(fixture.customer2.phone) && !customer1Text.includes('Phase13顾客二'))
    await host.closeTarget(customer2.targetId)
    customer2.closed = true
  })

  // ============ R14：390x844 顾客端响应式截图 ============
  await scenario(ctx, 'R14-responsive-390', customer, async () => {
    if (!state.orderId) throw new Error('前置场景未创建订单，跳过')
    await customer.setViewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height)
    await wait(600)
    const cards = await dom.cards(customer)
    ok(ctx, 'R14: 390x844 顾客订单页仍渲染订单卡', cards.length > 0, `${cards.length}`)
    const overflow = await customer.evaluate('({ scrollWidth: document.documentElement.scrollWidth, width: innerWidth })')
    if (overflow.scrollWidth > overflow.width + 1) note(ctx, `R14: 390x844 出现横向滚动（${overflow.scrollWidth}/${overflow.width}），不阻断证据要求`)
    await customer.screenshot('R14-customer-orders-390x844', { full: true })
    await customer.setViewport(VIEWPORT.width, VIEWPORT.height)
    await wait(300)
  })

  // ============ R13：退出登录清理定时器 ============
  await scenario(ctx, 'R13-logout-cleanup', customer, async () => {
    const requestsBefore = customer.requests.filter(isOrderListRequest).length
    const found = await customer.evaluate(`(() => {
      const candidates = Array.from(document.querySelectorAll('.cake-customer-session button, header button, button'));
      const button = candidates.find((node) => node.textContent.trim() === '退出登录');
      if (!button) return false;
      button.setAttribute('data-e2e-logout', '1');
      return true;
    })()`)
    if (!found) throw new Error('页面未找到公共「退出登录」按钮')
    await customer.click('[data-e2e-logout="1"]')
    await customer.evaluate(`document.querySelector('[data-e2e-logout="1"]')?.removeAttribute('data-e2e-logout')`)
    await customer.waitPath('/login', 20000)
    const loginReachedAt = Date.now()
    ok(ctx, 'R13: 公共退出登录后回到 /login', true)
    await wait(4200)
    const requestsAfter = customer.requests.filter((entry) => isOrderListRequest(entry) && entry.ts > loginReachedAt).length
    ctx.timings.logoutQuietWindowMs = 4200
    ok(ctx, 'R13: 退出登录后静置 4 秒无新的 GET /api/orders 请求', requestsAfter === 0, `${requestsAfter}`)
    ok(ctx, 'R13: 退出前后请求计数已记录', requestsBefore >= 1, `退出前 ${requestsBefore} 条，静默窗口内新增 ${requestsAfter} 条`)
    const cardsAfterLogout = await dom.cards(customer)
    ok(ctx, 'R13: 退出后订单数据已从页面移除', cardsAfterLogout.length === 0, `${cardsAfterLogout.length}`)
    await customer.screenshot('R13-login-after-logout', { full: true })
  })

  // ============ R14：最终异常与真实网络边界检查 ============
  await scenario(ctx, 'R14-final-error-and-network-checks', customer, async () => {
    const rejections = []
    for (const page of ctx.pages) {
      if (page.closed) continue
      try { rejections.push(...await dom.unhandledRejections(page)) } catch { /* 页面已关闭 */ }
    }
    ok(ctx, 'R14: 无未捕获 JavaScript 异常', ctx.errors.length === 0, JSON.stringify(ctx.errors.slice(0, 3)))
    ok(ctx, 'R14: 无未处理的 Promise 拒绝', rejections.length === 0, JSON.stringify(rejections.slice(0, 3)))
    ok(ctx, 'R14: 无 Vue/组件 console warning 或 error', ctx.warnings.length === 0, JSON.stringify(ctx.warnings.slice(0, 3)))
    const apiRequests = ctx.pages.flatMap((page) => page.requests.filter((entry) => pathnameOf(entry).startsWith('/api/')))
    ok(ctx, 'R14: 所有 /api 请求均经真实 Vite 代理（127.0.0.1:5173）', apiRequests.length > 0 && apiRequests.every((entry) => entry.url.startsWith(`${SITE_URL}/api/`)), `${apiRequests.length} 条 /api 请求`)
    ok(ctx, 'R14: 双端 Network 记录已采集（顾客+商家）', apiRequests.some((entry) => pathnameOf(entry).startsWith('/api/orders')) && apiRequests.some((entry) => pathnameOf(entry).startsWith('/api/merchant/orders')))
    ok(ctx, 'R14: 真实 API 模式已声明', API_MODE.includes('REAL HTTP backend') && API_MODE.includes('no mock'))
  })
}

// ---------------------------------------------------------------------------
// 证据组装与写盘。
// ---------------------------------------------------------------------------
function requirementOf(text) {
  const match = /^R(\d+)/.exec(String(text ?? '').trim())
  return match ? `R${match[1]}` : null
}

function buildCoverage(checks, failures) {
  const coverage = {}
  for (const [key, description] of REQUIRED_SCENARIOS) coverage[key] = { requirement: key, description, passedChecks: 0, failed: false }
  for (const label of checks) {
    const requirement = requirementOf(label)
    if (requirement && coverage[requirement]) coverage[requirement].passedChecks += 1
  }
  for (const failure of failures) {
    const requirement = requirementOf(failure.label)
    if (requirement && coverage[requirement]) coverage[requirement].failed = true
  }
  return coverage
}

function sanitizeWriteBody(entry) {
  const pathname = pathnameOf(entry)
  // 认证请求体（含密码）绝不进入证据；其余写请求只保留业务状态字段。
  if (pathname.startsWith('/api/auth/')) return null
  try {
    const body = entry.postData ? JSON.parse(entry.postData) : null
    if (!body || typeof body !== 'object') return null
    const allowed = {}
    for (const key of ['result', 'status', 'expectedStatus']) if (Object.hasOwn(body, key)) allowed[key] = body[key]
    return Object.keys(allowed).length ? allowed : null
  } catch {
    return null
  }
}

function collectApiNetwork(ctx) {
  const rows = []
  for (const page of ctx.pages) {
    for (const entry of page.requests) {
      const pathname = pathnameOf(entry)
      if (!pathname.startsWith('/api/')) continue
      rows.push({
        page: page.label,
        method: entry.method,
        url: entry.url,
        status: entry.status,
        failed: Boolean(entry.failed),
        authorized: Boolean(entry.authorized),
        ts: new Date(entry.ts).toISOString(),
      })
    }
  }
  return rows.sort((left, right) => left.ts.localeCompare(right.ts))
}

function collectWrites(ctx) {
  const rows = []
  for (const page of ctx.pages) {
    for (const entry of page.requests) {
      if (entry.method === 'GET') continue
      const pathname = pathnameOf(entry)
      if (!pathname.startsWith('/api/')) continue
      rows.push({
        page: page.label,
        method: entry.method,
        url: entry.url,
        status: entry.status,
        ts: new Date(entry.ts).toISOString(),
        body: sanitizeWriteBody(entry),
      })
    }
  }
  return rows.sort((left, right) => left.ts.localeCompare(right.ts))
}

function buildEvidence(ctx, fixture, result, startedAt, finishedAt) {
  return {
    result,
    apiMode: API_MODE,
    siteUrl: SITE_URL,
    backendUrl: BACKEND_URL,
    browser: ctx.browserVersion,
    startedAt,
    finishedAt,
    checks: ctx.checks,
    failures: ctx.failures,
    timingsMs: ctx.timings,
    screenshots: ctx.screenshots,
    network: collectApiNetwork(ctx),
    writes: collectWrites(ctx),
    errors: ctx.errors,
    warnings: ctx.warnings,
    logs: ctx.logs,
    notes: ctx.notes,
    coverage: buildCoverage(ctx.checks, ctx.failures),
    fixture: fixtureEvidence(fixture, ctx.state),
    environment: {
      viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
      mobileViewport: `${MOBILE_VIEWPORT.width}x${MOBILE_VIEWPORT.height}`,
      realBrowser: ctx.browserVersion,
      fixtureTransport: fixture.transport || null,
      fixtureDatabase: fixture.database || null,
      visibilitySimulation: 'document.visibilityState/document.hidden 由页面上下文 Object.defineProperty 覆盖并派发 visibilitychange（DOM 模拟，非操作系统切窗）',
      devServerReloadGuard: '拦截 Vite vite-ping WebSocket / SharedWorker，避免 dev server 自动 reload 清空仅存内存的登录会话（只影响开发服务器重连，不影响业务请求）',
      cacheDisabledViaCDP: true,
      pollingIntervalMs: 3000,
    },
  }
}

async function runBrowser(definition, fixture) {
  const startedAt = isoNow()
  const ctx = {
    browserName: definition.name,
    browserLabel: definition.label,
    browserVersion: null,
    outputDir: EVIDENCE_DIR,
    pages: [],
    checks: [],
    failures: [],
    errors: [],
    warnings: [],
    logs: [],
    notes: [],
    screenshots: [],
    timings: {},
    interactions: [],
    state: {},
  }
  let host = null
  try {
    host = await BrowserHost.start(definition.executable, definition.name)
    ctx.browserVersion = host.version?.Browser ?? null
    if (!ctx.browserVersion) throw new Error('无法通过 /json/version 读取浏览器版本')
    console.log(`[phase13][${definition.name}] 浏览器 ${ctx.browserVersion}，开始真实双端联调`)
    await runBrowserScenarios(ctx, host, definition, fixture)
  } catch (error) {
    ctx.failures.push({ label: 'browser-infrastructure', reason: String(error?.stack || error) })
    console.error(`[phase13][${definition.name}] 基础设施失败：${firstLine(error?.message || error)}`)
  } finally {
    for (const page of ctx.pages) {
      if (page.closed) continue
      try { await page.close() } catch { /* 忽略 */ }
    }
    if (host) {
      try { await host.close() } catch { /* 忽略 */ }
    }
  }
  const finishedAt = isoNow()
  const result = ctx.failures.length ? 'FAIL' : 'PASS'
  const evidencePath = path.join(EVIDENCE_DIR, `${definition.name}-checks.json`)
  const evidence = buildEvidence(ctx, fixture, result, startedAt, finishedAt)
  await fs.writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`)
  const summary = {
    browser: definition.name,
    browserType: definition.label,
    browserVersion: ctx.browserVersion,
    result,
    checks: ctx.checks.length,
    failedChecks: ctx.failures.length,
    screenshots: ctx.screenshots.length,
    timingsMs: ctx.timings,
    failures: ctx.failures.map((failure) => ({ label: failure.label, reason: firstLine(failure.reason) })),
    evidencePath,
  }
  console.log(JSON.stringify(summary, null, 2))
  return summary
}

// ---------------------------------------------------------------------------
// 入口。
// ---------------------------------------------------------------------------
async function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(`[phase13] FATAL ${error.message}`)
    process.exitCode = 1
    return
  }
  if (options.help) {
    printUsage()
    return
  }
  const definitions = BROWSER_DEFINITIONS.filter((browser) => options.browsers.includes(browser.name))
  let fixture = null
  try {
    fixture = await loadFixture({ required: !options.dryRun })
  } catch (error) {
    console.error(`[phase13] FATAL ${error.message}`)
    process.exitCode = 1
    return
  }

  if (options.dryRun) {
    console.log(JSON.stringify({
      mode: 'dry-run',
      script: SCRIPT_FILE,
      repoRoot: REPO_ROOT,
      siteUrl: SITE_URL,
      backendUrl: BACKEND_URL,
      fixturePath: FIXTURE_PATH,
      evidenceDir: EVIDENCE_DIR,
      fixture: fixture
        ? {
          loaded: true,
          merchantId: fixture.merchant.merchantId,
          merchantName: fixture.merchant.merchantName,
          productId: fixture.productId,
          expiredOrderIdCount: fixture.expiredOrderIds.length,
          phoneSuffixes: {
            customer1: phoneSuffix(fixture.customer1.phone),
            customer2: phoneSuffix(fixture.customer2.phone),
            merchant: phoneSuffix(fixture.merchant.phone),
          },
        }
        : { loaded: false, note: 'fixture.json 尚未生成；真实运行前必须由 Lead 提供' },
      browsers: definitions.map((browser) => ({ name: browser.name, label: browser.label, executable: browser.executable, expiredIndex: browser.expiredIndex })),
      scenarios: REQUIRED_SCENARIOS.map(([key, description]) => ({ key, description })),
      note: 'dry-run 只做静态自检，不启动浏览器、不校验服务可达性；真实运行前请确认 Vite 5173 与后端 8080 已由 Lead 启动。',
    }, null, 2))
    return
  }

  try {
    const preflightNotes = await preflight(fixture, definitions)
    for (const entry of preflightNotes) console.warn(`[phase13] WARN preflight: ${entry.detail}`)
    await fs.mkdir(EVIDENCE_DIR, { recursive: true })
  } catch (error) {
    console.error(`[phase13] FATAL ${error.message}`)
    process.exitCode = 1
    return
  }

  console.log(`[phase13] 前置检查通过：真实 Vite 前端 ${SITE_URL}、真实后端 ${BACKEND_URL}、fixture 已读取`)
  console.log(`[phase13] 证据输出目录：${EVIDENCE_DIR}`)
  const results = []
  for (const definition of definitions) {
    try {
      results.push(await runBrowser(definition, fixture))
    } catch (error) {
      console.error(`[phase13][${definition.name}] 运行失败：${firstLine(error?.message || error)}`)
      results.push({ browser: definition.name, result: 'FAIL', failedChecks: 1, error: String(error?.stack || error) })
    }
  }
  const failed = results.filter((item) => item.result !== 'PASS')
  console.log(JSON.stringify({
    overallResult: failed.length ? 'FAIL' : 'PASS',
    apiMode: API_MODE,
    browsers: results,
    evidenceDir: EVIDENCE_DIR,
  }, null, 2))
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  console.error(`[phase13] FATAL ${error?.stack || error}`)
  process.exitCode = 1
})


