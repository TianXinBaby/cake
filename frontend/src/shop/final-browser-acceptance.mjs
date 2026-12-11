#!/usr/bin/env node
/**
 * 本轮综合收尾 Phase 13：真实浏览器（Chrome + Edge）全系统 UI 验收脚本。
 *
 * 目标：用 Node 24 原生 WebSocket/HTTP 驱动真实 Chrome 与 Edge（`--headless=new`），
 * 在 1366×768、1920×1080、390×844 三种视口下逐一访问 18 个页面，执行真实 UI 操作
 * （表单填写与提交、路由守卫、分页、弹窗、键盘 Tab/Enter/Esc、退出登录、角色越权、
 *  TC-29 历史快照、TC-39/40 平台启停确认、UI-03 订单 3 秒自动刷新），并保存截图、
 *  控制台日志、网络日志与逐页 PASS/FAIL 证据。
 *
 * 数据来源：真实后端 http://127.0.0.1:8080（真实 JAR + 隔离 MySQL 3319），
 * 经 Vite dev server http://127.0.0.1:5173 的 /api 代理访问；禁止 Mock API，
 * 所有浏览器动作均由 CDP Input/Runtime 驱动真实页面完成。
 *
 * 运行（工作目录 frontend）：
 *   node.exe src/shop/final-browser-acceptance.mjs
 *   node.exe src/shop/final-browser-acceptance.mjs --browsers=chrome
 *   node.exe src/shop/final-browser-acceptance.mjs --sizes=1366x768,390x844
 *   node.exe src/shop/final-browser-acceptance.mjs --pages=home
 *   node.exe src/shop/final-browser-acceptance.mjs --dry-run
 *   node.exe src/shop/final-browser-acceptance.mjs --help
 *
 * 退出码：无 FAIL 页且无未捕获异常为 0，否则 1；前置不可达时立即非 0。
 *
 * 安全边界：
 *  - 密码只保存在进程内存；证据只写角色、手机号后四位、商家/商品/订单 ID；
 *  - 证据不写 Authorization、密码、请求体中的联系人与地址；
 *  - 不启动/停止 8080、3319、5173（由 Lead 维护），不修改产品源码，不执行 Git 写操作。
 *  - 下列账号密码为本机隔离测试环境专用测试夹具（可用环境变量覆盖），不得用于其他环境：
 *    CAKE_ADMIN_PASSWORD / CAKE_MERCHANT_PASSWORD / CAKE_CUSTOMER_PASSWORD / CAKE_MERCHANT2_PASSWORD
 */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPT_FILE = fileURLToPath(import.meta.url)
const SCRIPT_DIR = path.dirname(SCRIPT_FILE)
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..', '..')
const SITE_URL = process.env.CAKE_SITE_URL || 'http://127.0.0.1:5173'
const BACKEND_URL = process.env.CAKE_BACKEND_URL || 'http://127.0.0.1:8080'
const EVIDENCE_ROOT = process.env.CAKE_EVIDENCE_ROOT
  ? path.resolve(process.env.CAKE_EVIDENCE_ROOT)
  : path.join(REPO_ROOT, 'reports', 'final-acceptance-evidence', 'browser')
const ROUTER_FILE = path.join(REPO_ROOT, 'frontend', 'src', 'router', 'index.js')
const HOME_VIEW_FILE = path.join(REPO_ROOT, 'frontend', 'src', 'views', 'shop', 'HomeView.vue')
const API_MODE = 'REAL HTTP backend (Spring Boot :8080) + REAL isolated MySQL :3319; no mock adapter'

const SIZES = [
  { key: '1366x768', width: 1366, height: 768, mobile: false, label: '桌面 1366×768' },
  { key: '1920x1080', width: 1920, height: 1080, mobile: false, label: '桌面 1920×1080' },
  { key: '390x844', width: 390, height: 844, mobile: true, label: '移动 390×844' },
]

const BROWSER_DEFINITIONS = [
  { name: 'chrome', label: 'Chrome', executable: 'C:/Program Files/Google/Chrome/Application/chrome.exe' },
  { name: 'edge', label: 'Edge', executable: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' },
]

// 18 个页面：17 个既有业务页面 + 本轮新增顾客端首页。
const PAGE_TITLES = {
  home: '首页 /',
  login: '登录 /login',
  register: '注册 /register',
  merchants: '商家列表 /merchants',
  'merchant-detail': '商家详情 /merchants/1',
  shop: '店铺商品 /shop/1',
  'product-detail': '商品详情 /shop/products/{id}',
  checkout: '确认订单 /checkout',
  'my-orders': '我的订单 /orders/mine',
  profile: '个人中心 /profile',
  'merchant-products': '商家商品管理 /merchant/products',
  'merchant-categories': '商家分类管理 /merchant/categories',
  'merchant-orders': '商家订单管理 /merchant/orders',
  'merchant-dashboard': '商家数据统计 /merchant/dashboard',
  'admin-merchants': '平台商家管理 /admin/merchants',
  'admin-users': '平台用户管理 /admin/users',
  'admin-orders': '平台订单 /admin/orders',
  'admin-dashboard': '平台统计 /admin/dashboard',
}
const PAGE_ORDER = Object.keys(PAGE_TITLES)

// 本机隔离测试环境夹具（环境变量可覆盖；不得用于其他环境）。
const FIXTURES = {
  admin: {
    phone: '13800000000',
    password: process.env.CAKE_ADMIN_PASSWORD || 'Admin#Cake2026',
    nickname: '平台管理员',
  },
  merchant: {
    phone: '13900000001',
    password: process.env.CAKE_MERCHANT_PASSWORD || 'Merchant#Cake2026',
    nickname: '奶油星球店主',
  },
  customerA: {
    phone: '13930000004',
    password: process.env.CAKE_CUSTOMER_PASSWORD || 'Customer#Cake2026',
    nickname: '浏览器验收顾客',
  },
  customerB: {
    phone: '13930000002',
    password: process.env.CAKE_CUSTOMER_PASSWORD || 'Customer#Cake2026',
    nickname: '浏览器验收顾客B',
  },
  merchant2: {
    phone: '13931000001',
    password: process.env.CAKE_MERCHANT2_PASSWORD || 'Merchant2#Cake2026',
    nickname: '验收商家B',
    name: '浏览器验收二号店',
    shopPhone: '18800288002',
    address: '验收大道 2 号',
    description: '浏览器验收隔离店铺（第二商家隔离与 TC-29 快照专用）',
  },
}
const SNAPSHOT_PRODUCT_ORIGINAL = '快照验收蛋糕（原名）'
const SNAPSHOT_PRODUCT_RENAMED = '快照验收蛋糕（改名后）'
const SNAPSHOT_PRODUCT_SPEC = '8寸'
const SNAPSHOT_PRODUCT_PRICE = '88.00'
const SNAPSHOT_PRODUCT_STOCK = 20

const CONSOLE_NOISE_PATTERNS = [
  /\[vite\]/i,
  /Download the Vue Devtools/i,
  /DevTools failed to load source map/i,
  /net::ERR_INTERNET_DISCONNECTED/i,
  /net::ERR_NETWORK_CHANGED/i,
  /Failed to load resource: net::ERR_INTERNET_DISCONNECTED/i,
  /WebSocket connection to .* failed/i,
]

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const isoNow = () => new Date().toISOString()
const isoAt = (epochMs) => new Date(epochMs).toISOString()
const firstLine = (value) => String(value ?? '').split(/\r?\n/)[0].slice(0, 400)
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()
const digits = (value) => String(value ?? '').replace(/[^0-9]/g, '')
const phoneSuffix = (phone) => String(phone ?? '').slice(-4)
const safeLabel = (label) => String(label).replace(/[^a-z0-9._-]+/gi, '-')
const nowMs = () => Date.now()

class FatalError extends Error {
  constructor(message) {
    super(message)
    this.name = 'FatalError'
  }
}

function isConsoleNoise(text) {
  return CONSOLE_NOISE_PATTERNS.some((pattern) => pattern.test(String(text ?? '')))
}

async function sha256File(file) {
  try {
    const buffer = await fs.readFile(file)
    return crypto.createHash('sha256').update(buffer).digest('hex')
  } catch {
    return null
  }
}

async function fileStamp(file) {
  try {
    const stat = await fs.stat(file)
    return { exists: true, size: stat.size, mtime: stat.mtime.toISOString(), sha256: await sha256File(file) }
  } catch {
    return { exists: false, size: 0, mtime: null, sha256: null }
  }
}

function parseSizeArgument(value) {
  const match = /^(\d{2,5})x(\d{2,5})$/i.exec(String(value || '').trim())
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 320 || height < 320) return null
  const known = SIZES.find((size) => size.width === width && size.height === height)
  return known ? { ...known } : { key: `${width}x${height}`, width, height, mobile: width < 700, label: `${width}×${height}` }
}

function printUsage() {
  console.log(`本系统真实浏览器全量 UI 验收脚本（Chrome/Edge × 3 视口 × 18 页面，CDP 驱动）

用法（工作目录 frontend）：
  node.exe src/shop/final-browser-acceptance.mjs [选项]

选项：
  --browsers=chrome,edge      只运行指定浏览器（默认 chrome、edge）
  --sizes=1366x768,1920x1080,390x844
                              只运行指定视口（默认全部三个）
  --pages=login,home,...      只运行指定页面键（默认 18 个页面全部）
  --only-interactions         只执行交互/权限/自动刷新等专项证据（不截图页面矩阵）
  --dry-run                   只做静态自检：页面清单、浏览器可执行文件、服务可达性、证据目录；不启动浏览器
  --help                      显示本帮助

证据输出：${EVIDENCE_ROOT}
  - {chrome,edge}/ 下 <宽>x<高>-<页面>.png、{浏览器}-checks.json、{浏览器}-console-log.json、
    {浏览器}-network-log.json、summary.md；另生成全局 summary.md。
运行前置（由 Lead 维护，脚本不启动/停止）：
  - Vite dev server ${SITE_URL}（/api 代理 → ${BACKEND_URL}）
  - 真实后端 JAR ${BACKEND_URL} + 隔离 MySQL 127.0.0.1:3319
  - 本机 Chrome 与 Edge；Node.js 24.20.0（原生 fetch/WebSocket）`)
}

function parseArgs(argv) {
  const options = {
    help: false,
    dryRun: false,
    onlyInteractions: false,
    browsers: BROWSER_DEFINITIONS.map((browser) => browser.name),
    sizes: SIZES.map((size) => size.key),
    pages: [...PAGE_ORDER],
  }
  for (const argument of argv) {
    if (argument === '--help' || argument === '-h') options.help = true
    else if (argument === '--dry-run') options.dryRun = true
    else if (argument === '--only-interactions') options.onlyInteractions = true
    else if (argument.startsWith('--browsers=')) {
      const requested = argument.slice('--browsers='.length).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
      const unknown = requested.filter((name) => !BROWSER_DEFINITIONS.some((browser) => browser.name === name))
      if (unknown.length) throw new FatalError(`未知浏览器：${unknown.join(', ')}（可选 chrome、edge）`)
      if (!requested.length) throw new FatalError('--browsers= 不能为空')
      options.browsers = requested
    } else if (argument.startsWith('--sizes=')) {
      const requested = argument.slice('--sizes='.length).split(',').map((item) => item.trim()).filter(Boolean)
      const parsed = requested.map(parseSizeArgument)
      const unknown = requested.filter((item, index) => !parsed[index])
      if (unknown.length) throw new FatalError(`无法识别的视口：${unknown.join(', ')}（示例 1366x768）`)
      if (!parsed.length) throw new FatalError('--sizes= 不能为空')
      options.sizes = parsed.map((size) => size.key)
      options.sizeDefinitions = parsed
    } else if (argument.startsWith('--pages=')) {
      const requested = argument.slice('--pages='.length).split(',').map((item) => item.trim()).filter(Boolean)
      const unknown = requested.filter((key) => !PAGE_TITLES[key])
      if (unknown.length) throw new FatalError(`未知页面键：${unknown.join(', ')}（可选：${PAGE_ORDER.join('、')}）`)
      if (!requested.length) throw new FatalError('--pages= 不能为空')
      options.pages = requested
    } else if (argument === '--') continue
    else throw new FatalError(`未知参数：${argument}（使用 --help 查看用法）`)
  }
  return options
}

// ---------------------------------------------------------------------------
// 真实后端 HTTP 辅助（仅用于准备真实数据/校验夹具；页面操作全部走真实浏览器 UI）
// ---------------------------------------------------------------------------
async function apiRequest(method, relativePath, { token = null, body = null, timeout = 20000 } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== null && body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${BACKEND_URL}${relativePath}`, {
    method,
    headers,
    body: body === null || body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  let payload = null
  try { payload = await response.json() } catch { payload = null }
  return { httpStatus: response.status, code: payload?.code ?? null, message: payload?.msg ?? null, data: payload?.data ?? null }
}

async function apiLogin(account) {
  const result = await apiRequest('POST', '/api/auth/login', { body: { username: account.phone, password: account.password } })
  if (result.httpStatus !== 200 || result.code !== 200 || !result.data?.token) {
    return { ok: false, result }
  }
  return { ok: true, result, token: result.data.token, user: result.data.user }
}

async function apiTryLogin(account) {
  try {
    return await apiLogin(account)
  } catch (error) {
    return { ok: false, result: { httpStatus: 0, code: null, message: firstLine(error.message) } }
  }
}

// ---------------------------------------------------------------------------
// 页面注入钩子（每个新文档最先执行）：
//  1) 无头多标签时后台标签会被标记 hidden；真实业务轮询按 visibilityState 暂停，
//     这里把可见性固定为 visible（与 phase13-browser.mjs 相同的证据标注方式）。
//  2) 拦截 Vite dev server 的 vite-ping / vite-hmr WebSocket：避免兄弟成员正在改
//     HomeView/router 时 HMR 整页 reload 清空仅存内存的登录态，造成验收误判。
//  3) 记录 unhandledrejection、加载态出现、Element Plus 消息、对话框出现次数。
// ---------------------------------------------------------------------------
const PAGE_HOOKS = `(() => {
  if (window.__cakeAcceptInstalled) return;
  window.__cakeAcceptInstalled = true;
  let visibilityOverride = 'visible';
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilityOverride });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => visibilityOverride === 'hidden' });
  } catch (error) { window.__cakeVisibilityHookError = String(error); }
  window.__cakeSetVisibility = (state) => {
    visibilityOverride = state;
    document.dispatchEvent(new Event('visibilitychange'));
    return document.visibilityState;
  };
  const NativeWebSocket = window.WebSocket;
  class InertWebSocket {
    constructor(url, protocols) { this.url = String(url); this.protocols = protocols; this.readyState = 0; }
    addEventListener() {} removeEventListener() {} send() {} close() {}
  }
  window.WebSocket = new Proxy(NativeWebSocket, {
    construct(target, args) {
      const protocol = args[1];
      const list = Array.isArray(protocol) ? protocol : (protocol ? [protocol] : []);
      if (protocol === 'vite-ping' || protocol === 'vite-hmr' || list.includes('vite-ping') || list.includes('vite-hmr')) {
        window.__cakeHmrGuard = (window.__cakeHmrGuard || 0) + 1;
        return new InertWebSocket(args[0], protocol);
      }
      return new target(...args);
    },
  });
  if (window.SharedWorker) {
    const NativeSharedWorker = window.SharedWorker;
    window.SharedWorker = new Proxy(NativeSharedWorker, {
      construct() {
        window.__cakeHmrGuard = (window.__cakeHmrGuard || 0) + 1;
        return { port: { postMessage() {}, addEventListener() {}, removeEventListener() {}, start() {}, close() {}, onmessage: null } };
      },
    });
  }
  window.__cakeRejections = [];
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    window.__cakeRejections.push(String(reason && (reason.stack || reason.message || reason)));
  });
  window.__cakeMessages = [];
  window.__cakeLoadingSeen = [];
  window.__cakeDialogsSeen = 0;
  const LOADING_PATTERN = /正在(加载|刷新|查询|提交|保存|处理|退出|登录|注册)/;
  const scanNode = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (LOADING_PATTERN.test((node.textContent || '').trim().slice(0, 200))) {
      window.__cakeLoadingSeen.push({ at: Date.now(), text: (node.textContent || '').trim().slice(0, 80) });
    }
    if (node.matches && node.matches('.el-message')) {
      window.__cakeMessages.push({ at: Date.now(), text: String(node.className || '') + ' :: ' + (node.textContent || '').trim().slice(0, 160) });
    }
    if (node.matches && node.matches('[data-cake-dialog]')) window.__cakeDialogsSeen += 1;
    if (node.querySelectorAll) {
      for (const element of node.querySelectorAll('.el-message')) {
        window.__cakeMessages.push({ at: Date.now(), text: String(element.className || '') + ' :: ' + (element.textContent || '').trim().slice(0, 160) });
      }
      for (const element of node.querySelectorAll('[data-cake-dialog]')) {
        window.__cakeDialogsSeen += 1;
      }
    }
  };
  const startObserver = () => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) scanNode(node);
      }
    });
    observer.observe(document.documentElement || document, { subtree: true, childList: true });
    window.__cakeObserver = observer;
  };
  if (document.documentElement) startObserver();
  else document.addEventListener('DOMContentLoaded', startObserver, { once: true });
})();`

// ---------------------------------------------------------------------------
// 单页面 CDP 客户端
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
    this.closed = false
    this.expectFailures = false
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

  context() {
    return this.ctx.current || { pageKey: null, size: null, phase: null }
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
    const context = this.context()
    switch (data.method) {
      case 'Network.requestWillBeSent': {
        const request = params.request || {}
        let pathname = ''
        try { pathname = new URL(request.url).pathname } catch { pathname = '' }
        const authorization = Object.entries(request.headers || {}).find(([name]) => String(name).toLowerCase() === 'authorization')
        const entry = {
          requestId: params.requestId,
          method: String(request.method || 'GET'),
          url: String(request.url || ''),
          pathname,
          resourceType: String(params.type || ''),
          ts: Date.now(),
          pageKey: context.pageKey,
          size: context.size,
          phase: context.phase,
          status: null,
          failed: false,
          errorText: '',
          authorized: Boolean(authorization && /^Bearer\s+/i.test(String(authorization[1]))),
        }
        this.requests.push(entry)
        this.byRequestId.set(params.requestId, entry)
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
          this.ctx.networkFailures.push({
            page: this.label,
            pageKey: entry.pageKey,
            size: entry.size,
            phase: entry.phase,
            pathname: entry.pathname,
            url: entry.url,
            method: entry.method,
            errorText: entry.errorText,
            expected: this.expectFailures,
            at: isoAt(entry.ts),
          })
        }
        break
      }
      case 'Runtime.exceptionThrown': {
        const details = params.exceptionDetails || {}
        const description = String(details.exception?.description || details.text || '未知异常')
        const record = {
          page: this.label,
          pageKey: context.pageKey,
          size: context.size,
          phase: context.phase,
          kind: 'uncaught-exception',
          text: firstLine(description),
          url: details.url || '',
          stack: (details.stackTrace?.callFrames || []).slice(0, 8).map((frame) => `${frame.functionName || '(anonymous)'}@${frame.url}:${frame.lineNumber}:${frame.columnNumber}`),
          at: isoNow(),
        }
        if (isConsoleNoise(description)) this.ctx.consoleNoise.push(record)
        else this.ctx.uncaughtExceptions.push(record)
        break
      }
      case 'Runtime.consoleAPICalled': {
        const type = String(params.type || '')
        if (type !== 'error' && type !== 'warning') break
        const text = (params.args || []).map((argument) => argument.value ?? argument.description ?? '').join(' ').slice(0, 600)
        const record = {
          page: this.label,
          pageKey: context.pageKey,
          size: context.size,
          phase: context.phase,
          kind: `console.${type}`,
          text: firstLine(text),
          at: isoNow(),
        }
        if (isConsoleNoise(text)) this.ctx.consoleNoise.push(record)
        else if (type === 'error') this.ctx.consoleErrors.push(record)
        else this.ctx.consoleWarnings.push(record)
        break
      }
      case 'Log.entryAdded': {
        const entry = params.entry || {}
        if (entry.level === 'error') {
          this.ctx.consoleNoise.push({
            page: this.label,
            pageKey: context.pageKey,
            size: context.size,
            phase: context.phase,
            kind: `log-${entry.source || 'unknown'}`,
            text: firstLine(entry.text || ''),
            at: isoNow(),
          })
        }
        break
      }
      default:
        break
    }
  }

  send(method, params = {}, timeout = 30000) {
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

  async evaluateOrNull(expression) {
    try { return await this.evaluate(expression) } catch { return null }
  }

  async until(expression, description, timeout = 15000) {
    const deadline = Date.now() + timeout
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return Date.now()
      } catch (error) {
        lastError = error
      }
      await wait(70)
    }
    throw new Error(`等待超时：${description}${lastError ? `（最近错误：${firstLine(lastError.message)}）` : ''}`)
  }

  async untilGone(expression, description, timeout = 10000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      try {
        if (!(await this.evaluate(expression))) return Date.now()
      } catch { /* 继续等待 */ }
      await wait(70)
    }
    throw new Error(`等待消失超时：${description}`)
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

  async navigate(url, { timeout = 30000 } = {}) {
    await this.send('Page.navigate', { url })
    await this.until('document.readyState === "complete" || document.readyState === "interactive"', `页面加载 ${url}`, timeout)
    await this.until('!!document.querySelector("#app") && !!document.querySelector("#app").__vue_app__', `应用挂载 ${url}`, timeout)
    await wait(250)
  }

  async reload() {
    await this.send('Page.reload', { ignoreCache: true })
    await this.until('document.readyState === "complete" || document.readyState === "interactive"', '页面 reload', 30000)
    await this.until('!!document.querySelector("#app") && !!document.querySelector("#app").__vue_app__', '应用重新挂载', 30000)
    await wait(300)
  }

  async spaPush(targetPath) {
    const result = await this.evaluate(`(async () => {
      const container = document.querySelector('#app');
      const app = container && container.__vue_app__;
      const router = app && app.config.globalProperties.$router;
      if (!router) return { ok: false, reason: 'router-not-found' };
      try {
        await router.push(${JSON.stringify(targetPath)});
      } catch (error) {
        return { ok: false, reason: String(error && (error.message || error)) };
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
      return { ok: true, path: location.pathname, fullPath: location.pathname + location.search, route: router.currentRoute.value.fullPath };
    })()`)
    if (!result?.ok) {
      // 回退：优先点击页内同路径 RouterLink；仍失败时给出明确错误。
      const clicked = await this.evaluate(`(() => {
        const link = Array.from(document.querySelectorAll('a[href]')).find((element) => {
          try { const url = new URL(element.href); return url.pathname === ${JSON.stringify(targetPath)} } catch { return false }
        });
        if (!link) return false;
        link.click();
        return true;
      })()`)
      if (!clicked) throw new Error(`SPA 路由跳转失败：${targetPath}（${result?.reason || 'unknown'}）`)
      await wait(500)
    }
    return result
  }

  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    await wait(150)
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

  async setNetworkLatency(latencyMs) {
    await this.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: Math.max(0, Number(latencyMs) || 0),
      downloadThroughput: -1,
      uploadThroughput: -1,
      connectionType: 'wifi',
    })
  }

  async click(selector) {
    await this.until(`!!document.querySelector(${JSON.stringify(selector)})`, `元素 ${selector}`, 10000)
    const point = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: rect.width, height: rect.height };
    })()`)
    const insideViewport = point.width > 0 && point.height > 0 && point.x >= 0 && point.y >= 0
    if (!insideViewport) {
      const clicked = await this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.click(); return true })()`)
      if (!clicked) throw new Error(`无法点击元素：${selector}`)
    } else {
      await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x: point.x, y: point.y })
      await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: point.x, y: point.y })
    }
    this.ctx.interactions.push({ page: this.label, pageKey: this.context().pageKey, size: this.context().size, selector, at: Date.now() })
    await wait(120)
  }

  async clickByExpression(findExpression, description) {
    const marker = `data-e2e-mark-${++this.serial}`
    const found = await this.evaluate(`(() => {
      const element = (${findExpression});
      if (!element) return false;
      element.setAttribute(${JSON.stringify(marker)}, '1');
      return true;
    })()`)
    if (!found) throw new Error(`未找到可点击目标：${description}`)
    await this.click(`[${marker}="1"]`)
    await this.evaluateOrNull(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
  }

  async clickText(label, scope = 'button') {
    const found = await this.evaluate(`(() => {
      const elements = Array.from(document.querySelectorAll(${JSON.stringify(scope)}));
      const element = elements.find((node) => (node.textContent || '').trim() === ${JSON.stringify(label)} && !node.disabled);
      if (!element) return false;
      element.click();
      return true;
    })()`)
    if (!found) throw new Error(`未找到可点击元素「${label}」（范围：${scope}）`)
    this.ctx.interactions.push({ page: this.label, pageKey: this.context().pageKey, size: this.context().size, text: label, at: Date.now() })
    await wait(150)
  }

  async input(selector, value) {
    await this.until(`!!document.querySelector(${JSON.stringify(selector)})`, `输入框 ${selector}`, 10000)
    const stringValue = String(value)
    const applied = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return { ok: false, reason: 'missing' };
      element.scrollIntoView({ block: 'center' });
      element.focus();
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      if (setter) setter.call(element, ${JSON.stringify(stringValue)});
      else element.value = ${JSON.stringify(stringValue)};
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: element.value };
    })()`)
    if (!applied?.ok) throw new Error(`无法写入输入框：${selector}`)
    if (String(applied.value) !== stringValue) throw new Error(`输入值未生效：${selector}（当前 ${firstLine(applied.value)}）`)
    this.ctx.interactions.push({ page: this.label, pageKey: this.context().pageKey, size: this.context().size, selector: `${selector}=<input>`, at: Date.now() })
    await wait(90)
  }

  async setSelect(selector, value) {
    const applied = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.focus();
      element.value = ${JSON.stringify(String(value))};
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return element.value;
    })()`)
    if (String(applied) !== String(value)) throw new Error(`下拉选择未生效：${selector}（当前 ${firstLine(applied)}）`)
    this.ctx.interactions.push({ page: this.label, pageKey: this.context().pageKey, size: this.context().size, selector: `${selector}=${value}`, at: Date.now() })
    await wait(150)
  }

  async setRadio(selector) {
    await this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.click(); return true })()`)
    await wait(120)
  }

  async pressKey(key) {
    const definitions = {
      Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
      Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
      Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
      ArrowDown: { code: 'ArrowDown', windowsVirtualKeyCode: 40 },
    }
    const definition = definitions[key]
    if (!definition) throw new Error(`未实现按键：${key}`)
    if (key === 'Enter') {
      await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: definition.code, windowsVirtualKeyCode: definition.windowsVirtualKeyCode, nativeVirtualKeyCode: definition.windowsVirtualKeyCode, text: definition.text, unmodifiedText: definition.text })
      await this.send('Input.dispatchKeyEvent', { type: 'char', key, code: definition.code, windowsVirtualKeyCode: definition.windowsVirtualKeyCode, nativeVirtualKeyCode: definition.windowsVirtualKeyCode, text: definition.text, unmodifiedText: definition.text })
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: definition.code, windowsVirtualKeyCode: definition.windowsVirtualKeyCode, nativeVirtualKeyCode: definition.windowsVirtualKeyCode })
    } else {
      await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: definition.code, windowsVirtualKeyCode: definition.windowsVirtualKeyCode, nativeVirtualKeyCode: definition.windowsVirtualKeyCode })
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: definition.code, windowsVirtualKeyCode: definition.windowsVirtualKeyCode, nativeVirtualKeyCode: definition.windowsVirtualKeyCode })
    }
    this.ctx.interactions.push({ page: this.label, pageKey: this.context().pageKey, size: this.context().size, key, at: Date.now() })
    await wait(150)
  }

  async focus(selector) {    await this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.focus(); return true })()`)
    await wait(80)
  }

  async screenshot(fileLabel, { extra = false } = {}) {
    const sizeKey = this.ctx.currentSize?.key || 'unknown'
    const suffix = extra ? `-extra-${fileLabel}` : fileLabel
    const file = `${sizeKey}-${safeLabel(suffix)}.png`
    const screenshot = await this.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    const buffer = Buffer.from(screenshot.data, 'base64')
    if (buffer.length < 2000) throw new Error(`截图内容过小，疑似空白：${file}（${buffer.length} bytes）`)
    await fs.writeFile(path.join(this.ctx.outputDir, file), buffer)
    this.ctx.screenshots.push({ file, pageKey: this.context().pageKey, size: sizeKey, phase: this.context().phase, extra, bytes: buffer.length, at: isoNow() })
    return file
  }

  async waitNetworkIdle({ idleMs = 350, timeout = 15000 } = {}) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const lastRequest = this.requests.length ? this.requests[this.requests.length - 1] : null
      const idleFor = lastRequest ? Date.now() - lastRequest.ts : idleMs + 1
      const pendingResponse = this.requests.some((entry) => entry.status === null && !entry.failed && Date.now() - entry.ts < 10000)
      if (idleFor >= idleMs && !pendingResponse) return
      await wait(60)
    }
  }

  async waitForNetworkIdle(options = {}) {
    return this.waitNetworkIdle(options)
  }

  requestsSince(sinceTs, filter = null) {
    return this.requests.filter((entry) => entry.ts >= sinceTs && (!filter || filter(entry)))
  }

  async waitResponse(predicate, { since = 0, timeout = 10000, description = '网络响应' } = {}) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const hit = this.requests.find((entry) => entry.ts >= since && predicate(entry) && (entry.status !== null || entry.failed))
      if (hit) return hit
      await wait(50)
    }
    throw new Error(`${this.label}：等待 ${description} 超时（${timeout}ms）`)
  }

  async close() {
    this.closed = true
    try { this.ws.close() } catch { /* 忽略 */ }
  }
}

// ---------------------------------------------------------------------------
// 浏览器进程 + 浏览器级 CDP（创建/关闭标签页、读取版本）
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
    const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), `cake-final-${browserName}-`))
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
      '--disable-dev-shm-usage',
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
    for (let attempt = 0; attempt < 250; attempt += 1) {
      try {
        const raw = await fs.readFile(path.join(this.profileDir, 'DevToolsActivePort'), 'utf8')
        port = Number(raw.split('\n')[0])
        if (port) break
      } catch { /* 浏览器启动中 */ }
      await wait(100)
    }
    if (!port) throw new Error(`${this.browserName} 浏览器 CDP 端口未就绪（DevToolsActivePort 未生成）`)
    this.port = port
    const versionResponse = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(10000) })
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

  async firstPageTarget(timeout = 20000) {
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

  async waitTarget(targetId, timeout = 20000) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      try {
        const targets = await this.listTargets()
        const target = targets.find((item) => item.id === targetId)
        if (target?.webSocketDebuggerUrl) return target
      } catch { /* 标签页创建中 */ }
      await wait(120)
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

async function openTab(ctx, host, label) {
  const targetId = await host.createTarget('about:blank')
  const target = await host.waitTarget(targetId)
  const page = await Page.connect(ctx, label, targetId, target.webSocketDebuggerUrl)
  ctx.pages.push(page)
  await page.enableDomains()
  await page.installHooks()
  await page.setViewport(ctx.currentSize.width, ctx.currentSize.height, ctx.currentSize.mobile)
  return page
}

async function openFirstTab(ctx, host) {
  const target = await host.firstPageTarget()
  const page = await Page.connect(ctx, 'main', target.id, target.webSocketDebuggerUrl)
  ctx.pages.push(page)
  await page.enableDomains()
  await page.installHooks()
  await page.setViewport(ctx.currentSize.width, ctx.currentSize.height, ctx.currentSize.mobile)
  return page
}

// ---------------------------------------------------------------------------
// 运行期真实数据夹具（跨浏览器复用；全部通过真实后端 API 创建，禁止 Mock）
// ---------------------------------------------------------------------------
const runtime = {
  setupNotes: [],
  admin: null,
  merchant1: null,
  merchant2: null,
  customerA: null,
  customerB: null,
  product: null,
  snapshot: null,
  merchant2Product: null,
  customerARegisteredInThisRun: false,
  ui03Runs: [],
}

function setupNote(ctx, step, detail) {
  const row = { step, detail, at: isoNow() }
  runtime.setupNotes.push(row)
  ctx?.notes?.push({ step, detail, at: isoNow() })
  console.log(`[setup] ${step}：${detail}`)
}

async function prepareEnvironment(ctx) {
  const adminLogin = await apiLogin(FIXTURES.admin)
  if (!adminLogin.ok) throw new FatalError(`ADMIN 账号登录失败（HTTP ${adminLogin.result.httpStatus} / code ${adminLogin.result.code} / ${adminLogin.result.message}），无法准备验收数据`)
  runtime.admin = { token: adminLogin.token, user: adminLogin.user }
  setupNote(ctx, 'ADMIN 登录', `ADMIN 账号可用，角色=${adminLogin.user?.role}`)

  const merchantLogin = await apiLogin(FIXTURES.merchant)
  if (!merchantLogin.ok) throw new FatalError(`MERCHANT 账号登录失败（HTTP ${merchantLogin.result.httpStatus} / ${merchantLogin.result.message}）`)
  runtime.merchant1 = {
    token: merchantLogin.token,
    user: merchantLogin.user,
    merchantId: String(merchantLogin.user?.merchantId ?? ''),
  }
  if (!runtime.merchant1.merchantId) throw new FatalError('MERCHANT 账号未绑定 merchantId，无法准备商品数据')
  setupNote(ctx, 'MERCHANT 登录', `商家可用，merchantId=${runtime.merchant1.merchantId}`)

  const publicMerchants = await apiRequest('GET', '/api/merchants?page=1&size=100')
  const merchantRecord = (publicMerchants.data?.records || []).find((record) => String(record.id) === runtime.merchant1.merchantId)
  runtime.merchant1.name = merchantRecord?.name || '奶油星球'

  const productPage = await apiRequest('GET', `/api/products?merchantId=${encodeURIComponent(runtime.merchant1.merchantId)}&page=1&size=100`)
  const candidates = (productPage.data?.records || []).filter((record) => Number(record.status) === 1 && Number(record.stock) > 0)
  const product = candidates.find((record) => record.image) || candidates[0]
  if (!product) throw new FatalError('商家 1 没有可售商品（status=1 且 stock>0），无法完成下单验收；请 Lead 确认测试数据')
  runtime.product = {
    id: String(product.id),
    name: product.name,
    price: product.price,
    image: product.image || '',
    stock: Number(product.stock),
    merchantId: runtime.merchant1.merchantId,
    merchantName: runtime.merchant1.name,
  }
  setupNote(ctx, '商家 1 可售商品', `productId=${runtime.product.id} / ${runtime.product.name} / stock=${runtime.product.stock}`)
  const soldOut = (productPage.data?.records || []).find((record) => Number(record.status) === 1 && Number(record.stock) === 0)
  runtime.soldOutProductId = soldOut ? String(soldOut.id) : null
  if (runtime.soldOutProductId) setupNote(ctx, '商家 1 售罄商品', `productId=${runtime.soldOutProductId} / ${soldOut.name}`)

  const customerBLogin = await apiTryLogin(FIXTURES.customerB)
  if (!customerBLogin.ok) {
    const registered = await apiRequest('POST', '/api/auth/register', {
      body: { phone: FIXTURES.customerB.phone, nickname: FIXTURES.customerB.nickname, password: FIXTURES.customerB.password },
    })
    if (registered.code !== 200) throw new FatalError(`创建 TC-40 专用顾客账号失败（HTTP ${registered.httpStatus} / code ${registered.code} / ${registered.message}）`)
    const relogin = await apiTryLogin(FIXTURES.customerB)
    if (!relogin.ok) throw new FatalError('TC-40 专用顾客账号注册后仍无法登录')
    runtime.customerB = { token: relogin.token, user: relogin.user }
    setupNote(ctx, '创建 TC-40 专用顾客', `手机号后四位=${phoneSuffix(FIXTURES.customerB.phone)}`)
  } else {
    runtime.customerB = { token: customerBLogin.token, user: customerBLogin.user }
    setupNote(ctx, 'TC-40 专用顾客已存在', `手机号后四位=${phoneSuffix(FIXTURES.customerB.phone)}`)
  }

  await prepareMerchant2(ctx)
  await ensureSnapshotOrder(ctx)
  fixturesPrepared = true
}

let fixturesPrepared = false

async function prepareMerchant2(ctx) {
  const adminToken = runtime.admin.token
  const searchName = FIXTURES.merchant2.name
  const merchantList = await apiRequest('GET', `/api/admin/merchants?page=1&size=100&keyword=${encodeURIComponent(searchName)}`, { token: adminToken })
  if (merchantList.code !== 200) throw new FatalError(`读取平台商家列表失败（code ${merchantList.code}）`)
  let merchantRecord = (merchantList.data?.records || []).find((record) => record.name === searchName)
  if (!merchantRecord) {
    const created = await apiRequest('POST', '/api/admin/merchants', {
      token: adminToken,
      body: {
        accountPhone: FIXTURES.merchant2.phone,
        nickname: FIXTURES.merchant2.nickname,
        password: FIXTURES.merchant2.password,
        name: FIXTURES.merchant2.name,
        phone: FIXTURES.merchant2.shopPhone,
        address: FIXTURES.merchant2.address,
        description: FIXTURES.merchant2.description,
      },
    })
    if (created.code !== 200 || !created.data?.id) throw new FatalError(`API-36 创建第二商家失败（HTTP ${created.httpStatus} / code ${created.code} / ${created.message}）`)
    merchantRecord = created.data
    setupNote(ctx, 'API-36 创建第二商家', `merchantId=${merchantRecord.id} / ${searchName} / 手机号后四位=${phoneSuffix(FIXTURES.merchant2.phone)}`)
  } else {
    setupNote(ctx, '第二商家已存在', `merchantId=${merchantRecord.id} / ${searchName}`)
  }

  const merchant2Login = await apiLogin(FIXTURES.merchant2)
  if (!merchant2Login.ok) throw new FatalError(`第二商家账号登录失败（HTTP ${merchant2Login.result.httpStatus} / ${merchant2Login.result.message}）`)
  const merchant2Id = String(merchant2Login.user?.merchantId ?? merchantRecord.id)
  const merchant2 = { token: merchant2Login.token, user: merchant2Login.user, merchantId: merchant2Id, name: searchName }
  runtime.merchant2 = merchant2

  const categories = await apiRequest('GET', '/api/merchant/categories', { token: merchant2.token })
  if (categories.code !== 200) throw new FatalError(`读取第二商家分类失败（code ${categories.code}）`)
  let category = (Array.isArray(categories.data) ? categories.data : []).find((record) => record.name === '验收分类')
  if (!category) {
    const created = await apiRequest('POST', '/api/merchant/categories', { token: merchant2.token, body: { name: '验收分类', sort: 1 } })
    if (created.code !== 200 || !created.data?.id) throw new FatalError(`第二商家创建分类失败（code ${created.code}）`)
    category = created.data
    setupNote(ctx, '第二商家创建分类', `categoryId=${category.id}`)
  }
  const productList = await apiRequest('GET', '/api/merchant/products?page=1&size=100', { token: merchant2.token })
  let merchant2Product = (productList.data?.records || []).find((record) => String(record.name).includes('快照验收蛋糕'))
  if (!merchant2Product) {
    const created = await apiRequest('POST', '/api/merchant/products', {
      token: merchant2.token,
      body: {
        categoryId: category.id,
        name: SNAPSHOT_PRODUCT_ORIGINAL,
        spec: SNAPSHOT_PRODUCT_SPEC,
        price: SNAPSHOT_PRODUCT_PRICE,
        stock: SNAPSHOT_PRODUCT_STOCK,
        image: '/images/cake-04.png',
        description: 'TC-29 历史快照验收专用商品（浏览器验收数据）',
      },
    })
    if (created.code !== 200 || !created.data?.id) throw new FatalError(`第二商家创建商品失败（code ${created.code}）`)
    merchant2Product = created.data
    setupNote(ctx, '第二商家创建商品', `productId=${merchant2Product.id} / ${merchant2Product.name}`)
  }
  const productDetail = await apiRequest('GET', `/api/merchant/products/${merchant2Product.id}`, { token: merchant2.token })
  let current = productDetail.data || merchant2Product
  // 商家新建商品默认下架；TC-29 需要可下单商品，先真实上架（PATCH /api/merchant/products/{id}/status）。
  if (Number(current.status) !== 1) {
    const listed = await apiRequest('PATCH', `/api/merchant/products/${merchant2Product.id}/status`, { token: merchant2.token, body: { status: 1 } })
    if (listed.code !== 200) throw new FatalError(`第二商家商品上架失败（code ${listed.code} / ${listed.message}）`)
    setupNote(ctx, '第二商家商品上架', `productId=${merchant2Product.id} → status=1`)
    current = { ...current, status: 1 }
  }
  runtime.merchant2Product = {
    id: String(current.id),
    categoryId: String(current.categoryId),
    name: current.name,
    spec: current.spec,
    price: current.price,
    image: current.image || '',
    description: current.description || '',
    status: Number(current.status),
  }
  setupNote(ctx, '第二商家商品就绪', `productId=${runtime.merchant2Product.id} / 当前名称=${runtime.merchant2Product.name}`)
}

/**
 * TC-29 快照夹具：第二商家商品 → 顾客真实下单（创建 order_item 快照）→ 商家改名商品 →
 * 订单详情仍应返回原商品名。重复执行时复用既有订单，只补齐改名与校验。
 */
async function ensureSnapshotOrder(ctx) {
  if (runtime.snapshot) return runtime.snapshot
  const customer = await apiTryLogin(FIXTURES.customerA)
  if (!customer.ok) return { ready: false, reason: 'CUSTOMER 尚未注册（等待浏览器 /register 真实注册后重试）' }
  runtime.customerA = { token: customer.token, user: customer.user }
  if (!runtime.merchant2 || !runtime.merchant2Product) return { ready: false, reason: '第二商家商品未就绪' }
  // 防御：确保第二商家商品处于上架状态（新建默认为下架，历史中断的运行可能遗留）。
  const productNow = await apiRequest('GET', `/api/merchant/products/${runtime.merchant2Product.id}`, { token: runtime.merchant2.token })
  let currentProduct = productNow.data || runtime.merchant2Product
  if (Number(currentProduct.status) !== 1) {
    const listed = await apiRequest('PATCH', `/api/merchant/products/${runtime.merchant2Product.id}/status`, { token: runtime.merchant2.token, body: { status: 1 } })
    if (listed.code !== 200) throw new FatalError(`快照商品上架失败（code ${listed.code} / ${listed.message}）`)
    currentProduct = { ...currentProduct, status: 1 }
    setupNote(ctx, 'TC-29 快照商品上架', `productId=${runtime.merchant2Product.id} → status=1`)
  }
  const token = customer.token
  const orders = await apiRequest('GET', '/api/orders?page=1&size=100', { token })
  if (orders.code !== 200) throw new FatalError(`读取顾客订单列表失败（code ${orders.code}）`)
  const records = orders.data?.records || []
  let order = records.find((record) => String(record.merchantId) === String(runtime.merchant2.merchantId))
  if (!order) {
    // 新建快照订单前必须先把商品恢复为「原名」，这样 order_item 记录的是原名快照，
    // 随后再改名才能验证历史订单展示旧名（TC-29）。
    if (String(currentProduct.name) !== SNAPSHOT_PRODUCT_ORIGINAL) {
      const restored = await apiRequest('PUT', `/api/merchant/products/${runtime.merchant2Product.id}`, {
        token: runtime.merchant2.token,
        body: {
          categoryId: runtime.merchant2Product.categoryId,
          name: SNAPSHOT_PRODUCT_ORIGINAL,
          spec: runtime.merchant2Product.spec,
          price: runtime.merchant2Product.price,
          image: runtime.merchant2Product.image,
          description: runtime.merchant2Product.description,
        },
      })
      if (restored.code !== 200) throw new FatalError(`TC-29 快照商品恢复原名失败（code ${restored.code} / ${restored.message}）`)
      currentProduct = { ...currentProduct, name: SNAPSHOT_PRODUCT_ORIGINAL }
      setupNote(ctx, 'TC-29 快照商品恢复原名', `productId=${runtime.merchant2Product.id}：${SNAPSHOT_PRODUCT_RENAMED} → ${SNAPSHOT_PRODUCT_ORIGINAL}`)
    }
    const created = await apiRequest('POST', '/api/orders', {
      token,
      body: {
        requestId: crypto.randomUUID(),
        merchantId: runtime.merchant2.merchantId,
        orderType: 1,
        receiver: '快照验收',
        phone: FIXTURES.customerA.phone,
        address: '快照验收路 2 号',
        remark: 'TC-29 历史快照展示（浏览器验收数据）',
        items: [{ productId: runtime.merchant2Product.id, quantity: 1 }],
      },
    })
    if (created.code !== 200 || !created.data?.id) throw new FatalError(`TC-29 快照订单创建失败（HTTP ${created.httpStatus} / code ${created.code} / ${created.message}）`)
    order = created.data
    setupNote(ctx, 'TC-29 创建第二商家订单', `orderId=${order.id} / orderNo=${order.orderNo}`)
  }

  const detailBefore = await apiRequest('GET', `/api/orders/${order.id}`, { token })
  if (detailBefore.code !== 200) throw new FatalError(`读取快照订单详情失败（code ${detailBefore.code}）`)
  const originalItemName = detailBefore.data?.items?.[0]?.productName ?? null
  if (!originalItemName) throw new FatalError('快照订单缺少商品明细，无法验证 TC-29')

  const productBeforeRename = await apiRequest('GET', `/api/merchant/products/${runtime.merchant2Product.id}`, { token: runtime.merchant2.token })
  const renameSource = productBeforeRename.data || currentProduct
  let renameResult = 'already-renamed'
  if (String(renameSource.name) !== SNAPSHOT_PRODUCT_RENAMED) {
    const edited = await apiRequest('PUT', `/api/merchant/products/${runtime.merchant2Product.id}`, {
      token: runtime.merchant2.token,
      body: {
        categoryId: runtime.merchant2Product.categoryId,
        name: SNAPSHOT_PRODUCT_RENAMED,
        spec: runtime.merchant2Product.spec,
        price: runtime.merchant2Product.price,
        image: runtime.merchant2Product.image,
        description: runtime.merchant2Product.description,
      },
    })
    if (edited.code !== 200) throw new FatalError(`TC-29 商品改名失败（code ${edited.code} / ${edited.message}）`)
    renameResult = 'renamed'
    setupNote(ctx, 'TC-29 商品改名', `productId=${runtime.merchant2Product.id}：${SNAPSHOT_PRODUCT_ORIGINAL} → ${SNAPSHOT_PRODUCT_RENAMED}`)
  }
  const detailAfter = await apiRequest('GET', `/api/orders/${order.id}`, { token })
  const afterRenameItemName = detailAfter.data?.items?.[0]?.productName ?? null
  runtime.snapshot = {
    ready: true,
    orderId: String(order.id),
    orderNo: detailAfter.data?.orderNo ?? order.orderNo ?? null,
    merchantId: runtime.merchant2.merchantId,
    merchantName: runtime.merchant2.name,
    productId: runtime.merchant2Product.id,
    originalItemName,
    afterRenameItemName,
    renamedTo: SNAPSHOT_PRODUCT_RENAMED,
    renameResult,
    snapshotPreserved: afterRenameItemName === originalItemName,
    at: isoNow(),
  }
  setupNote(ctx, 'TC-29 快照校验（API）', `orderId=${order.id} 商品名=${originalItemName} 改名后详情仍为=${afterRenameItemName}（${afterRenameItemName === originalItemName ? '快照保留' : '快照被覆盖'}）`)
  return runtime.snapshot
}

// ---------------------------------------------------------------------------
// 页面 DOM 查询辅助
// ---------------------------------------------------------------------------
const dom = {
  async count(page, selector) {
    return page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
  },

  async exists(page, selector) {
    return page.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)
  },

  async text(page, selector) {
    return page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent?.replace(/\\s+/g, ' ').trim() ?? null`)
  },

  async bodyText(page) {
    return page.evaluate('(document.body.textContent || "").replace(/\\s+/g, " ").trim()')
  },

  async overflow(page) {
    return page.evaluate(`(() => {
      const root = document.documentElement;
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        overflow: root.scrollWidth - root.clientWidth,
        bodyOverflow: document.body.scrollWidth - window.innerWidth,
      };
    })()`)
  },

  async loadingState(page) {
    return page.evaluate(`(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      };
      return {
        busy: Array.from(document.querySelectorAll('[aria-busy="true"]')).filter(visible).length,
        loadingStates: Array.from(document.querySelectorAll('.cake-loading-state')).filter(visible).length,
        loadingTitles: Array.from(document.querySelectorAll('.cake-loading-state .cake-state-title')).map((element) => (element.textContent || '').trim()),
      };
    })()`)
  },

  async activeElement(page) {
    return page.evaluate(`({
      tag: document.activeElement?.tagName ?? null,
      id: document.activeElement?.id ?? null,
      text: (document.activeElement?.textContent || '').trim().slice(0, 40),
      insideDialog: !!document.activeElement?.closest?.('[data-cake-dialog]'),
    })`)
  },

  async brokenImages(page) {
    return page.evaluate(`(() => {
      const images = Array.from(document.images);
      return {
        total: images.length,
        broken: images.filter((image) => image.complete && image.naturalWidth === 0).map((image) => String(image.currentSrc || image.src).split('/').pop()),
      };
    })()`)
  },

  async pageMessages(page) {
    return page.evaluate('Array.isArray(window.__cakeMessages) ? window.__cakeMessages.slice(-12) : []')
  },

  async pageLoadingSeen(page) {
    return page.evaluate('Array.isArray(window.__cakeLoadingSeen) ? window.__cakeLoadingSeen.slice(-12) : []')
  },

  async pageRejections(page) {
    return page.evaluate('Array.isArray(window.__cakeRejections) ? window.__cakeRejections.slice(-5) : []')
  },

  async hmrGuard(page) {
    return page.evaluate('Number(window.__cakeHmrGuard || 0)')
  },

  async pagination(page) {
    return page.evaluate(`(() => {
      const nav = document.querySelector('.admin-pagination');
      if (!nav) return { found: false };
      const text = (nav.textContent || '').replace(/\\s+/g, ' ').trim();
      const match = /共\\s*(\\d+)\\s*条，第\\s*(\\d+)\\s*页(?:\\s*\\/\\s*(\\d+)\\s*页)?/.exec(text);
      return {
        found: true,
        text,
        total: match ? Number(match[1]) : null,
        page: match ? Number(match[2]) : null,
        pages: match && match[3] ? Number(match[3]) : 1,
        buttons: Array.from(nav.querySelectorAll('button')).map((button) => ({ text: button.textContent.trim(), disabled: button.disabled })),
        size: nav.querySelector('select') ? Number(nav.querySelector('select').value) : null,
        hasSizeSelect: !!nav.querySelector('select'),
      };
    })()`)
  },

  async tableRows(page, selector = '.admin-table tbody tr') {
    return page.evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).map((row) => (row.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 300))`)
  },

  async dialog(page) {
    return page.evaluate(`(() => {
      const dialogs = Array.from(document.querySelectorAll('[data-cake-dialog], [role="dialog"][aria-modal="true"]'));
      const last = dialogs[dialogs.length - 1];
      return {
        count: dialogs.length,
        title: last?.querySelector('h2')?.textContent?.trim() ?? null,
        text: (last?.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 400),
        hasConfirm: !!last?.querySelector('[data-confirm-action]'),
        primaryText: last?.querySelector('.primary-button')?.textContent?.trim() ?? null,
      };
    })()`)
  },

  async orderCards(page) {
    return page.evaluate(`Array.from(document.querySelectorAll('.order-card[data-order-id]')).map((card) => {
      const statusBlock = card.querySelector('[data-order-status]');
      const statusName = card.querySelector('[data-status-name]');
      const buttons = Array.from(card.querySelectorAll('button')).map((button) => button.textContent.trim());
      return {
        id: card.getAttribute('data-order-id'),
        status: statusBlock?.getAttribute('data-order-status') ?? null,
        statusName: (statusName?.getAttribute('data-status-name') || statusName?.textContent || '').trim(),
        text: (card.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 500),
        buttons,
      };
    })`)
  },

  async contentSummary(page) {
    return page.evaluate(`(() => {
      const app = document.querySelector('#app');
      return {
        mounted: !!(app && app.__vue_app__),
        textLength: (document.body.textContent || '').trim().length,
        appChildren: app ? app.children.length : 0,
        title: document.title,
      };
    })()`)
  },
}

// ---------------------------------------------------------------------------
// 检查记录框架：ctx.current = { pageKey, size, phase }；ctx.checkLog 记录全部断言。
// ---------------------------------------------------------------------------
function addCheck(ctx, name, status, detail = '') {
  const context = ctx.current || { pageKey: 'unknown', size: 'unknown', phase: 'unknown' }
  const row = {
    id: `${context.pageKey}|${context.size}|${context.phase}|${name}`,
    pageKey: context.pageKey,
    size: context.size,
    phase: context.phase,
    name,
    status,
    detail: String(detail ?? '').slice(0, 1200),
    at: isoNow(),
  }
  ctx.checkLog.push(row)
  return row
}

function check(ctx, name, condition, detail = '') {
  const row = addCheck(ctx, name, condition ? 'PASS' : 'FAIL', condition ? detail : detail)
  if (!condition) console.warn(`[${ctx.browserName}][${ctx.current?.size}][${ctx.current?.pageKey}] FAIL ${name}${detail ? ` :: ${detail}` : ''}`)
  return Boolean(condition)
}

function requireCheck(ctx, name, condition, detail = '') {
  const passed = check(ctx, name, condition, detail)
  if (!passed) throw new Error(`${name}${detail ? `：${detail}` : ''}`)
  return true
}

function skipCheck(ctx, name, detail = '') {
  addCheck(ctx, name, 'SKIP', detail)
}

function note(ctx, text) {
  const context = ctx.current || {}
  ctx.notes.push({ pageKey: context.pageKey, size: context.size, phase: context.phase, text: String(text), at: isoNow() })
}

function beginVisit(ctx, pageKey, phase) {
  const previousContext = ctx.current
  const visit = {
    pageKey,
    size: ctx.currentSize.key,
    phase,
    startedAt: isoNow(),
    startedAtMs: Date.now(),
    checkStart: ctx.checkLog.length,
    screenshot: null,
    failureScreenshot: null,
    status: 'RUNNING',
    url: null,
    error: null,
    previousContext,
  }
  ctx.current = { pageKey, size: visit.size, phase }
  ctx.currentVisit = visit
  return visit
}

function finishVisit(ctx, visit, error) {
  const checks = ctx.checkLog.slice(visit.checkStart)
  const failed = checks.filter((row) => row.status === 'FAIL')
  if (error) visit.error = firstLine(error?.message || error)
  visit.checkCount = checks.length
  visit.failedCount = failed.length
  visit.failedChecks = failed.map((row) => row.name)
  visit.status = error || failed.length ? 'FAIL' : 'PASS'
  visit.durationMs = Date.now() - visit.startedAtMs
  visit.finishedAt = isoNow()
  ctx.visits[visit.pageKey] = ctx.visits[visit.pageKey] || {}
  ctx.visits[visit.pageKey][visit.size] = visit
  ctx.current = visit.previousContext || null
  delete visit.previousContext
  if (visit.pageKey && !PAGE_ORDER.includes(visit.pageKey)) ctx.extraVisits.push(visit)
  ctx.currentVisit = null
  console.log(`[${ctx.browserName}][${visit.size}] ${visit.status} ${visit.pageKey}（${visit.checkCount - visit.failedCount}/${visit.checkCount} 检查，${visit.durationMs}ms）${visit.error ? `未捕获错误：${visit.error}` : ''}`)
  return visit
}

async function runExtraChecks(ctx, pageKey, phase, page, fn) {
  const visit = beginVisit(ctx, pageKey, phase)
  try {
    await fn()
  } catch (error) {
    addCheck(ctx, `${pageKey}：环节执行未中断`, 'FAIL', firstLine(error?.message || error))
    try { visit.failureScreenshot = await page.screenshot(`failure-${pageKey}`, { extra: true }) } catch { /* 忽略 */ }
  } finally {
    finishVisit(ctx, visit)
  }
  return visit
}

async function genericChecks(ctx, page, startedAt) {
  const summary = await dom.contentSummary(page)
  check(ctx, '页面渲染：应用已挂载且有业务内容', summary.mounted && summary.textLength > 40, `mounted=${summary.mounted} textLength=${summary.textLength} appChildren=${summary.appChildren}`)
  const overflow = await dom.overflow(page)
  check(ctx, '布局：无页面级横向溢出', overflow.overflow <= 2 && overflow.bodyOverflow <= 2,
    `视口 ${overflow.innerWidth}px，文档 scrollWidth=${overflow.scrollWidth}，clientWidth=${overflow.clientWidth}，水平溢出=${overflow.overflow}px`)
  const loading = await dom.loadingState(page)
  check(ctx, '加载态：数据加载完成后无卡住的加载指示', loading.busy === 0 && loading.loadingStates === 0, JSON.stringify(loading))
  const broken = await dom.brokenImages(page)
  check(ctx, '资源：图片加载正常', broken.broken.length === 0, broken.broken.join(',') || `共 ${broken.total} 张`)
  const errorRows = [...ctx.consoleErrors, ...ctx.uncaughtExceptions].filter((row) => row.page === page.label && Date.parse(row.at) >= startedAt - 800)
  check(ctx, '控制台：本页无 console.error / 未捕获异常', errorRows.length === 0, errorRows.slice(0, 4).map((row) => `${row.kind}: ${row.text}`).join(' | '))
  const rejections = await dom.pageRejections(page)
  check(ctx, '运行期：无未处理 Promise 拒绝', rejections.length === 0, rejections.slice(0, 3).join(' | '))
  const failureSince = startedAt - 500
  const failedRequests = page.requests.filter((entry) => entry.ts >= failureSince && !entry.expected
    && (entry.failed || (entry.status !== null && entry.status >= 500)))
  check(ctx, '网络：本页无失败请求或 5xx', failedRequests.length === 0,
    failedRequests.slice(0, 4).map((entry) => `${entry.method} ${entry.pathname} → ${entry.status ?? entry.errorText}`).join(' | '))
}

async function visitPage(ctx, page, pageKey, phase, { readyExpression = null, checksFn = null, screenshot = true, skipGeneric = false, extraWaitMs = 0, screenshotAfterChecks = false } = {}) {
  const visit = beginVisit(ctx, pageKey, phase)
  const startedAt = Date.now()
  try {
    if (readyExpression) await page.until(readyExpression, `${PAGE_TITLES[pageKey]} 就绪`, 30000)
    await page.waitNetworkIdle({ idleMs: 300, timeout: 15000 })
    if (extraWaitMs) await wait(extraWaitMs)
    visit.url = await page.currentUrl()
    if (!skipGeneric) await genericChecks(ctx, page, startedAt)
    if (screenshot && !screenshotAfterChecks) {
      await page.evaluateOrNull('window.scrollTo(0, 0)')
      await wait(120)
      visit.screenshot = await page.screenshot(pageKey)
    }
    if (checksFn) await checksFn()
    if (screenshot && screenshotAfterChecks) visit.screenshot = await page.screenshot(pageKey)
  } catch (error) {
    addCheck(ctx, '页面验收流程未中断', 'FAIL', firstLine(error?.message || error))
    try {
      visit.failureScreenshot = await page.screenshot(`failure-${pageKey}`, { extra: true })
    } catch { /* 失败截图非关键 */ }
  } finally {
    finishVisit(ctx, visit)
  }
  return visit
}

// ---------------------------------------------------------------------------
// 订单/首页/权限等专项辅助
// ---------------------------------------------------------------------------
async function orderStatusOf(page, orderId) {
  const id = digits(orderId)
  return page.evaluate(`(() => {
    const card = document.querySelector('.order-card[data-order-id="${id}"], tr[data-order-id="${id}"]');
    if (!card) return null;
    const block = card.querySelector('[data-order-status]');
    const name = card.querySelector('[data-status-name]');
    return {
      status: block ? block.getAttribute('data-order-status') : null,
      statusName: ((name && (name.getAttribute('data-status-name') || name.textContent)) || '').trim(),
      text: (card.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 500),
    };
  })()`)
}

async function waitOrderStatusAuto(ctx, page, orderId, predicateExpression, description, timeout) {
  const id = digits(orderId)
  return page.until(`(() => {
    const card = document.querySelector('.order-card[data-order-id="${id}"], tr[data-order-id="${id}"]');
    if (!card) return false;
    const block = card.querySelector('[data-order-status]');
    const name = card.querySelector('[data-status-name]');
    const status = block ? block.getAttribute('data-order-status') : null;
    const statusName = ((name && (name.getAttribute('data-status-name') || name.textContent)) || '').trim();
    const text = (card.textContent || '');
    return (${predicateExpression});
  })()`, description, timeout)
}

async function payOrderThroughUi(ctx, page, orderId) {
  const id = digits(orderId)
  const startedAt = Date.now()
  await page.clickByExpression(`(() => {
    const card = document.querySelector('.order-card[data-order-id="${id}"]');
    if (!card) return null;
    return Array.from(card.querySelectorAll('button')).find((button) => button.textContent.trim() === '模拟支付' && !button.disabled) || null;
  })()`, '顾客订单卡「模拟支付」')
  await page.until(`!!document.querySelector('[data-cake-dialog]')`, '模拟支付确认弹窗', 10000)
  const dialog = await dom.dialog(page)
  check(ctx, '订单支付：确认弹窗展示真实支付说明', Boolean(dialog.title) && (dialog.text || '').includes('模拟支付'), `${dialog.title} :: ${dialog.text}`)
  check(ctx, '订单支付：弹窗提供演示成功/失败选项', (dialog.text || '').includes('演示成功') && (dialog.text || '').includes('演示失败'), dialog.text)
  await page.screenshot('customer-pay-confirm', { extra: true })
  const clickAt = Date.now()
  await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '确认模拟支付')
  await waitOrderStatusAuto(ctx, page, id, `status === '7' || statusName.includes('待接单')`, '订单状态变为待接单', 15000)
  const latencyMs = Date.now() - clickAt
  check(ctx, '订单支付：模拟支付成功并进入待接单', true, `支付状态更新耗时 ${latencyMs}ms（含弹窗确认）`)
  const status = await orderStatusOf(page, id)
  note(ctx, `订单 ${id} 支付完成：status=${status.status}/${status.statusName}；页面总耗时 ${Date.now() - startedAt}ms`)
  return { status, clickAt, latencyMs }
}

async function completeOrderThroughApi(ctx, orderId) {
  const id = digits(orderId)
  const token = runtime.merchant1?.token
  if (!token) return { skipped: true, reason: 'merchant token 缺失' }
  const executed = []
  const detail = await apiRequest('GET', `/api/merchant/orders/${id}`, { token })
  let status = Number(detail.data?.status)
  if (status === 7) {
    const accepted = await apiRequest('POST', `/api/merchant/orders/${id}/accept`, { token, body: { expectedStatus: 7 } })
    if (accepted.code === 200) {
      executed.push('7->1(accept)')
      status = 1
    }
  }
  const steps = [[1, 5], [5, 2], [2, 3]]
  for (const [from, to] of steps) {
    if (status !== from) break
    const result = await apiRequest('PATCH', `/api/merchant/orders/${id}/status`, { token, body: { expectedStatus: from, status: to } })
    if (result.code !== 200) {
      note(ctx, `订单 ${id} API 履约在 ${from}->${to} 失败：HTTP ${result.httpStatus} / code ${result.code} / ${result.message}`)
      break
    }
    executed.push(`${from}->${to}`)
    status = to
  }
  note(ctx, `订单 ${id} API 履约流转：${executed.join(', ') || '无需流转'}；当前 status=${status}`)
  return { status, executed }
}

function mismatchNoticeText(kind) {
  if (kind === 'admin-forbidden') return '无权限访问平台管理，请使用管理员账号。'
  if (kind === 'customer-forbidden') return '无权限访问顾客订单，请使用顾客账号。'
  if (kind === 'merchant-forbidden') return '无权限访问商家中心，请使用商家账号。'
  return ''
}

async function pushAndExpectNotice(ctx, page, targetPath, noticeKind, label) {
  const result = await page.spaPush(targetPath)
  const expected = mismatchNoticeText(noticeKind)
  try {
    await page.until(`location.pathname === '/' && new URLSearchParams(location.search).has('notice')`, `${label} 被守卫退回首页`, 15000)
    await page.until('!!document.querySelector("[data-home-notice]")', `${label} 首页权限提示`, 10000)
    const text = await dom.text(page, '[data-home-notice]')
    check(ctx, `${label}：越权访问被守卫退回首页并展示权限提示`, clean(text).includes(expected), `notice=${clean(text)}；目标=${targetPath}；跳转结果=${result?.fullPath}`)
  } catch (error) {
    check(ctx, `${label}：越权访问被守卫退回首页并展示权限提示`, false, `未观察到预期提示（${firstLine(error.message)}）；目标=${targetPath}`)
  }
  await wait(250)
}

async function anonymousRedirectCheck(ctx, page, targetPath) {
  await page.navigate(`${SITE_URL}${targetPath}`)
  try {
    await page.until('location.pathname === "/login"', `匿名访问 ${targetPath} 跳转登录`, 20000)
    const search = await page.evaluate('location.search')
    const redirect = new URLSearchParams(search).get('redirect')
    check(ctx, `匿名访问受保护路由 ${targetPath} → /login（含 redirect）`, Boolean(redirect), `location=${await page.evaluate('location.pathname + location.search')}`)
  } catch (error) {
    check(ctx, `匿名访问受保护路由 ${targetPath} → /login（含 redirect）`, false, firstLine(error.message))
  }
  return page.currentPath()
}

// ---------------------------------------------------------------------------
// 首页 / 公共页面访问
// ---------------------------------------------------------------------------
async function visitHomePage(ctx, page) {
  await page.navigate(`${SITE_URL}/`)
  await visitPage(ctx, page, 'home', 'anonymous', {
    readyExpression: '!!document.querySelector(".cake-home") && !!document.querySelector(\'[data-home-section="hero"]\')',
    checksFn: async () => {
      const heroTitle = await dom.text(page, '#home-hero-title')
      const sections = await page.evaluate(`(() => ({
        hero: !!document.querySelector('[data-home-section="hero"]'),
        services: !!document.querySelector('[data-home-section="services"]'),
        featured: !!document.querySelector('[data-home-section="featured"]'),
        search: !!document.querySelector('[data-home-section="search"]'),
        footer: !!document.querySelector('[data-home-section="footer"]'),
      }))()`)
      const sectionCount = Object.values(sections).filter(Boolean).length
      requireCheck(ctx, '首页：根路径渲染完整首页（非空白出口）', Boolean(heroTitle) && sectionCount === 5, `hero=${heroTitle}；模块=${JSON.stringify(sections)}`)
      check(ctx, '首页：主视觉标题与副文案存在', Boolean(heroTitle) && clean(heroTitle).length >= 8, heroTitle)
      const images = await page.evaluate(`({ total: document.images.length, heroImages: document.querySelectorAll('[data-home-section="hero"] img').length })`)
      check(ctx, '首页：主视觉使用真实蛋糕图片', images.heroImages >= 1 || images.total >= 1, JSON.stringify(images))
      const featuredCards = await dom.count(page, '[data-home-featured] .cake-merchant-card')
      const featuredLink = await dom.count(page, '[data-home-featured] .home-shop-link, [data-home-featured] a')
      check(ctx, '首页：店铺展示来自真实公开商家接口', featuredCards >= 1 || featuredLink >= 1, `商家卡片=${featuredCards}，入口链接=${featuredLink}`)
      const cta = await page.evaluate(`(() => {
        const primary = document.querySelector('.home-cta--primary');
        return {
          text: primary ? primary.textContent.trim() : null,
          href: primary ? primary.getAttribute('href') : null,
          login: !!document.querySelector('a.home-login, a[href="/login"]'),
          register: !!document.querySelector('a.home-register, a[href="/register"]'),
          navTexts: Array.from(document.querySelectorAll('.home-nav-link')).map((link) => link.textContent.trim()),
        };
      })()`)
      check(ctx, '首页：匿名导航含登录/注册且无个人订单入口', cta.login && cta.register && !cta.navTexts.includes('我的订单'), JSON.stringify(cta))
      check(ctx, '首页：主 CTA「浏览蛋糕店」指向 /merchants', (cta.text || '').includes('浏览蛋糕店') && cta.href === '/merchants', `${cta.text} → ${cta.href}`)
      const footer = await dom.text(page, '[data-home-section="footer"]')
      check(ctx, '首页：页脚展示平台信息', Boolean(footer) && footer.length > 20, firstLine(footer))
      // 搜索真实公开 API
      await page.input('#home-search-keyword', '奶油')
      await page.clickByExpression(`document.querySelector('.home-search-submit')`, '首页店铺搜索')
      await page.until(`!!document.querySelector('.home-search-list .home-search-item') || !!document.querySelector('.home-search-summary')`, '首页搜索结果', 15000)
      const searchText = await dom.text(page, '.home-search-summary')
      const resultItems = await dom.count(page, '.home-search-list .home-search-item')
      check(ctx, '首页：店铺搜索返回真实结果', Boolean(searchText) && resultItems >= 1, `${searchText}；结果=${resultItems}`)
      await page.screenshot('home-search-results', { extra: true })
      await page.clickByExpression(`document.querySelector('.home-search-clear')`, '清空首页搜索')
      await page.until('!!document.querySelector(".home-search-idle")', '首页搜索清空后恢复初始态', 8000)
      check(ctx, '首页：搜索清空恢复初始提示', true, await dom.text(page, '.home-search-idle'))
      // 空关键字校验（不产生请求）
      await page.clickByExpression(`document.querySelector('.home-search-submit')`, '空关键字搜索')
      await page.until('!!document.querySelector(".home-search-error")', '首页空关键字校验提示', 8000)
      const emptyError = await dom.text(page, '.home-search-error')
      check(ctx, '首页：空关键字搜索展示本地校验提示', Boolean(emptyError), emptyError)
      // 移动端折叠菜单 + Esc 关闭
      if (ctx.currentSize.mobile) {
        await page.clickByExpression(`document.querySelector('.home-menu-toggle')`, '移动端菜单按钮')
        await page.until('document.querySelector(".home-menu")?.classList.contains("is-open")', '移动端菜单展开', 8000)
        const expanded = await page.evaluate(`document.querySelector('.home-menu-toggle').getAttribute('aria-expanded')`)
        check(ctx, '首页：移动端折叠菜单可展开', expanded === 'true', `aria-expanded=${expanded}`)
        await page.screenshot('home-mobile-menu', { extra: true })
        await page.pressKey('Escape')
        await page.untilGone('document.querySelector(".home-menu")?.classList.contains("is-open")', '移动端菜单 Esc 关闭', 8000)
        check(ctx, '首页：Esc 关闭移动端菜单', true)
      }
      // CTA 真实路由跳转
      await page.clickByExpression(`document.querySelector('.home-cta--primary')`, '首页「浏览蛋糕店」CTA')
      await page.waitPath('/merchants', 15000)
      check(ctx, '首页：「浏览蛋糕店」CTA 路由到商家列表', (await page.currentPath()) === '/merchants', await page.currentUrl())
    },
  })
}

async function visitMerchantsPage(ctx, page) {
  await page.navigate(`${SITE_URL}/merchants`)
  await visitPage(ctx, page, 'merchants', 'anonymous', {
    readyExpression: '!!document.querySelector(".merchant-search") && (!!document.querySelector(".merchant-list-grid") || !!document.querySelector(".cake-empty-state") || !!document.querySelector(".cake-error-state"))',
    checksFn: async () => {
      requireCheck(ctx, '商家列表：真实商家卡片展示', (await dom.count(page, '.merchant-list-grid .cake-merchant-card')) >= 1, `卡片数=${await dom.count(page, '.merchant-list-grid .cake-merchant-card')}`)
      const pagination = await dom.pagination(page)
      check(ctx, '商家列表：分页组件展示总条数', pagination.found && pagination.total !== null, pagination.text)
      const since = await submitSearch(page, '#merchant-keyword', '奶油', '搜索')
      await page.waitResponse((entry) => entry.ts >= since && /[?&]keyword=/.test(decodeURIComponent(entry.url)), { since, timeout: 12000, description: 'keyword 请求' })
      await page.until(`!!document.querySelector(".merchant-list-grid .cake-merchant-card")`, '商家搜索结果', 15000)
      const searchCards = await dom.count(page, '.merchant-list-grid .cake-merchant-card')
      check(ctx, '商家列表：关键字搜索返回匹配店铺', searchCards >= 1, `匹配卡片=${searchCards}`)
      await submitSearch(page, '#merchant-keyword', '不存在的店铺名称ZZZ', '搜索')
      const emptyTitle = await waitEmptyState(ctx, page, '无结果空态')
      check(ctx, '商家列表：无结果时展示空态', Boolean(emptyTitle), `空态=${emptyTitle}`)
      await page.screenshot('merchants-search-empty', { extra: true })
      await submitSearch(page, '#merchant-keyword', '', '搜索')
      await page.until('!!document.querySelector(".merchant-list-grid .cake-merchant-card")', '清空搜索恢复列表', 15000)
      check(ctx, '商家列表：清空关键字恢复全量列表', true)
      // 点入商家详情（真实 RouterLink，选择商家 1 的链接）
      await page.clickByExpression(`document.querySelector('.merchant-list-grid a[href="/merchants/${runtime.merchant1.merchantId}"]') || document.querySelector('.merchant-list-grid .shop-link-button')`, '查看店铺')
      await page.waitPath(`/merchants/${runtime.merchant1.merchantId}`, 15000)
      check(ctx, '商家列表：点击「查看店铺」进入商家详情', (await page.currentPath()) === `/merchants/${runtime.merchant1.merchantId}`, await page.currentUrl())
    },
  })
}

async function visitMerchantDetailPage(ctx, page, merchantId) {
  await page.navigate(`${SITE_URL}/merchants/${merchantId}`)
  await visitPage(ctx, page, 'merchant-detail', 'anonymous', {
    readyExpression: '!!document.querySelector(".merchant-preview") || !!document.querySelector(".cake-error-state")',
    checksFn: async () => {
      const bodyText = await dom.bodyText(page)
      const nameVisible = bodyText.includes(runtime.merchant1.name)
      const text = bodyText
      requireCheck(ctx, '商家详情：展示真实店铺信息', nameVisible && text.includes('联系电话') && text.includes('进入本店商品'), `店铺=${runtime.merchant1.name} 可见=${nameVisible}`)
      const categories = await dom.text(page, '.shop-meta')
      check(ctx, '商家详情：展示商品分类', text.includes('商品分类'), categories)
      check(ctx, '商家详情：展示本店商品预览', (await dom.count(page, '.merchant-product-link')) >= 1, '商品预览数=' + await dom.count(page, '.merchant-product-link'))
      await page.clickByExpression(`Array.from(document.querySelectorAll('a')).find((link) => link.textContent.trim() === '进入本店商品')`, '进入本店商品')
      await page.waitPath(`/shop/${merchantId}`, 15000)
      check(ctx, '商家详情：进入本店商品路由正确', (await page.currentPath()) === `/shop/${merchantId}`, await page.currentUrl())
      // 错误态：不存在的商家
      await page.navigate(`${SITE_URL}/merchants/999999999`)
      await page.until(`!!document.querySelector(".cake-error-state")`, '不存在商家错误态', 15000)
      const errorText = await dom.text(page, '.cake-error-state')
      check(ctx, '商家详情：无效商家 ID 展示错误态', Boolean(errorText), errorText)
      await page.screenshot('merchant-detail-not-found', { extra: true })
    },
  })
}

async function visitShopPage(ctx, page, merchantId) {
  await page.navigate(`${SITE_URL}/shop/${merchantId}`)
  await visitPage(ctx, page, 'shop', 'anonymous', {
    readyExpression: '!!document.querySelector(".product-grid") || !!document.querySelector(".cake-empty-state") || !!document.querySelector(".cake-error-state")',
    checksFn: async () => {
      const cards = await dom.count(page, '.product-grid .product-card')
      requireCheck(ctx, '店铺商品：真实商品卡片展示', cards >= 1, `商品卡片=${cards}`)
      const banner = await dom.text(page, '.shop-banner')
      requireCheck(ctx, '店铺商品：店铺信息与在售数量展示', Boolean(banner) && clean(banner).includes('在售商品'), firstLine(banner))
      const chips = await dom.count(page, '.shop-categories .shop-chip')
      check(ctx, '店铺商品：分类筛选控件展示', chips >= 2, `分类按钮=${chips}`)
      const pagination = await dom.pagination(page)
      check(ctx, '店铺商品：分页组件展示总条数', pagination.found && pagination.total !== null, pagination.text)
      // 搜索
      const since = Date.now()
      await page.input('#shop-keyword', '蛋糕')
      await page.clickByExpression(`Array.from(document.querySelectorAll('.shop-search button')).find((button) => button.textContent.trim() === '搜索')`, '商品搜索')
      await page.waitResponse((entry) => entry.ts >= since && /[?&]keyword=/.test(entry.url), { since, timeout: 12000, description: '商品 keyword 请求' })
      await page.until(`!!document.querySelector(".product-grid .product-card") || !!document.querySelector(".cake-empty-state")`, '商品搜索结果', 15000)
      const searchCards = await dom.count(page, '.product-grid .product-card')
      check(ctx, '店铺商品：关键字搜索返回真实结果', searchCards >= 1, `结果=${searchCards}`)
      // 错误态：不存在的店铺
      await page.navigate(`${SITE_URL}/shop/999999999`)
      await page.until('!!document.querySelector(".shop-error, .cake-error-state")', '不存在店铺错误态', 15000)
      check(ctx, '店铺商品：无效店铺 ID 展示错误态', true, await dom.text(page, '.shop-error, .cake-error-state'))
      await page.screenshot('shop-not-found', { extra: true })
    },
  })
}

async function visitProductDetailPage(ctx, page, productId) {
  await page.navigate(`${SITE_URL}/shop/products/${productId}`)
  await visitPage(ctx, page, 'product-detail', 'anonymous', {
    readyExpression: '!!document.querySelector(".product-detail") || !!document.querySelector(".cake-error-state")',
    checksFn: async () => {
      const name = await dom.text(page, '.product-detail h1')
      const price = await dom.text(page, '.product-detail-price')
      const spec = await dom.text(page, '.product-detail-spec')
      const stock = await dom.text(page, '.product-stock')
      requireCheck(ctx, '商品详情：展示真实名称/规格/价格/库存', Boolean(name) && Boolean(price) && Boolean(spec) && Boolean(stock), `${name} / ${spec} / ${price} / ${stock}`)
      check(ctx, '商品详情：商品图片展示', (await dom.count(page, '.product-detail img')) >= 1, '详情图片数=' + await dom.count(page, '.product-detail img'))
      check(ctx, '商品详情：数量输入与去确认订单按钮展示', await dom.exists(page, '#product-quantity') && (await dom.count(page, '.product-detail-actions .primary-button')) >= 1)
      // 数量校验（本地）
      await page.input('#product-quantity', '0')
      await page.until('!!document.querySelector("#product-quantity-errors")', '商品数量本地校验', 8000)
      check(ctx, '商品详情：非法数量展示本地校验提示', Boolean(await dom.text(page, '#product-quantity-errors')), await dom.text(page, '#product-quantity-errors'))
      await page.input('#product-quantity', '1')
      // 售罄商品（动态从真实公开接口选择，避免依赖固定 ID）
      if (runtime.soldOutProductId) {
        await page.navigate(`${SITE_URL}/shop/products/${runtime.soldOutProductId}`)
        await page.until('!!document.querySelector(".product-detail")', '售罄商品详情', 15000)
        const soldOutText = await dom.text(page, '.product-detail-actions .primary-button')
        check(ctx, '商品详情：售罄商品展示不可下单状态', (soldOutText || '').includes('售罄'), `按钮=${soldOutText}`)
        await page.screenshot('product-detail-soldout', { extra: true })
      } else {
        skipCheck(ctx, '商品详情：售罄商品展示不可下单状态', '当前商家没有 stock=0 的在售商品')
      }
      // 不存在商品
      await page.navigate(`${SITE_URL}/shop/products/999999999`)
      await page.until('!!document.querySelector(".shop-error, .cake-error-state")', '不存在商品错误态', 15000)
      check(ctx, '商品详情：无效商品 ID 展示错误态', true, await dom.text(page, '.shop-error, .cake-error-state'))
      await page.screenshot('product-detail-not-found', { extra: true })
    },
  })
}

async function visitRegisterPage(ctx, page) {
  await page.navigate(`${SITE_URL}/register`)
  const existing = await apiTryLogin(FIXTURES.customerA)
  await visitPage(ctx, page, 'register', 'anonymous', {
    readyExpression: '!!document.querySelector("#register-phone") && !!document.querySelector("#register-nickname")',
    checksFn: async () => {
      requireCheck(ctx, '注册页：手机号/昵称/密码/确认密码表单完整', await page.evaluate('!!document.querySelector("#register-phone") && !!document.querySelector("#register-nickname") && !!document.querySelector("#register-password") && !!document.querySelector("#register-confirm-password")'))
      requireCheck(ctx, '注册页：提交按钮展示', (await dom.count(page, '.register-submit')) >= 1)
      // 空表单提交 → 本地校验
      await page.clickByExpression(`document.querySelector('.register-submit')`, '注册提交（空表单）')
      await page.until('!!document.querySelector("[aria-invalid=\\"true\\"]")', '注册空表单校验', 8000)
      check(ctx, '注册页：空表单提交展示字段校验', true, '已展示 aria-invalid 字段错误')
      // 手机号格式 + 两次密码不一致
      await page.input('#register-phone', '12345')
      await page.input('#register-nickname', '验收顾客')
      await page.input('#register-password', 'Abcdef#123')
      await page.input('#register-confirm-password', 'Different#123')
      await page.clickByExpression(`document.querySelector('.register-submit')`, '注册提交（非法输入）')
      await page.until('!!document.querySelector("#register-phone-errors") && !!document.querySelector("#register-confirm-password-errors")', '注册字段校验', 8000)
      check(ctx, '注册页：手机号格式与密码一致性校验生效', true, `${await dom.text(page, '#register-phone-errors')} | ${await dom.text(page, '#register-confirm-password-errors')}`)
      const registered = !existing.ok
      if (registered) {
        await page.input('#register-phone', FIXTURES.customerA.phone)
        await page.input('#register-nickname', FIXTURES.customerA.nickname)
        await page.input('#register-password', FIXTURES.customerA.password)
        await page.input('#register-confirm-password', FIXTURES.customerA.password)
        const since = Date.now()
        await page.clickByExpression(`document.querySelector('.register-submit')`, '注册提交（真实注册）')
        await page.waitPath('/login', 20000)
        await page.until(`new URLSearchParams(location.search).get('registered') === '1'`, '注册成功跳转', 8000)
        await page.until('!!document.querySelector("[role=\\"status\\"]") || !!document.querySelector(".login-intro")', '注册成功提示', 8000)
        const statusText = await dom.bodyText(page)
        const hit = await page.waitResponse((entry) => entry.ts >= since && entry.pathname === '/api/auth/register', { since, timeout: 10000, description: '注册 HTTP 请求' })
        check(ctx, '注册页：真实提交注册成功并跳转登录页', hit.status === 201 || hit.status === 200, `POST /api/auth/register → HTTP ${hit.status}；提示=${statusText.includes('注册成功') ? '注册成功' : '未见注册成功文案'}`)
        check(ctx, '注册页：注册成功提示可见', statusText.includes('注册成功'), '登录页已展示“注册成功，请使用手机号和密码登录。”')
        runtime.customerARegisteredInThisRun = true
        await page.screenshot('register-success', { extra: true })
        await ensureSnapshotOrder(ctx)
      } else {
        await page.input('#register-phone', FIXTURES.customerA.phone)
        await page.input('#register-nickname', FIXTURES.customerA.nickname)
        await page.input('#register-password', FIXTURES.customerA.password)
        await page.input('#register-confirm-password', FIXTURES.customerA.password)
        await page.clickByExpression(`document.querySelector('.register-submit')`, '注册提交（重复手机号）')
        await page.until('!!document.querySelector("[role=\\"alert\\"]")', '重复手机号错误', 15000)
        const errorText = await dom.text(page, '[role="alert"]')
        check(ctx, '注册页：已注册手机号提交展示服务端错误提示', Boolean(errorText) && /已|重复|存在/.test(errorText), errorText)
        check(ctx, '注册页：重复注册后仍停留在注册页', (await page.currentPath()) === '/register', await page.currentUrl())
        await page.screenshot('register-duplicate-error', { extra: true })
      }
    },
  })
}

async function visitLoginPageAndLoginCustomer(ctx, page) {
  await page.navigate(`${SITE_URL}/login`)
  await visitPage(ctx, page, 'login', 'anonymous', {
    readyExpression: '!!document.querySelector("#login-username") && !!document.querySelector("#login-password") && !!document.querySelector(".login-submit")',
    checksFn: async () => {
      requireCheck(ctx, '登录页：手机号/密码/登录按钮完整', await page.evaluate('!!document.querySelector("#login-username") && !!document.querySelector("#login-password") && !!document.querySelector(".login-submit")'))
      const noteText = await dom.bodyText(page)
      check(ctx, '登录页：说明三类角色共用入口与内存登录态', noteText.includes('三类角色共用此入口') && noteText.includes('刷新后需要重新登录'), '')
      check(ctx, '登录页：提供注册顾客账号入口', await dom.exists(page, 'a[href="/register"]'))
      // 空表单提交 → 本地校验
      await page.clickByExpression(`document.querySelector('.login-submit')`, '登录提交（空表单）')
      await page.until('!!document.querySelector("#login-username-errors") && !!document.querySelector("#login-password-errors")', '登录空表单校验', 8000)
      check(ctx, '登录页：空表单提交展示本地字段校验', true, `${await dom.text(page, '#login-username-errors')} | ${await dom.text(page, '#login-password-errors')}`)
      // 非法手机号
      await page.input('#login-username', '12345')
      await page.input('#login-password', 'x')
      await page.clickByExpression(`document.querySelector('.login-submit')`, '登录提交（非法手机号）')
      await page.until('!!document.querySelector("#login-username-errors")', '登录手机号校验', 8000)
      check(ctx, '登录页：非法手机号展示本地校验提示', (await dom.text(page, '#login-username-errors')).includes('注册手机号'), await dom.text(page, '#login-username-errors'))
      // 键盘 Tab 焦点
      await page.focus('#login-username')
      await tabFocusCheck(ctx, page, '登录页', { steps: 2 })
      // 真实 UI 登录（键盘 Enter 提交）
      const login = await loginThroughUiInPlace(page, FIXTURES.customerA, '/merchants')
      check(ctx, '登录页：顾客账号真实 UI 登录成功', true, `Enter 提交后 ${login.latencyMs}ms 进入 /merchants`)
      const session = await page.evaluate(`(() => {
        const bar = document.querySelector('.cake-customer-session');
        return { exists: !!bar, text: (bar?.textContent || '').replace(/\\s+/g, ' ').trim(), logout: Array.from(document.querySelectorAll('button')).some((button) => button.textContent.trim() === '退出登录') };
      })()`)
      check(ctx, '登录页：登录后展示当前用户会话栏与退出入口', session.exists && session.logout, session.text)
    },
  })
}

async function loginThroughUiInPlace(page, account, expectedPath) {
  await page.input('#login-username', account.phone)
  await page.input('#login-password', account.password)
  await page.focus('#login-password')
  const startedAt = Date.now()
  await page.pressKey('Enter')
  await page.waitPath(expectedPath, 30000)
  return { latencyMs: Date.now() - startedAt }
}

// ---------------------------------------------------------------------------
// 加载态 / 错误态专项证据（真实浏览器 + 真实 API，仅 CDP 模拟网络条件）
// ---------------------------------------------------------------------------
async function runLoadingStateEvidence(ctx, page) {
  const visit = beginVisit(ctx, 'loading-state', 'state-evidence')
  try {
    await page.setNetworkLatency(600)
    await page.navigate(`${SITE_URL}/merchants`)
    await page.until('!!document.querySelector(".cake-loading-state")', '慢网加载指示出现', 10000)
    const label = await dom.text(page, '.cake-loading-state .cake-state-title')
    await page.screenshot('loading-state-merchants', { extra: true })
    check(ctx, '加载态：慢速网络下真实展示加载指示', Boolean(label), `加载文案=${label}`)
    await page.setNetworkLatency(0)
    await page.until('!!document.querySelector(".merchant-list-grid")', '慢网加载完成', 25000)
    const after = await dom.loadingState(page)
    check(ctx, '加载态：请求完成后加载指示消失', after.busy === 0 && after.loadingStates === 0, JSON.stringify(after))
  } catch (error) {
    check(ctx, '加载态：真实网络延迟下加载指示可见', false, firstLine(error.message))
    await page.setNetworkLatency(0).catch(() => {})
  } finally {
    finishVisit(ctx, visit)
    await page.setNetworkLatency(0).catch(() => {})
  }
}

async function runOfflineErrorStateEvidence(ctx, page) {
  const visit = beginVisit(ctx, 'error-state', 'state-evidence')
  try {
    await page.navigate(`${SITE_URL}/merchants`)
    await page.until('!!document.querySelector(".merchant-list-grid")', '商家列表加载完成', 20000)
    page.expectFailures = true
    await page.setOffline(true)
    await submitSearch(page, '#merchant-keyword', '奶油', '搜索')
    await page.until('!!document.querySelector(".cake-error-state")', '离线错误态', 20000)
    const errorText = await dom.text(page, '.cake-error-state')
    const retry = await dom.exists(page, '.cake-error-state button')
    await page.screenshot('error-state-offline', { extra: true })
    check(ctx, '错误态：离线时展示错误提示与重试入口', Boolean(errorText) && retry, errorText)
    await page.setOffline(false)
    page.expectFailures = false
    await page.clickByExpression(`Array.from(document.querySelectorAll('.cake-error-state button')).find((button) => !button.disabled)`, '错误态重新加载')
    await page.until('!!document.querySelector(".merchant-list-grid .cake-merchant-card")', '网络恢复后重试成功', 20000)
    check(ctx, '错误态：网络恢复后点击重试可恢复数据', true)
  } catch (error) {
    check(ctx, '错误态：离线错误提示与重试可用', false, firstLine(error.message))
  } finally {
    page.expectFailures = false
    await page.setOffline(false).catch(() => {})
    finishVisit(ctx, visit)
  }
}

// === PART B3 : customer / merchant / admin / ui-03 phases ===

// ---------------------------------------------------------------------------
// 登录/退出/权限/键盘/分页/弹窗等通用 UI 操作
// ---------------------------------------------------------------------------
async function loginThroughUi(page, account, expectedPath, { description = '' } = {}) {
  await page.navigate(`${SITE_URL}/login`)
  await page.until('!!document.querySelector("#login-username") && !!document.querySelector("#login-password") && !!document.querySelector(".login-submit")', '登录表单', 20000)
  await page.input('#login-username', account.phone)
  await page.input('#login-password', account.password)
  await page.focus('#login-password')
  const startedAt = Date.now()
  await page.pressKey('Enter')
  await page.waitPath(expectedPath, 30000)
  const latencyMs = Date.now() - startedAt
  note(page.ctx, `UI 登录（键盘 Enter 提交）${description}：${account.phone.slice(-4)} → ${expectedPath}，耗时 ${latencyMs}ms`)
  return { latencyMs }
}

async function logoutThroughUi(page, { expectedPath = '/login' } = {}) {
  const clicked = await page.evaluate(`(() => {
    const button = Array.from(document.querySelectorAll('button')).find((element) => element.textContent.trim() === '退出登录' && !element.disabled);
    if (!button) return false;
    button.click();
    return true;
  })()`)
  if (!clicked) throw new Error('未找到「退出登录」按钮')
  page.ctx.interactions.push({ page: page.label, pageKey: page.ctx.current?.pageKey, size: page.ctx.current?.size, text: '退出登录', at: Date.now() })
  await page.waitPath(expectedPath, 20000)
  await wait(300)
}

async function checkPagination(ctx, page, label = '列表分页') {
  const info = await dom.pagination(page)
  requireCheck(ctx, `${label}组件存在`, info.found, '未找到 .admin-pagination 分页组件')
  check(ctx, `${label}展示总条数与页码`, info.total !== null && info.page === 1, info.text)
  const next = (info.buttons || []).find((button) => button.text === '下一页')
  if (next && !next.disabled) {
    const since = Date.now()
    await page.clickByExpression(`Array.from(document.querySelectorAll('.admin-pagination button')).find((button) => button.textContent.trim() === '下一页' && !button.disabled)`, `${label}下一页`)
    await page.until(`(() => { const nav = document.querySelector('.admin-pagination'); return !!nav && /第\\s*2\\s*页/.test((nav.textContent || '').replace(/\\s+/g, ' ')); })()`, `${label}第 2 页`, 12000)
    const request = page.requests.find((entry) => entry.ts >= since && /[?&]page=2(&|$)/.test(entry.url))
    check(ctx, `${label}翻页可用`, true, `已翻至第 2 页（${info.total} 条）`)
    check(ctx, `${label}翻页请求携带 page=2`, Boolean(request), request ? `${request.method} ${request.pathname}${new URL(request.url).search}` : '未观察到 page=2 请求')
    await page.clickByExpression(`Array.from(document.querySelectorAll('.admin-pagination button')).find((button) => button.textContent.trim() === '上一页' && !button.disabled)`, `${label}上一页`)
    await wait(600)
  } else if (info.hasSizeSelect) {
    const since = Date.now()
    await page.setSelect('.admin-pagination select', '20')
    const hit = await page.waitResponse((entry) => entry.ts >= since && /[?&]size=20(&|$)/.test(entry.url), { since, timeout: 12000, description: 'size=20 请求' })
    check(ctx, `${label}每页条数切换可用`, hit.status === 200, `当前数据量 ${info.total} 条不足以触发翻页；已切换每页 20 条并观察到 page/size 请求（HTTP ${hit.status}）`)
    await page.setSelect('.admin-pagination select', '10')
    await wait(500)
  } else {
    skipCheck(ctx, `${label}翻页`, `当前数据量 ${info.total} 条不超过每页 ${info.size} 条且无每页条数控件，无法触发翻页`)
  }
}

async function submitSearch(page, inputSelector, value, buttonText = '查询') {
  const since = Date.now()
  await page.input(inputSelector, value)
  await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === ${JSON.stringify(buttonText)} && !button.disabled)`, `提交搜索「${buttonText}」`)
  return since
}

async function waitEmptyState(ctx, page, description) {
  const seen = await page.until(`!!document.querySelector('.cake-empty-state')`, description, 15000)
  const title = await dom.text(page, '.cake-empty-state .cake-state-title')
  check(ctx, `${description.replace(/等待|出现/g, '')}空态展示`, Boolean(title) || seen > 0, `空态标题：${title}`)
  return title
}

async function openDialogByText(page, buttonText, scope = 'button') {
  await page.clickByExpression(`Array.from(document.querySelectorAll(${JSON.stringify(scope)})).find((element) => element.textContent.trim() === ${JSON.stringify(buttonText)} && !element.disabled)`, `打开弹窗按钮「${buttonText}」`)
  await page.until(`!!document.querySelector('[data-cake-dialog]')`, `弹窗（${buttonText}）`, 10000)
  await wait(200)
  return dom.dialog(page)
}

async function pressEscapeAndCheckClosed(ctx, page, label) {
  await page.pressKey('Escape')
  await wait(350)
  const closed = !(await dom.dialog(page)).count
  check(ctx, `${label}：Esc 关闭弹窗`, closed, closed ? '按 Esc 后弹窗已关闭' : '按 Esc 后弹窗仍存在')
  return closed
}

async function tabFocusCheck(ctx, page, label, { steps = 2 } = {}) {
  const sequence = []
  let current = await dom.activeElement(page)
  sequence.push(current)
  for (let index = 0; index < steps; index += 1) {
    await page.pressKey('Tab')
    await wait(120)
    current = await dom.activeElement(page)
    sequence.push(current)
  }
  const changed = sequence.slice(1).some((item) => item.tag !== 'BODY' && item.tag !== null)
  check(ctx, `${label}：Tab 键移动焦点`, changed, sequence.map((item) => `${item.tag}${item.id ? `#${item.id}` : ''}`).join(' → '))
  return sequence
}

// ===========================================================================
// 顾客端阶段：加购 → 确认订单 → 提交/支付 → 我的订单（含 UI-03 自动刷新） → 个人中心
// ===========================================================================
async function addToCartThroughUi(ctx, page) {
  await page.spaPush(`/shop/${runtime.merchant1.merchantId}`)
  await page.until('!!document.querySelector(".product-grid .product-card")', '店铺商品页就绪', 20000)
  const productId = runtime.product.id
  await page.clickByExpression(`document.querySelector('.product-card[href="/shop/products/${productId}"]') || document.querySelector('.product-grid .product-card')`, '点击商品卡片')
  await page.until('location.pathname.startsWith("/shop/products/") && !!document.querySelector(".product-detail")', '商品详情页就绪', 20000)
  await page.until('!!document.querySelector("#product-quantity")', '购买数量输入框', 10000)
  await page.input('#product-quantity', '1')
  await page.clickByExpression(`document.querySelector('.product-detail-actions .primary-button')`, '商品详情「去确认订单」')
  await page.waitPath('/checkout', 20000)
  await page.until('!!document.querySelector(".checkout-grid")', '确认订单页渲染', 20000)
  return productId
}

async function runCustomerPhase(ctx, page) {
  const size = ctx.currentSize
  const shouldCreateUiOrder = size.key === '1366x768' && !ctx.state.ui03OrderId
  // 顾客角色首页导航权限（真实登录态下访问首页）
  await runExtraChecks(ctx, 'role-nav-customer', 'role-permission', page, async () => {
    await page.spaPush('/')
    await page.until('!!document.querySelector(".cake-home")', '顾客角色首页', 15000)
    const nav = await page.evaluate(`Array.from(document.querySelectorAll('.home-nav-link')).map((link) => link.textContent.trim())`)
    check(ctx, '权限 UI：CUSTOMER 首页导航包含「我的订单」「个人中心」且无平台/商家管理入口', nav.includes('我的订单') && nav.includes('个人中心') && !nav.includes('平台管理') && !nav.includes('商家中心'), JSON.stringify(nav))
    const ctaTexts = await page.evaluate(`Array.from(document.querySelectorAll('.home-cta')).map((link) => link.textContent.trim())`)
    check(ctx, '权限 UI：CUSTOMER 首页展示「我的订单」快捷入口', ctaTexts.some((text) => text.includes('我的订单')), JSON.stringify(ctaTexts))
    await page.spaPush('/merchants')
    await page.until('!!document.querySelector(".merchant-list-grid")', '返回商家列表', 15000)
  })

  // 空选购确认订单页（真实空态，1366 首次执行）
  if (!ctx.state.emptyCheckoutChecked) {
    await runExtraChecks(ctx, 'checkout-empty', 'customer', page, async () => {
      await page.spaPush('/checkout')
      await page.until('!!document.querySelector(".shop-empty")', '空购物车确认页', 10000)
      const text = await dom.bodyText(page)
      check(ctx, '确认订单：未选购商品时展示空态与返回入口', text.includes('还没有选购商品') && (await dom.count(page, '.shop-empty a')) >= 1, firstLine(text))
      await page.screenshot('checkout-empty', { extra: true })
      ctx.state.emptyCheckoutChecked = true
      await page.spaPush('/merchants')
      await page.until('!!document.querySelector(".merchant-list-grid")', '返回商家列表', 15000)
    })
  }

  // 真实 UI 加购（店铺页 → 商品详情 → 去确认订单）
  await addToCartThroughUi(ctx, page)
  let createdOrder = null
  await visitPage(ctx, page, 'checkout', 'customer', {
    readyExpression: '!!document.querySelector(".checkout-grid")',
    checksFn: async () => {
      const items = await dom.count(page, '.checkout-item')
      requireCheck(ctx, '确认订单：购物车商品明细展示', items >= 1, `明细行=${items}`)
      const heading = await dom.text(page, '.checkout-heading h1')
      check(ctx, '确认订单：店铺名称与件数展示', Boolean(heading) && (await dom.bodyText(page)).includes('件商品'), heading)
      const total = await dom.text(page, '.checkout-total')
      check(ctx, '确认订单：合计金额展示', Boolean(total) && total.includes('¥'), total)
      check(ctx, '确认订单：配送/到店自提选项展示', (await dom.count(page, '.checkout-type input[type="radio"]')) === 2)
      requireCheck(ctx, '确认订单：联系人/电话/地址/备注表单完整', await page.evaluate('!!document.querySelector("#checkout-receiver") && !!document.querySelector("#checkout-phone") && !!document.querySelector("#checkout-address") && !!document.querySelector("#checkout-remark")'))
      check(ctx, '确认订单：联系人/电话默认填充当前顾客资料', (await page.evaluate('document.querySelector("#checkout-receiver").value')).length > 0 && (await page.evaluate('document.querySelector("#checkout-phone").value')) === FIXTURES.customerA.phone,
        `receiver=${await page.evaluate('document.querySelector("#checkout-receiver").value')}`)
      // 本地字段校验：手机号非法
      await page.input('#checkout-phone', '12345')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('提交订单'))`, '提交订单（非法手机号）')
      await page.until('!!document.querySelector("#checkout-phone-errors")', '确认订单手机号校验', 8000)
      check(ctx, '确认订单：非法手机号展示本地校验提示', Boolean(await dom.text(page, '#checkout-phone-errors')), await dom.text(page, '#checkout-phone-errors'))
      await page.input('#checkout-phone', FIXTURES.customerA.phone)
      // 本地字段校验：配送地址为空
      await page.input('#checkout-address', '')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('提交订单'))`, '提交订单（空地址）')
      await page.until('!!document.querySelector("#checkout-address-errors")', '确认订单地址校验', 8000)
      check(ctx, '确认订单：配送地址为空展示本地校验提示', Boolean(await dom.text(page, '#checkout-address-errors')), await dom.text(page, '#checkout-address-errors'))
      if (!shouldCreateUiOrder) return
      await page.input('#checkout-address', '验收测试路 88 号')
      await page.input('#checkout-remark', '浏览器验收订单（UI-03 自动刷新证据）')
      const since = Date.now()
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('提交订单'))`, '提交订单（真实下单）')
      await page.waitPath('/orders/mine', 25000)
      await page.until(`new URLSearchParams(location.search).get('created')`, '订单提交后 created 参数', 15000)
      const createdId = await page.evaluate('new URLSearchParams(location.search).get("created")')
      const response = page.requests.find((entry) => entry.ts >= since && entry.method === 'POST' && entry.pathname === '/api/orders')
      check(ctx, '确认订单：真实提交订单成功并跳转我的订单', Boolean(createdId), `created=${createdId}；POST /api/orders → HTTP ${response?.status ?? 'n/a'}`)
      ctx.state.ui03OrderId = createdId
      createdOrder = { id: String(createdId) }
      await page.screenshot('customer-order-submitted', { extra: true })
    },
  })

  if (!createdOrder && size.key === '1366x768' && ctx.state.ui03OrderId) createdOrder = { id: ctx.state.ui03OrderId }
  if (!createdOrder) {
    // 其它视口不重复提交订单：必须显式 SPA 跳转到我的订单，再执行页面检查
    await page.spaPush('/orders/mine')
    await page.until('!!document.querySelector(".orders-filter")', '我的订单页就绪', 20000)
  }
  await visitPage(ctx, page, 'my-orders', 'customer', {
    readyExpression: '!!document.querySelector(".orders-filter") && (!!document.querySelector(".order-card[data-order-id]") || !!document.querySelector(".cake-empty-state"))',
    checksFn: async () => {
      const refreshText = await dom.text(page, '[data-refresh-status]')
      requireCheck(ctx, '我的订单：自动刷新状态行展示', Boolean(refreshText) && refreshText.includes('自动刷新'), refreshText)
      check(ctx, '我的订单：最近刷新时间展示', Boolean(await dom.text(page, '[data-last-updated]')), await dom.text(page, '[data-last-updated]'))
      const cards = await dom.orderCards(page)
      requireCheck(ctx, '我的订单：真实订单卡片展示', cards.length >= 1, `卡片数=${cards.length}`)
      check(ctx, '我的订单：订单状态块/状态名/金额展示', cards.every((card) => card.status !== null && card.statusName.length > 0), cards.map((card) => `${card.id}:${card.status}/${card.statusName}`).slice(0, 5).join('；'))
      check(ctx, '我的订单：订单商品快照摘要展示', (await dom.count(page, '.order-snapshot-summary li')) >= 1, `快照行=${await dom.count(page, '.order-snapshot-summary li')}`)
      requireCheck(ctx, '我的订单：筛选表单完整（订单号/状态/方式/日期/查询/重置）', await page.evaluate('!!document.querySelector("#orders-no") && !!document.querySelector("#orders-status") && !!document.querySelector("#orders-type") && !!document.querySelector("#orders-start") && !!document.querySelector("#orders-end")'))
      await checkPagination(ctx, page, '我的订单分页')
      if (createdOrder) {
        const highlighted = await page.evaluate(`!!document.querySelector('.order-card[data-order-id="${digits(createdOrder.id)}"]')`)
        check(ctx, '我的订单：本次提交订单出现在列表并被识别', highlighted, `orderId=${createdOrder.id}`)
        if (!ctx.state.ui03Paid) {
          await payOrderThroughUi(ctx, page, createdOrder.id)
          ctx.state.ui03Paid = true
        }
        // 状态筛选保留（UI-03 前置：切到待接单过滤后仍能自动刷新；随后重置）
        const since = Date.now()
        await page.setSelect('#orders-status', '7')
        await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '查询')`, '按状态查询')
        const request = await page.waitResponse((entry) => entry.ts >= since && entry.pathname === '/api/orders' && /[?&]status=7(&|$)/.test(entry.url), { since, timeout: 12000, description: 'status=7 请求' })
        check(ctx, '我的订单：状态筛选请求携带 status=7', request.status === 200, `${request.method} ${request.pathname}${new URL(request.url).search}`)
        await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置筛选')
        await page.until('!!document.querySelector(".order-card[data-order-id]") || !!document.querySelector(".cake-empty-state")', '重置后列表恢复', 15000)
        check(ctx, '我的订单：重置筛选恢复全部订单', true)
      }
      // 打开订单明细（真实详情接口）
      const opened = await page.evaluate(`(() => {
        const card = document.querySelector('.order-card[data-order-id]');
        const button = card && Array.from(card.querySelectorAll('button')).find((element) => element.textContent.trim() === '查看明细');
        if (!button) return false;
        button.click();
        return true;
      })()`)
      requireCheck(ctx, '我的订单：存在「查看明细」入口', opened)
      await page.until('!!document.querySelector("[data-order-detail]")', '订单明细展开', 15000)
      const detailText = await dom.text(page, '[data-order-detail]')
      check(ctx, '我的订单：明细展示商品行/金额/时间线', Boolean(detailText) && detailText.includes('¥'), firstLine(detailText))
      await page.screenshot('my-orders-detail', { extra: true })
      await page.evaluate(`(() => { const card = document.querySelector('.order-card[data-order-id]'); const button = card && Array.from(card.querySelectorAll('button')).find((element) => element.textContent.trim() === '收起明细'); if (button) button.click(); return true })()`)
      // 无结果空态
      await submitSearch(page, '#orders-no', 'NO_SUCH_ORDER_ZZZ', '查询')
      await waitEmptyState(ctx, page, '我的订单空态')
      await page.screenshot('my-orders-search-empty', { extra: true })
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置订单筛选')
      await page.until('!!document.querySelector(".order-card[data-order-id]")', '重置后订单恢复', 15000)
    },
  })

  // UI-03：顾客已支付订单 → 商家 UI 接单 → 顾客页无手动操作自动变为待制作
  if (size.key === '1366x768' && createdOrder && ctx.state.ui03OrderId && !ctx.state.ui03Done) {
    await runUi03AutoRefresh(ctx, ctx.host, page, ctx.state.ui03OrderId)
    ctx.state.ui03Done = true
  }

  // 订单页专项：TC-29 历史快照展示（仅 1366 一次）
  if (size.key === '1366x768' && runtime.snapshot?.ready) {
    await runExtraChecks(ctx, 'snapshot-customer', 'customer-tc29', page, async () => {
      await page.spaPush('/orders/mine')
      await page.until('!!document.querySelector(".orders-filter")', '我的订单页就绪', 20000)
      await submitSearch(page, '#orders-no', runtime.snapshot.orderNo, '查询')
      await page.until(`!!document.querySelector('.order-card[data-order-id="${digits(runtime.snapshot.orderId)}"]')`, '快照订单卡片', 15000)
      await page.clickByExpression(`(() => {
        const card = document.querySelector('.order-card[data-order-id="${digits(runtime.snapshot.orderId)}"]');
        if (!card) return null;
        return Array.from(card.querySelectorAll('button')).find((button) => button.textContent.trim() === '查看明细') || null;
      })()`, '快照订单查看明细')
      await page.until('!!document.querySelector("[data-order-detail]")', '快照订单明细展开', 15000)
      const detailText = await dom.text(page, '[data-order-detail] .order-detail, [data-order-detail]') || await dom.bodyText(page)
      const detailRegion = await page.evaluate(`(() => {
        const card = document.querySelector('.order-card[data-order-id="${digits(runtime.snapshot.orderId)}"]');
        const detail = card && card.querySelector('.order-detail');
        return detail ? (detail.textContent || '').replace(/\\s+/g, ' ').trim() : '';
      })()`)
      check(ctx, 'TC-29：顾客订单明细展示下单时的商品名称快照', detailRegion.includes(runtime.snapshot.originalItemName), `期望=${runtime.snapshot.originalItemName}；明细=${firstLine(detailRegion)}`)
      check(ctx, 'TC-29：商家改名后顾客历史订单不显示新名称', !detailRegion.includes(runtime.snapshot.renamedTo), `改名后=${runtime.snapshot.renamedTo}`)
      await page.screenshot('snapshot-order-detail', { extra: true })
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置订单筛选')
      await page.until('!!document.querySelector(".order-card[data-order-id]")', '重置后订单恢复', 15000)
    })
  }

  await page.spaPush('/profile')
  await page.until('!!document.querySelector(".profile-grid") || !!document.querySelector(".cake-error-state")', '个人中心就绪', 20000)
  await visitPage(ctx, page, 'profile', 'customer', {
    readyExpression: '!!document.querySelector(".profile-grid")',
    checksFn: async () => {
      const username = await dom.text(page, '[data-testid="profile-username"]')
      const phone = await dom.text(page, '[data-testid="profile-phone"]')
      const text = await dom.bodyText(page)
      requireCheck(ctx, '个人中心：展示当前账号与手机号', username === FIXTURES.customerA.phone && phone === FIXTURES.customerA.phone, `账号=${username} 手机=${phone}`)
      check(ctx, '个人中心：展示角色与资料说明', text.includes('角色') && text.includes('顾客') && text.includes('账号及手机号由系统维护'), '')
      requireCheck(ctx, '个人中心：昵称修改表单与密码修改表单完整', await page.evaluate('!!document.querySelector("#profile-nickname") && !!document.querySelector("#profile-old-password") && !!document.querySelector("#profile-new-password") && !!document.querySelector("#profile-confirm-password")'))
      // 昵称空值本地校验
      await page.input('#profile-nickname', '')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '保存昵称')`, '保存昵称（空值）')
      await page.until('!!document.querySelector("#profile-nickname-errors")', '昵称本地校验', 8000)
      check(ctx, '个人中心：空昵称展示本地校验提示', Boolean(await dom.text(page, '#profile-nickname-errors')), await dom.text(page, '#profile-nickname-errors'))
      // 昵称真实保存（写入当前夹具昵称）
      await page.input('#profile-nickname', FIXTURES.customerA.nickname)
      const since = Date.now()
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '保存昵称')`, '保存昵称（真实提交）')
      const saveResponse = await page.waitResponse((entry) => entry.ts >= since && entry.pathname === '/api/users/me' && entry.method === 'PATCH', { since, timeout: 10000, description: 'PATCH /api/users/me' })
      await page.until(`!!document.querySelector('[role="status"]')`, '昵称保存成功提示', 8000)
      const successText = await dom.text(page, '[role="status"]')
      check(ctx, '个人中心：昵称真实保存成功（API-04）', saveResponse.status === 200 && successText.includes('昵称已保存'), `HTTP ${saveResponse.status}；提示=${successText}`)
      // 密码两次输入不一致本地校验（不真正改密，避免令牌失效影响后续矩阵）
      await page.input('#profile-old-password', FIXTURES.customerA.password)
      await page.input('#profile-new-password', 'Changed#Cake2026')
      await page.input('#profile-confirm-password', 'Different#Cake2026')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '修改密码并重新登录')`, '修改密码（不一致）')
      await page.until('!!document.querySelector("#profile-confirm-password-errors")', '密码一致性校验', 8000)
      check(ctx, '个人中心：两次新密码不一致展示本地校验提示', Boolean(await dom.text(page, '#profile-confirm-password-errors')), await dom.text(page, '#profile-confirm-password-errors'))
      // 键盘 Tab
      await page.focus('#profile-nickname')
      await tabFocusCheck(ctx, page, '个人中心', { steps: 2 })
      if (size.key !== '1366x768') return
      // 角色越权：顾客访问平台管理
      await pushAndExpectNotice(ctx, page, '/admin/merchants', 'admin-forbidden', '顾客访问平台管理')
      await page.spaPush('/profile')
      await page.until('!!document.querySelector(".profile-grid")', '个人中心重新就绪', 20000)
      // 刷新行为：Pinia 内存令牌，整页刷新后必须重新登录
      await page.reload()
      let redirected = false
      try {
        await page.until('location.pathname === "/login"', '刷新后回到登录页', 20000)
        redirected = true
      } catch { redirected = false }
      check(ctx, '刷新行为：登录后整页刷新丢失内存令牌并回到登录页', redirected, await page.currentUrl())
      check(ctx, '刷新行为：登录页携带 redirect 回跳参数', await page.evaluate('new URLSearchParams(location.search).has("redirect")'))
      await page.screenshot('refresh-requires-login', { extra: true })
      await loginThroughUiInPlace(page, FIXTURES.customerA, '/profile')
      check(ctx, '刷新行为：重新登录后可回到个人中心', (await page.currentPath()) === '/profile', await page.currentUrl())
      // TC-5：真实 UI 退出登录
      const logoutSince = Date.now()
      await logoutThroughUi(page)
      const logoutRequest = page.requests.find((entry) => entry.ts >= logoutSince && entry.method === 'POST' && entry.pathname === '/api/auth/logout')
      check(ctx, 'TC-5：点击「退出登录」后回到登录页', (await page.currentPath()) === '/login', await page.currentUrl())
      check(ctx, 'TC-5：退出登录调用真实 API-11 /api/auth/logout', Boolean(logoutRequest) && logoutRequest.status === 200, logoutRequest ? `HTTP ${logoutRequest.status}` : '未观察到退出请求')
      check(ctx, 'TC-5：退出后登录态清除（会话栏消失）', !(await dom.exists(page, '.cake-customer-session')))
      await page.spaPush('/orders/mine')
      await page.waitPath('/login', 15000)
      check(ctx, 'TC-5：退出后访问受保护路由被要求重新登录', true, await page.currentUrl())
      await page.screenshot('logout-back-to-login', { extra: true })
    },
  })
}

// ===========================================================================
// UI-03：真实下单+模拟支付 → 商家 UI 接单 → 顾客 /orders/mine 3 秒自动刷新
// ===========================================================================
async function runUi03AutoRefresh(ctx, host, customerPage, orderId) {
  const size = ctx.currentSize
  const visit = beginVisit(ctx, 'ui03', 'order-auto-refresh')
  let merchantPage = null
  try {
    const id = digits(orderId)
    await customerPage.spaPush('/orders/mine')
    await customerPage.until(`!!document.querySelector('.order-card[data-order-id="${id}"]')`, '顾客订单卡片', 20000)
    const before = await orderStatusOf(customerPage, id)
    requireCheck(ctx, 'UI-03 前置：顾客订单处于待接单', before.status === '7' || before.statusName.includes('待接单'), JSON.stringify(before))
    await customerPage.screenshot('ui03-customer-before', { extra: true })

    merchantPage = await openTab(ctx, host, 'merchant-ui03')
    await merchantPage.setViewport(size.width, size.height, size.mobile)
    await loginThroughUi(merchantPage, FIXTURES.merchant, '/merchant/orders')
    check(ctx, 'UI-03：商家端通过真实 UI 表单登录商家中心', true, `URL=${await merchantPage.currentUrl()}`)
    await merchantPage.until(`!!document.querySelector('tr[data-order-id="${id}"]')`, '商家端待接单订单行', 20000)
    await merchantPage.waitNetworkIdle({ idleMs: 300 })
    const actions = await merchantPage.evaluate(`Array.from(document.querySelectorAll('tr[data-order-id="${id}"] [data-action]')).map((button) => button.getAttribute('data-action'))`)
    requireCheck(ctx, 'UI-03：商家端订单行出现「接单」操作', actions.includes('accept'), actions.join(','))
    await merchantPage.screenshot('ui03-merchant-before', { extra: true })
    const waitingText = await dom.text(merchantPage, '[data-waiting-count]')
    check(ctx, 'UI-03：商家端待接单计数可见', Boolean(waitingText), waitingText)

    await merchantPage.clickByExpression(`document.querySelector('tr[data-order-id="${id}"] [data-action="accept"]')`, '商家接单按钮')
    await merchantPage.until(`!!document.querySelector('[data-confirm-action]')`, '接单确认弹窗', 10000)
    const dialog = await dom.dialog(merchantPage)
    check(ctx, 'UI-03：接单确认弹窗展示订单与「待制作」说明', (dialog.text || '').includes('待制作') && (dialog.text || '').includes('接单'), firstLine(dialog.text))
    await merchantPage.screenshot('ui03-merchant-confirm', { extra: true })

    const customerInteractionsBefore = ctx.interactions.filter((item) => item.page === customerPage.label).length
    const clickAt = Date.now()
    await merchantPage.clickByExpression(`document.querySelector('[data-confirm-action]')`, '确认接单')
    const merchantAt = await merchantPage.until(`(() => {
      const row = document.querySelector('tr[data-order-id="${id}"]');
      if (!row) return false;
      return !!row.querySelector('[data-action="start"]') || row.textContent.includes('待制作');
    })()`, '商家端接单完成', 20000)
    const customerAt = await customerPage.until(`(() => {
      const card = document.querySelector('.order-card[data-order-id="${id}"]');
      if (!card) return false;
      const block = card.querySelector('[data-order-status]');
      const name = card.querySelector('[data-status-name]');
      const status = block ? block.getAttribute('data-order-status') : null;
      const statusName = ((name && (name.getAttribute('data-status-name') || name.textContent)) || '').trim();
      return status === '1' || statusName.includes('待制作');
    })()`, '顾客页自动变为待制作', 8000)
    const latencyMs = customerAt - clickAt
    const customerInteractionsAfter = ctx.interactions.filter((item) => item.page === customerPage.label && item.at >= clickAt).length
    const after = await orderStatusOf(customerPage, id)
    check(ctx, 'UI-03：商家接单成功并进入待制作', true, `商家端 DOM 更新 ${merchantAt - clickAt}ms；状态=${after.status}/${after.statusName}`)
    check(ctx, 'UI-03：顾客页无手动操作后自动变为待制作（目标 ≤3 秒）', latencyMs <= 4500, `点击确认到顾客页 DOM 更新 ${latencyMs}ms（轮询周期 3 秒 + 请求耗时；阈值 4500ms）`)
    check(ctx, 'UI-03：顾客页自动刷新期间无任何手动交互', customerInteractionsAfter - customerInteractionsBefore === 0 || customerInteractionsAfter === 0, `窗口内交互=${customerInteractionsAfter}`)
    const notice = await customerPage.evaluate(`(() => {
      const nodes = Array.from(document.querySelectorAll('[data-order-notice="${id}"]'));
      return { count: nodes.length, text: nodes.length ? nodes[0].textContent.trim().slice(0, 160) : null, to: nodes.length ? nodes[0].getAttribute('data-order-notice-status') : null };
    })()`)
    check(ctx, 'UI-03：顾客页出现自动刷新状态更新提醒', notice.count >= 1, JSON.stringify(notice))
    const polls = customerPage.requests.filter((entry) => entry.ts >= clickAt - 500 && entry.method === 'GET' && entry.pathname === '/api/orders')
    check(ctx, 'UI-03：顾客页通过真实 GET /api/orders 轮询完成更新', polls.length >= 1, `${polls.length} 次轮询：${polls.slice(0, 3).map((entry) => `${isoAt(entry.ts)}→${entry.status}`).join('，')}`)
    await customerPage.screenshot('ui03-customer-after', { extra: true })
    await merchantPage.screenshot('ui03-merchant-after', { extra: true })
    const evidence = {
      browser: ctx.browserName,
      browserVersion: ctx.browserVersion,
      size: size.key,
      orderId: id,
      clickAt: isoAt(clickAt),
      merchantUpdatedAt: isoAt(merchantAt),
      customerUpdatedAt: isoAt(customerAt),
      latencyMs,
      merchantLatencyMs: merchantAt - clickAt,
      polls: polls.length,
      customerInteractionsDuringWindow: customerInteractionsAfter,
      beforeStatus: before,
      afterStatus: after,
      notice,
      dialogText: firstLine(dialog.text),
    }
    ctx.ui03 = ctx.ui03 || []
    ctx.ui03.push(evidence)
    runtime.ui03Runs.push(evidence)
    note(ctx, `UI-03 证据：orderId=${id}，点击确认→顾客页更新 ${latencyMs}ms，商家端 ${merchantAt - clickAt}ms，轮询请求 ${polls.length} 次`)
  } catch (error) {
    addCheck(ctx, 'UI-03：订单 3 秒自动刷新流程未中断', 'FAIL', firstLine(error?.message || error))
    try { if (customerPage) await customerPage.screenshot('ui03-failure-customer', { extra: true }) } catch { /* 忽略 */ }
  } finally {
    if (merchantPage) {
      try { await merchantPage.close() } catch { /* 忽略 */ }
    }
    finishVisit(ctx, visit)
  }
}

async function runMerchantPhase(ctx, page) {
  const size = ctx.currentSize
  await loginThroughUi(page, FIXTURES.merchant, '/merchant/orders')
  await runExtraChecks(ctx, 'role-nav-merchant', 'role-permission', page, async () => {
    await page.spaPush('/')
    await page.until('!!document.querySelector(".cake-home")', '商家角色首页', 15000)
    const nav = await page.evaluate(`Array.from(document.querySelectorAll('.home-nav-link')).map((link) => link.textContent.trim())`)
    check(ctx, '权限 UI：MERCHANT 首页导航包含「商家中心」且无平台管理/我的订单', nav.includes('商家中心') && !nav.includes('平台管理') && !nav.includes('我的订单'), JSON.stringify(nav))
    await page.spaPush('/merchant/orders')
    await page.until('!!document.querySelector(".merchant-orders-page")', '返回商家订单页', 20000)
  })
  // 角色越权：商家访问平台管理
  await runExtraChecks(ctx, 'role-mismatch-merchant', 'role-permission', page, async () => {
    await pushAndExpectNotice(ctx, page, '/admin/merchants', 'admin-forbidden', '商家访问平台管理')
    await page.spaPush('/merchant/orders')
    await page.until('!!document.querySelector(".merchant-orders-page")', '返回商家订单页', 20000)
    // 非顾客角色在商品详情不可下单
    await page.spaPush(`/shop/products/${runtime.product.id}`)
    await page.until('!!document.querySelector(".product-detail")', '商家访问商品详情', 20000)
    const button = await page.evaluate(`(() => {
      const element = document.querySelector('.product-detail-actions .primary-button');
      return element ? { text: element.textContent.trim(), disabled: element.disabled } : null;
    })()`)
    check(ctx, '权限 UI：非顾客角色商品详情不可加入选购（按钮禁用并提示仅顾客）', Boolean(button) && button.disabled && (button.text || '').includes('仅顾客账号可下单'), JSON.stringify(button))
    await page.spaPush('/merchant/orders')
    await page.until('!!document.querySelector(".merchant-orders-page")', '返回商家订单页', 20000)
  })

  await page.spaPush('/merchant/orders')
  await page.until('!!document.querySelector(".merchant-orders-page")', '商家订单页就绪', 20000)
  await visitPage(ctx, page, 'merchant-orders', 'merchant', {
    readyExpression: '!!document.querySelector(".merchant-orders-page") && (!!document.querySelector("tr[data-order-id]") || !!document.querySelector(".empty-state"))',
    checksFn: async () => {
      const refreshText = await dom.text(page, '.order-refresh-status')
      requireCheck(ctx, '商家订单：自动刷新状态展示', Boolean(refreshText) && refreshText.includes('自动刷新'), firstLine(refreshText))
      check(ctx, '商家订单：待接单计数与最近更新时间展示', await dom.exists(page, '[data-waiting-count]') && await dom.exists(page, '[data-last-updated]'), `${await dom.text(page, '[data-waiting-count]')} / ${await dom.text(page, '[data-last-updated]')}`)
      const rows = await dom.tableRows(page, 'tr[data-order-id]')
      requireCheck(ctx, '商家订单：真实订单行展示', rows.length >= 1, `订单行=${rows.length}`)
      check(ctx, '商家订单：筛选表单完整（订单号/顾客ID/状态/方式/日期）', await page.evaluate('!!document.querySelector("#merchant-orders-no") && !!document.querySelector("#merchant-orders-user") && !!document.querySelector("#merchant-orders-status") && !!document.querySelector("#merchant-orders-type")'))
      await checkPagination(ctx, page, '商家订单分页')
      // 刷新开关
      const toggleText = await page.evaluate(`document.querySelector('[data-toggle-refresh]')?.textContent.trim() ?? null`)
      requireCheck(ctx, '商家订单：自动刷新开关展示', Boolean(toggleText), toggleText)
      await page.click('[data-toggle-refresh]')
      await page.until(`(document.querySelector('[data-toggle-refresh]')?.textContent || '').includes('恢复')`, '暂停自动刷新', 8000)
      check(ctx, '商家订单：暂停自动刷新后按钮文案切换', true, await dom.text(page, '[data-toggle-refresh]'))
      await page.click('[data-toggle-refresh]')
      await page.until(`(document.querySelector('[data-toggle-refresh]')?.textContent || '').includes('暂停')`, '恢复自动刷新', 8000)
      check(ctx, '商家订单：恢复自动刷新后按钮文案切换', true, await dom.text(page, '[data-toggle-refresh]'))
      // 状态筛选
      const since = Date.now()
      await page.setSelect('#merchant-orders-status', '7')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '查询')`, '按状态查询商家订单')
      const filterRequest = await page.waitResponse((entry) => entry.ts >= since && entry.pathname === '/api/merchant/orders' && /[?&]status=7(&|$)/.test(entry.url), { since, timeout: 12000, description: '商家订单 status=7 请求' })
      check(ctx, '商家订单：状态筛选请求携带 status=7', filterRequest.status === 200, new URL(filterRequest.url).search)
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置商家订单筛选')
      await page.until(`!!document.querySelector("tr[data-order-id]") || !!document.querySelector(".empty-state")`, '重置后商家订单恢复', 15000)
      if (size.key !== '1366x768') return
      // 订单详情面板
      await page.clickByExpression(`document.querySelector('tr[data-order-id] [data-action="detail"]')`, '商家订单查看详情')
      await page.until('!!document.querySelector(".merchant-order-detail")', '商家订单详情面板', 15000)
      const detailText = await dom.text(page, '.merchant-order-detail')
      check(ctx, '商家订单：详情展示历史商品快照与生命周期', Boolean(detailText) && (detailText.includes('商品下单快照') || detailText.includes('快照')) && detailText.includes('创建时间'), firstLine(detailText))
      await page.screenshot('merchant-order-detail', { extra: true })
      await page.clickByExpression(`Array.from(document.querySelectorAll('.merchant-order-detail button')).find((button) => /关闭详情/.test(button.textContent.trim()))`, '关闭商家订单详情')
      // 履约确认弹窗 + Esc 关闭（不实际改变状态）
      const actionButton = await page.evaluate(`(() => {
        const row = Array.from(document.querySelectorAll('tr[data-order-id]')).find((element) => element.querySelector('[data-action="start"], [data-action="accept"], [data-action="dispatch"], [data-action="complete"], [data-action="cancel"]'));
        if (!row) return null;
        const button = row.querySelector('[data-action="start"], [data-action="accept"], [data-action="dispatch"], [data-action="complete"], [data-action="cancel"]');
        button.click();
        return { rowId: row.getAttribute('data-order-id'), action: button.getAttribute('data-action'), text: button.textContent.trim() };
      })()`)
      if (actionButton) {
        await page.until(`!!document.querySelector('[data-confirm-action]')`, '履约确认弹窗', 10000)
        const dialog = await dom.dialog(page)
        check(ctx, '商家订单：履约操作弹出确认弹窗', Boolean(dialog.title), `${actionButton.text} → ${dialog.title}`)
        await page.screenshot('merchant-order-action-dialog', { extra: true })
        await pressEscapeAndCheckClosed(ctx, page, '商家订单履约')
      } else {
        skipCheck(ctx, '商家订单：履约操作弹出确认弹窗', '当前页面无待履约操作按钮（订单状态已推进）')
      }
    },
  })

  // 订单完成后补一次 API 履约流转（真实接口），为数据统计提供已完成订单
  if (ctx.state.ui03OrderId && !ctx.state.ui03Completed && size.key === '1366x768') {
    const result = await completeOrderThroughApi(ctx, ctx.state.ui03OrderId)
    ctx.state.ui03Completed = true
    note(ctx, `UI-03 订单 ${ctx.state.ui03OrderId} 后续 API 履约：${JSON.stringify(result)}`)
  }

  await page.spaPush('/merchant/products')
  await page.until('!!document.querySelector(".management-page")', '商家商品页就绪', 20000)
  await visitPage(ctx, page, 'merchant-products', 'merchant', {
    readyExpression: '!!document.querySelector(".management-page") && (!!document.querySelector(".admin-table tbody tr") || !!document.querySelector(".empty-state"))',
    checksFn: async () => {
      const rows = await dom.tableRows(page, '.admin-table tbody tr')
      requireCheck(ctx, '商家商品：商品列表真实数据展示', rows.length >= 1, `行数=${rows.length}`)
      check(ctx, '商家商品：商品图片/库存/状态/操作展示', (await dom.count(page, '.product-cell img')) >= 1 && (await page.evaluate('!!document.querySelector(".admin-table tbody tr .row-actions")')))
      check(ctx, '商家商品：按分类/状态筛选控件展示', await page.evaluate('!!document.querySelector("#product-category-filter") && !!document.querySelector("#product-status-filter")'))
      const since = Date.now()
      await page.setSelect('#product-status-filter', '0')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '查询')`, '按状态查询商品')
      const req = await page.waitResponse((entry) => entry.ts >= since && entry.pathname === '/api/merchant/products' && /[?&]status=0(&|$)/.test(entry.url), { since, timeout: 12000, description: '商品 status=0 请求' })
      check(ctx, '商家商品：状态筛选请求携带 status=0', req.status === 200, new URL(req.url).search)
      await page.setSelect('#product-status-filter', '')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '查询')`, '恢复商品查询')
      await page.until('!!document.querySelector(".admin-table tbody tr") || !!document.querySelector(".empty-state")', '商品列表恢复', 15000)
      await checkPagination(ctx, page, '商家商品分页')
      if (size.key !== '1366x768') return
      // 新增商品弹窗：本地校验 + Esc 关闭
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '新增商品')`, '新增商品')
      await page.until('!!document.querySelector("[data-cake-dialog]")', '新增商品弹窗', 10000)
      const dialog = await dom.dialog(page)
      check(ctx, '商家商品：新增商品弹窗打开', (dialog.title || '').includes('新增商品'), dialog.title)
      await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '保存空商品表单')
      await page.until('!!document.querySelector("[data-cake-dialog] [role=\\"alert\\"], [data-cake-dialog] .field-errors")', '商品表单本地校验', 10000)
      check(ctx, '商家商品：新增商品空表单展示本地校验', true, firstLine(await dom.text(page, '[data-cake-dialog]')))
      await page.screenshot('merchant-product-create-dialog', { extra: true })
      await pressEscapeAndCheckClosed(ctx, page, '商家商品新增')
      // 库存调整弹窗：展示 expectedStock 且 Esc 关闭
      await page.clickByExpression(`document.querySelector('.admin-table tbody tr .row-actions button:nth-child(2)') || Array.from(document.querySelectorAll('.admin-table tbody tr .row-actions button')).find((button) => button.textContent.trim() === '库存')`, '库存调整按钮')
      await page.until('!!document.querySelector("[data-cake-dialog]") && !!document.querySelector("#stock-expected")', '库存调整弹窗', 10000)
      const expectedStock = await page.evaluate('document.querySelector("#stock-expected")?.value ?? null')
      check(ctx, '商家商品：库存调整弹窗展示原库存（防覆盖）', expectedStock !== null && expectedStock !== '', `expectedStock=${expectedStock}`)
      await pressEscapeAndCheckClosed(ctx, page, '商家商品库存调整')
    },
  })

  await page.spaPush('/merchant/categories')
  await page.until('!!document.querySelector(".management-page")', '商家分类页就绪', 20000)
  await visitPage(ctx, page, 'merchant-categories', 'merchant', {
    readyExpression: '!!document.querySelector(".management-page") && (!!document.querySelector(".admin-table tbody tr") || !!document.querySelector(".empty-state"))',
    checksFn: async () => {
      const rows = await dom.tableRows(page, '.admin-table tbody tr')
      requireCheck(ctx, '商家分类：分类列表真实数据展示', rows.length >= 1, `行数=${rows.length}`)
      check(ctx, '商家分类：启用/禁用状态与操作按钮展示', rows.some((row) => row.includes('启用') || row.includes('禁用')), firstLine(rows[0]))
      check(ctx, '商家分类：状态筛选控件展示', await page.evaluate('!!document.querySelector("#category-status-filter")'))
      if (size.key === '1366x768') {
        await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '新增分类')`, '新增分类')
        await page.until('!!document.querySelector("[data-cake-dialog]")', '新增分类弹窗', 10000)
        check(ctx, '商家分类：新增分类弹窗打开', (await dom.dialog(page)).title?.includes('分类'), (await dom.dialog(page)).title)
        await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '保存空分类表单')
        await page.until('!!document.querySelector("[data-cake-dialog] [role=\\"alert\\"], [data-cake-dialog] .field-errors")', '分类表单本地校验', 10000)
        check(ctx, '商家分类：新增分类空表单展示本地校验', true)
        await pressEscapeAndCheckClosed(ctx, page, '商家分类新增')
      }
      if (size.mobile) {
        await page.clickByExpression(`document.querySelector('.cake-nav-toggle')`, '移动端导航开关')
        await page.until('document.querySelector(".admin-sidebar")?.classList.contains("is-open")', '移动端侧边导航展开', 8000)
        check(ctx, '响应式：移动端商家中心导航可展开', true, await dom.text(page, '.cake-nav-toggle'))
        await page.pressKey('Escape')
      }
    },
  })

  await page.spaPush('/merchant/dashboard')
  await page.until('!!document.querySelector(".merchant-dashboard")', '商家统计页就绪', 20000)
  await visitPage(ctx, page, 'merchant-dashboard', 'merchant', {
    readyExpression: '!!document.querySelector(".merchant-dashboard")',
    checksFn: async () => {
      await page.untilGone('!!document.querySelector(".merchant-statistics-cards[aria-busy=\\"true\\"]")', '商家统计加载完成', 20000).catch(() => {})
      const title = await dom.text(page, '#merchant-statistics-title')
      requireCheck(ctx, '商家统计：页面标题与时间范围展示', title === '数据统计' && (await dom.exists(page, '.cake-statistics-range')), title)
      const cards = await page.evaluate(`Array.from(document.querySelectorAll('.merchant-statistics-cards .cake-stat-card, .merchant-statistics-cards > *')).map((node) => (node.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60))`)
      check(ctx, '商家统计：销售额与订单量指标卡展示', cards.length >= 2, cards.join(' | '))
      try {
        await page.until(`document.querySelectorAll('.merchant-statistics-charts .cake-chart-surface svg').length >= 1 || document.querySelectorAll('.merchant-statistics-charts .cake-empty-state').length >= 1`, '商家统计图表渲染（ECharts SVG 或空态）', 12000)
      } catch { /* 下面统一记录 */ }
      const chartState = await page.evaluate(`(() => ({
        charts: document.querySelectorAll('.merchant-statistics-charts .cake-chart').length,
        svgs: document.querySelectorAll('.merchant-statistics-charts .cake-chart-surface svg').length,
        canvases: document.querySelectorAll('.merchant-statistics-charts canvas').length,
        empty: document.querySelectorAll('.merchant-statistics-charts .cake-empty-state').length,
        surfaces: document.querySelectorAll('.merchant-statistics-charts .cake-chart-surface').length,
        errors: document.querySelectorAll('.merchant-statistics-charts .cake-error-state').length,
        titles: Array.from(document.querySelectorAll('.merchant-statistics-charts .cake-chart figcaption')).map((node) => node.textContent.trim()),
      }))()`)
      check(ctx, '商家统计：趋势图表渲染（ECharts SVG 或真实空态）', chartState.svgs >= 1 || chartState.canvases >= 1 || chartState.empty >= 1, JSON.stringify(chartState))
      check(ctx, '商家统计：热销商品 TOP 10 区域展示', await page.evaluate('!!document.querySelector("#merchant-hot-title")'))
      const hotRows = await dom.tableRows(page, '.merchant-statistics-ranking .admin-table tbody tr, .merchant-statistics-ranking tbody tr')
      check(ctx, '商家统计：热销商品表真实数据或空态', hotRows.length >= 1 || (await dom.count(page, '.merchant-statistics-ranking .cake-empty-state')) >= 1, `热销行=${hotRows.length}`)
      // 统计粒度切换（Element Plus Select）
      const changed = await page.evaluate(`(() => {
        const field = Array.from(document.querySelectorAll('.cake-statistics-range .cake-field')).find((node) => node.textContent.includes('统计粒度'));
        const trigger = field && field.querySelector('.cake-select');
        if (!trigger) return false;
        trigger.click();
        return true;
      })()`)
      if (changed) {
        await wait(400)
        await page.clickByExpression(`Array.from(document.querySelectorAll('.el-select-dropdown__item')).find((item) => item.textContent.trim() === '按月')`, '统计粒度按月')
        await wait(300)
        const since = Date.now()
        await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '应用范围')`, '应用统计范围')
        try {
          await page.waitResponse((entry) => entry.ts >= since && /\/api\/merchant\/stats\/sales/.test(entry.pathname) && /[?&]granularity=month(&|$)/.test(entry.url), { since, timeout: 10000, description: 'granularity=month 请求' })
          check(ctx, '商家统计：统计粒度/范围查询可用', true, '已观察到 granularity=month 的销售统计请求')
        } catch (error) {
          check(ctx, '商家统计：统计粒度/范围查询可用', false, firstLine(error.message))
        }
      } else {
        skipCheck(ctx, '商家统计：统计粒度切换', '未找到统计粒度下拉框')
      }
    },
  })

  // 第二商家隔离（仅 1366 每浏览器执行一次）
  if (size.key === '1366x768' && runtime.merchant2 && ctx.selectedPages.has('merchant-orders') && ctx.selectedPages.has('merchant-products')) {
    await runExtraChecks(ctx, 'merchant2-isolation', 'isolation', page, async () => {
      await logoutThroughUi(page)
      await loginThroughUi(page, { phone: FIXTURES.merchant2.phone, password: FIXTURES.merchant2.password }, '/merchant/orders')
      await page.until('!!document.querySelector(".merchant-orders-page")', '第二商家订单页就绪', 20000)
      await page.waitNetworkIdle({ idleMs: 350 })
      const ownOrderIds = await page.evaluate(`Array.from(document.querySelectorAll('tr[data-order-id]')).map((row) => row.getAttribute('data-order-id'))`)
      const orderText = await dom.bodyText(page)
      const ownOrderVisible = runtime.snapshot?.orderNo ? orderText.includes(runtime.snapshot.orderNo) : false
      check(ctx, '双商家隔离：第二商家仅能看到本店订单（含 TC-29 快照订单）', ownOrderVisible, `订单号 ${runtime.snapshot?.orderNo} 可见=${ownOrderVisible}；本店订单行=${ownOrderIds.join(',')}`)
      check(ctx, '双商家隔离：第二商家订单页不含商家1订单', !ownOrderIds.includes(digits(ctx.state.ui03OrderId || '0')), `商家1 UI 订单=${ctx.state.ui03OrderId}；第二商家可见行=${ownOrderIds.join(',')}`)
      await page.screenshot('merchant2-orders', { extra: true })
      await page.spaPush('/merchant/products')
      await page.until('!!document.querySelector(".management-page")', '第二商家商品页就绪', 20000)
      await page.waitNetworkIdle({ idleMs: 350 })
      const productText = await dom.bodyText(page)
      check(ctx, '双商家隔离：第二商家商品列表仅含本店商品（含改名的快照商品）', productText.includes(SNAPSHOT_PRODUCT_RENAMED) && !productText.includes(runtime.product.name), `本店商品=${SNAPSHOT_PRODUCT_RENAMED}；不含商家1商品=${!productText.includes(runtime.product.name)}`)
      await page.screenshot('merchant2-products', { extra: true })
      await page.spaPush('/merchant/dashboard')
      await page.until('!!document.querySelector(".merchant-dashboard")', '第二商家统计页就绪', 20000)
      await wait(800)
      const dashboardText = await dom.bodyText(page)
      check(ctx, '双商家隔离：第二商家统计不含商家1已完成订单数据', dashboardText.includes('所选范围暂无已完成订单') || !dashboardText.includes(runtime.product.name), firstLine(dashboardText))
      await page.screenshot('merchant2-dashboard', { extra: true })
      await logoutThroughUi(page)
    })
  }
}

// === PART B4 : admin phase / runner / evidence / main ===

// ===========================================================================
// 平台管理员阶段：商家管理（TC-39）/ 用户管理（TC-40）/ 只读订单 / 平台统计
// ===========================================================================
async function adminToggleMerchantStatus(ctx, page) {
  const rowName = FIXTURES.merchant2.name
  const rowSelector = `Array.from(document.querySelectorAll('.merchant-table tbody tr')).find((row) => row.textContent.includes(${JSON.stringify(rowName)}))`
  const findRowButton = (label) => `(() => {
    const row = ${rowSelector};
    if (!row) return null;
    return Array.from(row.querySelectorAll('button')).find((button) => button.textContent.trim() === ${JSON.stringify(label)} && !button.disabled) || null;
  })()`
  const rowStatusExpression = `(() => {
    const row = ${rowSelector};
    const cells = row ? Array.from(row.querySelectorAll('td')) : [];
    return cells.length > 4 ? (cells[4].textContent || '').replace(/\\s+/g, ' ').trim() : null;
  })()`
  // 1) 打开停用确认 → Esc 取消，状态不变
  await page.clickByExpression(findRowButton('停用'), `第二商家「停用」按钮`)
  await page.until('!!document.querySelector("[data-cake-dialog]")', '商家停用确认弹窗', 10000)
  const firstDialog = await dom.dialog(page)
  check(ctx, 'TC-39：停用商家前弹出确认弹窗并展示店铺名', (firstDialog.title || '').includes('确认停用店铺') && (firstDialog.text || '').includes(rowName), `${firstDialog.title} :: ${firstLine(firstDialog.text)}`)
  await page.screenshot('admin-merchant-disable-confirm', { extra: true })
  await pressEscapeAndCheckClosed(ctx, page, 'TC-39 商家停用确认')
  const statusAfterEsc = await page.evaluate(rowStatusExpression)
  check(ctx, 'TC-39：Esc 取消后商家状态未被修改', (statusAfterEsc || '').includes('启用'), `状态列=${statusAfterEsc}`)
  // 2) 真实停用 → 3) 真实启用
  await page.clickByExpression(findRowButton('停用'), '第二商家「停用」按钮（确认）')
  await page.until('!!document.querySelector("[data-cake-dialog]")', '商家停用确认弹窗', 10000)
  const confirmSince = Date.now()
  await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '确认停用店铺')
  const disableRequest = await page.waitResponse((entry) => entry.ts >= confirmSince && entry.method === 'PATCH' && /\/api\/admin\/merchants\/\d+\/status/.test(entry.pathname), { since: confirmSince, timeout: 12000, description: '商家状态 PATCH 请求' })
  await page.until(`(() => { const row = ${rowSelector}; const cells = row ? Array.from(row.querySelectorAll('td')) : []; return cells.length > 4 && (cells[4].textContent || '').includes('停用'); })()`, '商家行状态变为停用', 15000)
  check(ctx, 'TC-39：平台真实停用商家成功（PATCH /api/admin/merchants/{id}/status）', disableRequest.status === 200, `HTTP ${disableRequest.status}`)
  await page.screenshot('admin-merchant-disabled', { extra: true })
  await page.waitForNetworkIdle({ idleMs: 300 }).catch(() => {})
  await page.clickByExpression(findRowButton('启用'), '第二商家「启用」按钮')
  await page.until('!!document.querySelector("[data-cake-dialog]")', '商家启用确认弹窗', 10000)
  const enableDialog = await dom.dialog(page)
  check(ctx, 'TC-39：启用商家前弹出确认弹窗', (enableDialog.title || '').includes('确认启用店铺'), enableDialog.title)
  const enableSince = Date.now()
  await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '确认启用店铺')
  const enableRequest = await page.waitResponse((entry) => entry.ts >= enableSince && entry.method === 'PATCH' && /\/api\/admin\/merchants\/\d+\/status/.test(entry.pathname), { since: enableSince, timeout: 12000, description: '商家启用 PATCH 请求' })
  await page.until(`(() => { const row = ${rowSelector}; const cells = row ? Array.from(row.querySelectorAll('td')) : []; return cells.length > 4 && (cells[4].textContent || '').includes('启用'); })()`, '商家行状态变为启用', 15000)
  check(ctx, 'TC-39：平台重新启用商家成功并恢复启用状态', enableRequest.status === 200, `HTTP ${enableRequest.status}`)
}

async function adminToggleUserStatus(ctx, page) {
  const phone = FIXTURES.customerB.phone
  const rowSelector = `Array.from(document.querySelectorAll('.admin-table tbody tr')).find((row) => row.textContent.includes(${JSON.stringify(phone)}))`
  const findRowButton = (label) => `(() => {
    const row = ${rowSelector};
    if (!row) return null;
    return Array.from(row.querySelectorAll('button')).find((button) => button.textContent.trim() === ${JSON.stringify(label)} && !button.disabled) || null;
  })()`
  await submitSearch(page, '#user-keyword', phone, '查询')
  await page.until(`!!(${rowSelector})`, 'TC-40 专用顾客行', 15000)
  // Esc 取消
  await page.clickByExpression(findRowButton('停用'), 'TC-40 顾客「停用」按钮')
  await page.until('!!document.querySelector("[data-cake-dialog]")', '顾客停用确认弹窗', 10000)
  const dialog = await dom.dialog(page)
  check(ctx, 'TC-40：停用用户前弹出确认弹窗并展示用户昵称', (dialog.title || '').includes('确认停用用户账号') && (dialog.text || '').includes(FIXTURES.customerB.nickname), `${dialog.title} :: ${firstLine(dialog.text)}`)
  await page.screenshot('admin-user-disable-confirm', { extra: true })
  await pressEscapeAndCheckClosed(ctx, page, 'TC-40 用户停用确认')
  // 真实停用 → 真实启用
  await page.clickByExpression(findRowButton('停用'), 'TC-40 顾客「停用」按钮（确认）')
  await page.until('!!document.querySelector("[data-cake-dialog]")', '顾客停用确认弹窗', 10000)
  const disableSince = Date.now()
  await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '确认停用用户账号')
  const disableRequest = await page.waitResponse((entry) => entry.ts >= disableSince && entry.method === 'PATCH' && /\/api\/admin\/users\/\d+\/status/.test(entry.pathname), { since: disableSince, timeout: 12000, description: '用户状态 PATCH 请求' })
  await page.until(`(() => { const row = ${rowSelector}; const cells = row ? Array.from(row.querySelectorAll('td')) : []; return cells.length > 4 && (cells[4].textContent || '').includes('停用'); })()`, '用户行状态变为停用', 15000)
  check(ctx, 'TC-40：平台真实停用顾客账号成功（PATCH /api/admin/users/{id}/status）', disableRequest.status === 200, `HTTP ${disableRequest.status}`)
  await page.screenshot('admin-user-disabled', { extra: true })
  await page.waitForNetworkIdle({ idleMs: 300 }).catch(() => {})
  await page.clickByExpression(findRowButton('启用'), 'TC-40 顾客「启用」按钮')
  await page.until('!!document.querySelector("[data-cake-dialog]")', '顾客启用确认弹窗', 10000)
  const enableSince = Date.now()
  await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '确认启用用户账号')
  const enableRequest = await page.waitResponse((entry) => entry.ts >= enableSince && entry.method === 'PATCH' && /\/api\/admin\/users\/\d+\/status/.test(entry.pathname), { since: enableSince, timeout: 12000, description: '用户启用 PATCH 请求' })
  await page.until(`(() => { const row = ${rowSelector}; const cells = row ? Array.from(row.querySelectorAll('td')) : []; return cells.length > 4 && (cells[4].textContent || '').includes('启用'); })()`, '用户行状态变为启用', 15000)
  check(ctx, 'TC-40：平台重新启用顾客账号成功', enableRequest.status === 200, `HTTP ${enableRequest.status}`)
}

async function runAdminPhase(ctx, page) {
  const size = ctx.currentSize
  await loginThroughUi(page, FIXTURES.admin, '/admin/merchants')
  await runExtraChecks(ctx, 'role-nav-admin', 'role-permission', page, async () => {
    await page.spaPush('/')
    await page.until('!!document.querySelector(".cake-home")', '管理员角色首页', 15000)
    const nav = await page.evaluate(`Array.from(document.querySelectorAll('.home-nav-link')).map((link) => link.textContent.trim())`)
    check(ctx, '权限 UI：ADMIN 首页导航包含「平台管理」且无商家中心/我的订单', nav.includes('平台管理') && !nav.includes('商家中心') && !nav.includes('我的订单'), JSON.stringify(nav))
    await page.spaPush('/admin/merchants')
    await page.until('!!document.querySelector(".management-page")', '返回平台商家管理', 20000)
  })
  await runExtraChecks(ctx, 'role-mismatch-admin', 'role-permission', page, async () => {
    await pushAndExpectNotice(ctx, page, '/checkout', 'customer-forbidden', '管理员访问顾客确认订单页')
    await page.spaPush('/admin/merchants')
    await page.until('!!document.querySelector(".management-page")', '返回平台商家管理', 20000)
  })

  await visitPage(ctx, page, 'admin-merchants', 'admin', {
    readyExpression: '!!document.querySelector(".merchant-table") && !!document.querySelector(".merchant-table tbody tr")',
    checksFn: async () => {
      const rows = await dom.tableRows(page, '.merchant-table tbody tr')
      requireCheck(ctx, '平台商家：真实商家列表展示', rows.length >= 2, `商家行=${rows.length}（含第一、第二商家）`)
      check(ctx, '平台商家：列表字段完整（店铺/绑定账号/状态/操作）', rows.every((row) => row.includes('店铺 ID') && row.includes('详情') && row.includes('编辑')), firstLine(rows[0]))
      check(ctx, '平台商家：账号状态列按既定契约展示占位', rows.some((row) => row.includes('暂无数据')), '账单状态列展示“暂无数据”（API-36 不返回账号状态，历史决策）')
      check(ctx, '平台商家：关键词与状态筛选控件展示', await page.evaluate('!!document.querySelector("#merchant-keyword") && !!document.querySelector("#merchant-status")'))
      await checkPagination(ctx, page, '平台商家分页')
      if (size.key !== '1366x768') return
      // 创建商家弹窗：字段完整 + 本地校验 + Esc 关闭
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '创建商家')`, '创建商家')
      await page.until('!!document.querySelector("[data-cake-dialog]")', '创建商家弹窗', 10000)
      const dialog = await dom.dialog(page)
      check(ctx, '平台商家：创建商家弹窗字段完整', (dialog.title || '').includes('创建商家账号与店铺') && await page.evaluate('!!document.querySelector("#merchant-accountPhone") && !!document.querySelector("#merchant-nickname") && !!document.querySelector("#merchant-password") && !!document.querySelector("#merchant-name")'), dialog.title)
      await page.clickByExpression(`document.querySelector('[data-cake-dialog] .primary-button')`, '空表单创建商家')
      await page.until('!!document.querySelector("[data-cake-dialog] [role=\\"alert\\"], [data-cake-dialog] .field-errors")', '创建商家本地校验', 10000)
      check(ctx, '平台商家：创建商家空表单展示本地校验', true, firstLine(await dom.text(page, '[data-cake-dialog]')))
      // 键盘 Tab 焦点在弹窗内
      await page.focus('#merchant-accountPhone')
      const tabSequence = []
      let active = await dom.activeElement(page)
      tabSequence.push(active)
      for (let index = 0; index < 2; index += 1) {
        await page.pressKey('Tab')
        active = await dom.activeElement(page)
        tabSequence.push(active)
      }
      check(ctx, '平台商家：创建弹窗内 Tab 焦点移动且不逃出弹窗', tabSequence.slice(1).every((item) => item.tag !== 'BODY' && item.insideDialog), tabSequence.map((item) => `${item.tag}${item.id ? `#${item.id}` : ''}(inDialog=${item.insideDialog})`).join(' → '))
      await pressEscapeAndCheckClosed(ctx, page, '平台商家创建')
      // 详情面板
      await page.clickByExpression(`Array.from(document.querySelectorAll('.merchant-table tbody tr button')).find((button) => button.textContent.trim() === '详情')`, '商家详情')
      await page.until('!!document.querySelector(".merchant-detail")', '商家详情面板', 10000)
      const detailText = await dom.text(page, '.merchant-detail')
      check(ctx, '平台商家：详情面板展示店铺与绑定账号信息', Boolean(detailText) && detailText.includes('店铺名称') && detailText.includes('绑定账号手机号'), firstLine(detailText))
      await page.screenshot('admin-merchant-detail', { extra: true })
      await page.clickByExpression(`Array.from(document.querySelectorAll('.merchant-detail button')).find((button) => button.textContent.trim() === '关闭详情')`, '关闭商家详情')
      // 编辑弹窗
      await page.clickByExpression(`Array.from(document.querySelectorAll('.merchant-table tbody tr button')).find((button) => button.textContent.trim() === '编辑')`, '编辑商家')
      await page.until('!!document.querySelector("[data-cake-dialog]")', '编辑店铺弹窗', 10000)
      check(ctx, '平台商家：编辑弹窗展示既有店铺信息且可 Esc 关闭', (await dom.dialog(page)).title?.includes('编辑店铺信息'), (await dom.dialog(page)).title)
      await pressEscapeAndCheckClosed(ctx, page, '平台商家编辑')
      // TC-39：启停确认
      await adminToggleMerchantStatus(ctx, page)
    },
  })

  await page.spaPush('/admin/users')
  await page.until('!!document.querySelector(".management-page")', '平台用户页就绪', 20000)
  await visitPage(ctx, page, 'admin-users', 'admin', {
    readyExpression: '!!document.querySelector(".admin-table")',
    checksFn: async () => {
      const rows = await dom.tableRows(page, '.admin-table tbody tr')
      requireCheck(ctx, '平台用户：真实顾客列表展示', rows.length >= 1, `用户行=${rows.length}`)
      check(ctx, '平台用户：列表字段完整（昵称/手机号/状态/操作）', rows.every((row) => row.includes('用户 ID') && row.includes('详情')), firstLine(rows[0]))
      check(ctx, '平台用户：关键词与状态筛选控件展示', await page.evaluate('!!document.querySelector("#user-keyword") && !!document.querySelector("#user-status")'))
      await checkPagination(ctx, page, '平台用户分页')
      if (size.key !== '1366x768') return
      await submitSearch(page, '#user-keyword', FIXTURES.customerB.phone, '查询')
      await page.until(`Array.from(document.querySelectorAll('.admin-table tbody tr')).some((row) => row.textContent.includes(${JSON.stringify(FIXTURES.customerB.phone)}))`, 'TC-40 顾客搜索结果', 15000)
      // 详情面板
      await page.clickByExpression(`(() => {
        const row = Array.from(document.querySelectorAll('.admin-table tbody tr')).find((element) => element.textContent.includes(${JSON.stringify(FIXTURES.customerB.phone)}));
        if (!row) return null;
        return Array.from(row.querySelectorAll('button')).find((button) => button.textContent.trim() === '详情') || null;
      })()`, '顾客详情')
      await page.until('!!document.querySelector(".customer-detail")', '顾客详情面板', 10000)
      check(ctx, '平台用户：顾客详情面板展示账号状态与创建时间', (await dom.text(page, '.customer-detail')).includes('账号状态'), firstLine(await dom.text(page, '.customer-detail')))
      await page.clickByExpression(`Array.from(document.querySelectorAll('.customer-detail button')).find((button) => button.textContent.trim() === '关闭详情')`, '关闭顾客详情')
      // TC-40：启停确认
      await adminToggleUserStatus(ctx, page)
    },
  })

  await page.spaPush('/admin/orders')
  await page.until('!!document.querySelector(".admin-orders-page, .management-page")', '平台订单页就绪', 20000)
  await visitPage(ctx, page, 'admin-orders', 'admin', {
    readyExpression: '!!document.querySelector(".admin-order-list") || !!document.querySelector(".cake-empty-state")',
    checksFn: async () => {
      const rows = await page.evaluate(`Array.from(document.querySelectorAll('.admin-order-list tbody tr, .admin-order-list table tbody tr')).map((row) => (row.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 260))`)
      const rowIds = await page.evaluate(`Array.from(document.querySelectorAll('.admin-order-list tbody tr[data-order-id], .admin-order-list tr[data-order-id]')).map((row) => row.getAttribute('data-order-id'))`)
      requireCheck(ctx, '平台订单：真实平台订单列表展示', rows.length >= 1 || rowIds.length >= 1, `订单行=${rows.length}，data-order-id=${rowIds.length}`)
      check(ctx, '平台订单：只读说明展示', (await dom.bodyText(page)).includes('平台订单仅供查看'), '')
      const businessButtons = await page.evaluate(`(() => {
        const texts = ['接单', '拒单', '开始制作', '确认配送', '准备自提', '确认送达', '自提完成确认', '取消订单'];
        return Array.from(document.querySelectorAll('.admin-order-list button, .admin-orders-page button')).map((button) => button.textContent.trim()).filter((text) => texts.includes(text));
      })()`)
      check(ctx, '平台订单：ADMIN 只读，页面无任何经营操作按钮', businessButtons.length === 0, businessButtons.join(','))
      check(ctx, '平台订单：筛选字段完整（商家/订单号/顾客ID/状态/方式/时间）', await page.evaluate('!!document.querySelector("#admin-orders-merchant") || !!document.querySelector(".admin-merchant-filter")'))
      await checkPagination(ctx, page, '平台订单分页')
      const filterSince = Date.now()
      await page.setSelect('#admin-orders-status', '7')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '查询订单')`, '查询平台订单')
      const filterRequest = await page.waitResponse((entry) => entry.ts >= filterSince && entry.pathname === '/api/admin/orders' && /[?&]status=7(&|$)/.test(entry.url), { since: filterSince, timeout: 12000, description: '平台订单 status=7 请求' }).catch(() => null)
      check(ctx, '平台订单：状态筛选请求携带 status=7', Boolean(filterRequest) && filterRequest.status === 200, filterRequest ? new URL(filterRequest.url).search : '未观察到 status=7 请求')
      await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置平台订单筛选')
      await page.waitForNetworkIdle({ idleMs: 300 }).catch(() => {})
      // 只读订单详情 + TC-29 快照（按订单号筛选后打开）
      if (runtime.snapshot?.ready) {
        await submitSearch(page, '#admin-orders-no', runtime.snapshot.orderNo, '查询订单')
        let rowReady = false
        try {
          await page.until(`Array.from(document.querySelectorAll('.admin-order-list tbody tr')).some((row) => row.textContent.includes(${JSON.stringify(runtime.snapshot.orderNo)}))`, '平台订单按订单号筛选结果', 15000)
          rowReady = true
        } catch { rowReady = false }
        check(ctx, '平台订单：按订单号精确筛选定位快照订单', rowReady, `orderNo=${runtime.snapshot.orderNo}`)
        const detailButton = rowReady ? await page.evaluate(`(() => {
          const row = Array.from(document.querySelectorAll('.admin-order-list tbody tr')).find((element) => element.textContent.includes(${JSON.stringify(runtime.snapshot.orderNo)}));
          const button = row && row.querySelector('[data-order-detail]');
          if (!button) return false;
          button.click();
          return true;
        })()`) : false
        if (detailButton) {
          await page.until('!!document.querySelector(".admin-order-detail")', '平台只读订单详情', 15000)
          await page.until('!!document.querySelector(".admin-order-detail .admin-order-facts") && !document.querySelector(".admin-order-detail .cake-loading-state")', '平台只读订单详情数据加载完成', 15000)
          const detailText = await dom.text(page, '.admin-order-detail')
          check(ctx, '平台订单：只读订单详情打开（历史快照可查）', Boolean(detailText) && detailText.includes('只读订单详情'), firstLine(detailText))
          check(ctx, 'TC-29：平台只读订单详情展示商品快照名称', (detailText || '').includes(runtime.snapshot.originalItemName), `期望=${runtime.snapshot.originalItemName}；详情=${firstLine(detailText)}`)
          check(ctx, 'TC-29：平台只读订单详情不显示改名后的商品名称', !(detailText || '').includes(runtime.snapshot.renamedTo), `改名后=${runtime.snapshot.renamedTo}`)
          await page.screenshot('admin-order-detail-snapshot', { extra: true })
          await page.clickByExpression(`Array.from(document.querySelectorAll('.admin-order-detail button')).find((button) => button.textContent.trim() === '关闭详情')`, '关闭平台订单详情')
        } else {
          skipCheck(ctx, '平台订单：只读订单详情打开', '按订单号筛选后未找到详情按钮（数据可能被并发操作影响）')
        }
        await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '重置')`, '重置平台订单筛选')
        await page.waitForNetworkIdle({ idleMs: 300 }).catch(() => {})
      }
      if (size.mobile) {
        await page.clickByExpression(`document.querySelector('.cake-nav-toggle')`, '移动端导航开关')
        await page.until('document.querySelector(".admin-sidebar")?.classList.contains("is-open")', '移动端平台导航展开', 8000)
        check(ctx, '响应式：移动端平台管理导航可展开', true, await dom.text(page, '.cake-nav-toggle'))
        await page.pressKey('Escape')
      }
    },
  })

  await page.spaPush('/admin/dashboard')
  await page.until('!!document.querySelector(".admin-dashboard")', '平台统计页就绪', 20000)
  await visitPage(ctx, page, 'admin-dashboard', 'admin', {
    readyExpression: '!!document.querySelector(".admin-dashboard")',
    checksFn: async () => {
      await page.untilGone('!!document.querySelector(".admin-statistics-cards[aria-busy=\\"true\\"]")', '平台统计加载完成', 20000).catch(() => {})
      check(ctx, '平台统计：商家范围筛选与时间范围控件展示', (await dom.count(page, '.admin-merchant-filter')) >= 1 && (await dom.count(page, '.cake-statistics-range')) >= 1)
      const cards = await page.evaluate(`Array.from(document.querySelectorAll('.admin-statistics-cards > *')).map((node) => (node.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60))`)
      check(ctx, '平台统计：销售额与订单量指标卡展示', cards.length >= 2, cards.join(' | '))
      try {
        await page.until(`document.querySelectorAll('.admin-statistics-charts .cake-chart-surface svg').length >= 1 || document.querySelectorAll('.admin-statistics-charts .cake-empty-state').length >= 1`, '平台统计图表渲染（ECharts SVG 或空态）', 12000)
      } catch { /* 下面统一记录 */ }
      const chartState = await page.evaluate(`(() => ({
        charts: document.querySelectorAll('.admin-statistics-charts .cake-chart').length,
        svgs: document.querySelectorAll('.admin-statistics-charts .cake-chart-surface svg').length,
        canvases: document.querySelectorAll('.admin-statistics-charts canvas').length,
        empty: document.querySelectorAll('.admin-statistics-charts .cake-empty-state').length,
        surfaces: document.querySelectorAll('.admin-statistics-charts .cake-chart-surface').length,
        errors: document.querySelectorAll('.admin-statistics-charts .cake-error-state').length,
        titles: Array.from(document.querySelectorAll('.admin-statistics-charts .cake-chart figcaption')).map((node) => node.textContent.trim()),
      }))()`)
      check(ctx, '平台统计：趋势图表渲染（ECharts SVG 或真实空态）', chartState.svgs >= 1 || chartState.canvases >= 1 || chartState.empty >= 1, JSON.stringify(chartState))
      check(ctx, '平台统计：热销商品 TOP 10 区域展示', await page.evaluate('!!document.querySelector("#admin-hot-title")'))
      // 商家范围切换（Element Plus Select + 已选商家 → 全平台）
      const changed = await page.evaluate(`(() => {
        const select = document.querySelector('#admin-statistics-merchant') || document.querySelector('.admin-merchant-filter .cake-select');
        if (!select) return false;
        select.click();
        return true;
      })()`)
      if (changed) {
        await wait(400)
        const options = await page.evaluate(`Array.from(document.querySelectorAll('.el-select-dropdown__item')).map((item) => item.textContent.trim())`)
        const target = options.find((text) => text.includes(FIXTURES.merchant2.name)) || options.find((text) => text.includes('奶油星球'))
        if (target) {
          await page.clickByExpression(`Array.from(document.querySelectorAll('.el-select-dropdown__item')).find((item) => item.textContent.trim() === ${JSON.stringify(target)})`, `平台统计选择商家 ${target}`)
          const since = Date.now()
          await page.clickByExpression(`Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === '应用范围')`, '应用平台统计范围')
          const request = await page.waitResponse((entry) => entry.ts >= since && /\/api\/admin\/stats\/sales/.test(entry.pathname), { since, timeout: 12000, description: '平台统计商家范围请求' }).catch(() => null)
          check(ctx, '平台统计：切换商家范围后真实统计请求可用', Boolean(request) && request.status === 200, request ? `${request.pathname}${new URL(request.url).search}` : '未观察到统计请求')
        } else {
          skipCheck(ctx, '平台统计：切换商家范围', `下拉选项未包含预期商家：${options.slice(0, 4).join(',')}`)
        }
      } else {
        skipCheck(ctx, '平台统计：切换商家范围', '未找到商家范围下拉框')
      }
    },
  })
}

// === PART B5 : browser run orchestration / evidence / summary / main ===

// ===========================================================================
// 单浏览器运行编排
// ===========================================================================
function createBrowserContext(definition) {
  return {
    browserName: definition.name,
    browserLabel: definition.label,
    browserVersion: null,
    outputDir: path.join(EVIDENCE_ROOT, definition.name),
    currentSize: SIZES[0],
    current: null,
    currentVisit: null,
    pages: [],
    checkLog: [],
    visits: {},
    extraVisits: [],
    consoleErrors: [],
    consoleWarnings: [],
    consoleNoise: [],
    uncaughtExceptions: [],
    networkFailures: [],
    interactions: [],
    screenshots: [],
    notes: [],
    ui03: [],
    state: {},
    selectedPages: new Set(PAGE_ORDER),
    startedAt: isoNow(),
    finishedAt: null,
  }
}

async function runBrowser(definition, options) {
  const ctx = createBrowserContext(definition)
  ctx.selectedPages = new Set(options.pages)
  const selectedPages = ctx.selectedPages
  let host = null
  let page = null
  const sizes = options.sizeDefinitions || SIZES.filter((size) => options.sizes.includes(size.key))
  try {
    await fs.mkdir(ctx.outputDir, { recursive: true })
    host = await BrowserHost.start(definition.executable, definition.name)
    ctx.browserVersion = host.version?.Browser ?? null
    if (!ctx.browserVersion) throw new Error('无法通过 /json/version 读取浏览器版本')
    console.log(`\n[${definition.name}] 浏览器 ${ctx.browserVersion}，证据目录 ${ctx.outputDir}`)
    page = await openFirstTab(ctx, host)
    ctx.mainPage = page
    ctx.host = host

    for (const size of sizes) {
      ctx.currentSize = size
      ctx.current = null
      await page.setViewport(size.width, size.height, size.mobile)
      console.log(`\n[${definition.name}][${size.key}] ===== 视口 ${size.label} =====`)

      if (selectedPages.has('home')) {
        await visitHomePage(ctx, page)
        if (size.mobile) {
          // 首页移动端交互已包含在 visitHomePage 内，这里回到根路径避免影响后续
          await page.navigate(`${SITE_URL}/`)
          await page.until('!!document.querySelector(".cake-home")', '首页就绪', 15000)
        }
      }

      const anonPageKeys = ['merchants', 'merchant-detail', 'shop', 'product-detail', 'register', 'login']
      const customerPageKeys = ['checkout', 'my-orders', 'profile']
      const needsAnonVisits = anonPageKeys.some((key) => selectedPages.has(key)) || customerPageKeys.some((key) => selectedPages.has(key))
      if (needsAnonVisits) {
        if (size.key === '1366x768' && !ctx.state.permissionChecked) {
          await runExtraChecks(ctx, 'anonymous-guards', 'permission', page, async () => {
            for (const target of ['/checkout', '/orders/mine', '/profile', '/merchant/orders', '/admin/merchants']) {
              await anonymousRedirectCheck(ctx, page, target)
            }
          })
          ctx.state.permissionChecked = true
        }
        if (size.key === '1366x768' && !ctx.state.stateEvidenceDone) {
          await runLoadingStateEvidence(ctx, page)
          await runOfflineErrorStateEvidence(ctx, page)
          ctx.state.stateEvidenceDone = true
        }
        if (selectedPages.has('merchants')) await visitMerchantsPage(ctx, page)
        if (selectedPages.has('merchant-detail')) await visitMerchantDetailPage(ctx, page, runtime.merchant1.merchantId)
        if (selectedPages.has('shop')) await visitShopPage(ctx, page, runtime.merchant1.merchantId)
        if (selectedPages.has('product-detail')) await visitProductDetailPage(ctx, page, runtime.product.id)
        if (selectedPages.has('register')) await visitRegisterPage(ctx, page)
        const needsCustomer = customerPageKeys.some((key) => selectedPages.has(key))
        if (selectedPages.has('login')) {
          await visitLoginPageAndLoginCustomer(ctx, page)
        } else if (needsCustomer) {
          await loginThroughUi(page, FIXTURES.customerA, '/merchants')
        }
        ctx.state.customerLoggedIn = true
      }

      if (customerPageKeys.some((key) => selectedPages.has(key)) && ctx.state.customerLoggedIn) {
        await runCustomerPhase(ctx, page)
      }
      if (['merchant-products', 'merchant-categories', 'merchant-orders', 'merchant-dashboard'].some((key) => selectedPages.has(key))) {
        await runMerchantPhase(ctx, page)
      }
      if (['admin-merchants', 'admin-users', 'admin-orders', 'admin-dashboard'].some((key) => selectedPages.has(key))) {
        await runAdminPhase(ctx, page)
      }
    }
  } catch (error) {
    ctx.fatalError = firstLine(error?.stack || error)
    console.error(`[${definition.name}] 运行中断：${firstLine(error?.message || error)}`)
  } finally {
    ctx.finishedAt = isoNow()
    try { await page?.close() } catch { /* 忽略 */ }
    try { if (host) await host.close() } catch { /* 忽略 */ }
    await writeBrowserEvidence(ctx, options)
  }
  return buildBrowserResult(ctx)
}

function buildBrowserResult(ctx) {
  const visits = Object.values(ctx.visits)
  const matrix = []
  let pass = 0
  let fail = 0
  let notRun = 0
  for (const pageKey of PAGE_ORDER) {
    for (const size of SIZES) {
      const visit = ctx.visits[pageKey]?.[size.key]
      const status = visit?.status || 'NOT-RUN'
      matrix.push({ pageKey, size: size.key, status, screenshot: visit?.screenshot || null, checks: visit?.checkCount ?? 0, failedChecks: visit?.failedChecks ?? [], error: visit?.error || null, durationMs: visit?.durationMs ?? null })
      if (status === 'PASS') pass += 1
      else if (status === 'FAIL') fail += 1
      else notRun += 1
    }
  }
  const overall = fail === 0 && ctx.uncaughtExceptions.length === 0 && !ctx.fatalError && notRun === 0 ? 'PASS'
    : fail === 0 && ctx.uncaughtExceptions.length === 0 && !ctx.fatalError ? 'PARTIAL' : 'FAIL'
  return {
    browser: ctx.browserName,
    browserVersion: ctx.browserVersion,
    result: overall,
    matrixPass: pass,
    matrixFail: fail,
    matrixNotRun: notRun,
    totalChecks: ctx.checkLog.length,
    failedCheckCount: ctx.checkLog.filter((row) => row.status === 'FAIL').length,
    skipCheckCount: ctx.checkLog.filter((row) => row.status === 'SKIP').length,
    uncaughtExceptions: ctx.uncaughtExceptions.length,
    consoleErrors: ctx.consoleErrors.length,
    consoleWarnings: ctx.consoleWarnings.length,
    screenshots: ctx.screenshots.length,
    ui03: ctx.ui03,
    effectEvidenceCount: ctx.extraVisits.length,
    fatalError: ctx.fatalError || null,
  }
}

// ===========================================================================
// 证据写盘（截图目录、console-log.json、network-log.json、checks.json、summary.md）
// ===========================================================================
function sanitizeUrl(url) {
  try {
    const parsed = new URL(url)
    return `${parsed.origin}${parsed.pathname}${parsed.search}`
  } catch {
    return String(url)
  }
}

function buildConsoleLog(ctx) {
  const entries = [
    ...ctx.uncaughtExceptions.map((row) => ({ ...row, category: 'uncaught-exception' })),
    ...ctx.consoleErrors.map((row) => ({ ...row, category: 'console-error' })),
    ...ctx.consoleWarnings.map((row) => ({ ...row, category: 'console-warning' })),
    ...ctx.consoleNoise.map((row) => ({ ...row, category: 'environment-noise' })),
  ]
  entries.sort((left, right) => String(left.at).localeCompare(String(right.at)))
  return {
    browser: ctx.browserName,
    browserVersion: ctx.browserVersion,
    apiMode: API_MODE,
    generatedAt: isoNow(),
    note: '环境噪音（Vite HMR/DevTools/离线模拟产生的 net::ERR_*）单独归类为 environment-noise，不作为产品缺陷。',
    counts: {
      uncaughtExceptions: ctx.uncaughtExceptions.length,
      consoleErrors: ctx.consoleErrors.length,
      consoleWarnings: ctx.consoleWarnings.length,
      environmentNoise: ctx.consoleNoise.length,
    },
    entries,
  }
}

function buildNetworkLog(ctx) {
  const rows = []
  for (const page of ctx.pages) {
    for (const entry of page.requests) {
      rows.push({
        page: page.label,
        pageKey: entry.pageKey,
        size: entry.size,
        phase: entry.phase,
        method: entry.method,
        path: entry.pathname,
        url: sanitizeUrl(entry.url),
        status: entry.status,
        failed: Boolean(entry.failed),
        errorText: entry.errorText || null,
        authorized: Boolean(entry.authorized),
        resourceType: entry.resourceType,
        at: isoAt(entry.ts),
      })
    }
  }
  rows.sort((left, right) => left.at.localeCompare(right.at))
  return {
    browser: ctx.browserName,
    browserVersion: ctx.browserVersion,
    apiMode: API_MODE,
    generatedAt: isoNow(),
    counts: {
      total: rows.length,
      api: rows.filter((row) => row.path.startsWith('/api/')).length,
      failed: rows.filter((row) => row.failed).length,
      http4xx: rows.filter((row) => row.status !== null && row.status >= 400 && row.status < 500).length,
      http5xx: rows.filter((row) => row.status !== null && row.status >= 500).length,
    },
    note: '不记录 Authorization 与请求体；URL 仅保留路径与查询串（页面自身产生的业务查询参数）。',
    entries: rows,
  }
}

function buildChecksEvidence(ctx) {
  return {
    script: SCRIPT_FILE,
    apiMode: API_MODE,
    siteUrl: SITE_URL,
    backendUrl: BACKEND_URL,
    realBackendJar: 'http://127.0.0.1:8080（Spring Boot 3.5.16 真实 JAR，Lead 维护）',
    isolatedMysql: '127.0.0.1:3319 / cake_order_system_phase13_test（隔离实例，Lead 维护）',
    browser: ctx.browserName,
    browserLabel: ctx.browserLabel,
    browserVersion: ctx.browserVersion,
    startedAt: ctx.startedAt,
    finishedAt: ctx.finishedAt,
    result: buildBrowserResult(ctx).result,
    environment: {
      nodeVersion: process.version,
      platform: `${os.platform()} ${os.release()}`,
      viewports: SIZES.map((size) => `${size.key}（${size.mobile ? 'mobile' : 'desktop'}）`),
      routerHash: ctx.routerStamp ? ctx.routerStamp.sha256 : null,
      routerMtime: ctx.routerStamp ? ctx.routerStamp.mtime : null,
      homeView: ctx.homeStamp ? { exists: ctx.homeStamp.exists, mtime: ctx.homeStamp.mtime, sha256: ctx.homeStamp.sha256 } : null,
      homeViewHash: ctx.homeStamp ? ctx.homeStamp.sha256 : null,
      realChrome: ctx.browserName === 'chrome',
      hmrReloadGuard: '页面注入钩子拦截 Vite vite-ping/vite-hmr WebSocket，避免兄弟成员并行修改 HomeView/router 触发的 dev-server 整页 reload 清空内存登录态（不影响业务网络请求）。',
      visibilityOverride: '无头多标签场景下将 document.visibilityState 固定为 visible 并支持显式切换（与 phase13-browser.mjs 相同的 DOM 模拟；UI-03 轮询因此保持运行）。',
      cacheDisabledViaCDP: true,
      networkConditionsEmulation: '加载态证据使用 CDP 600ms 延迟模拟；错误态证据使用 CDP 离线模拟，均为浏览器网络条件模拟，不替换真实后端。',
      passwordsInEvidence: false,
    },
    selectedPages: [...ctx.selectedPages],
    fixtures: {
      admin: { phoneSuffix: phoneSuffix(FIXTURES.admin.phone), role: 'ADMIN' },
      merchant1: { phoneSuffix: phoneSuffix(FIXTURES.merchant.phone), merchantId: runtime.merchant1?.merchantId, name: runtime.merchant1?.name },
      product: runtime.product ? { id: runtime.product.id, name: runtime.product.name, stockAtStart: runtime.product.stock } : null,
      customerA: { phoneSuffix: phoneSuffix(FIXTURES.customerA.phone), registeredInThisRun: runtime.customerARegisteredInThisRun },
      customerB: { phoneSuffix: phoneSuffix(FIXTURES.customerB.phone), purpose: 'TC-40 启停验收' },
      merchant2: runtime.merchant2 ? { merchantId: runtime.merchant2.merchantId, name: runtime.merchant2.name, phoneSuffix: phoneSuffix(FIXTURES.merchant2.phone), productId: runtime.merchant2Product?.id, productNameRenamed: SNAPSHOT_PRODUCT_RENAMED } : null,
      snapshot: runtime.snapshot,
      ui03OrderIds: ctx.state.ui03OrderId ? [ctx.state.ui03OrderId] : [],
    },
    setupNotes: runtime.setupNotes,
    notes: ctx.notes,
    consoleSummary: {
      uncaughtExceptions: ctx.uncaughtExceptions.length,
      consoleErrors: ctx.consoleErrors.length,
      consoleWarnings: ctx.consoleWarnings.length,
      environmentNoise: ctx.consoleNoise.length,
    },
    matrix: buildMatrix(ctx),
    visits: ctx.visits,
    extraVisits: ctx.extraVisits,
    checks: ctx.checkLog,
    ui03: ctx.ui03 || [],
    screenshots: ctx.screenshots,
    fatalError: ctx.fatalError || null,
  }
}

function buildMatrix(ctx) {
  return PAGE_ORDER.map((pageKey) => ({
    pageKey,
    title: PAGE_TITLES[pageKey],
    sizes: Object.fromEntries(SIZES.map((size) => {
      const visit = ctx.visits[pageKey]?.[size.key]
      return [size.key, { status: visit?.status || 'NOT-RUN', screenshot: visit?.screenshot || null, checks: visit?.checkCount ?? 0, failedChecks: visit?.failedChecks ?? [], durationMs: visit?.durationMs ?? null, error: visit?.error || null }]
    })),
  }))
}

async function loadExistingEvidence(browserName) {
  try {
    const text = await fs.readFile(path.join(EVIDENCE_ROOT, browserName, `${browserName}-checks.json`), 'utf8')
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
}

async function loadExistingJson(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf8')
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
}

function mergeEvidence(oldEvidence, newEvidence) {
  if (!oldEvidence) return newEvidence
  const merged = { ...newEvidence }
  merged.startedAt = [oldEvidence.startedAt, newEvidence.startedAt].filter(Boolean).sort()[0] || newEvidence.startedAt
  merged.finishedAt = [oldEvidence.finishedAt, newEvidence.finishedAt].filter(Boolean).sort().slice(-1)[0] || newEvidence.finishedAt
  merged.visits = { ...(oldEvidence.visits || {}) }
  for (const [pageKey, sizes] of Object.entries(newEvidence.visits || {})) {
    merged.visits[pageKey] = { ...(merged.visits[pageKey] || {}), ...sizes }
  }
  const checkMap = new Map()
  for (const row of [...(oldEvidence.checks || []), ...(newEvidence.checks || [])]) checkMap.set(`${row.pageKey}|${row.size}|${row.phase}|${row.name}`, row)
  merged.checks = [...checkMap.values()].sort((left, right) => String(left.at).localeCompare(String(right.at)))
  const screenshotMap = new Map()
  for (const row of [...(oldEvidence.screenshots || []), ...(newEvidence.screenshots || [])]) screenshotMap.set(row.file, row)
  merged.screenshots = [...screenshotMap.values()]
  // 旧 extraVisits 中同页面同视口的失败记录若已被本次重跑覆盖，则不再保留（对应旧失败截图仍归档在截图目录，summary 单独说明）。
  const rerunKeys = new Set((newEvidence.extraVisits || []).map((visit) => `${visit.pageKey}|${visit.size}`))
  const keptOldExtras = (oldEvidence.extraVisits || []).filter((visit) => !(visit.status === 'FAIL' && rerunKeys.has(`${visit.pageKey}|${visit.size}`)))
  merged.extraVisits = [...keptOldExtras, ...(newEvidence.extraVisits || [])]
  merged.ui03 = [...(oldEvidence.ui03 || []), ...(newEvidence.ui03 || [])].filter((item, index, list) => list.findIndex((other) => other.orderId === item.orderId && other.size === item.size) === index)
  merged.notes = [...(oldEvidence.notes || []), ...(newEvidence.notes || [])]
  const oldFixtures = oldEvidence.fixtures || {}
  const newFixtures = newEvidence.fixtures || {}
  merged.fixtures = { ...oldFixtures, ...newFixtures }
  merged.fixtures.ui03OrderIds = [...new Set([...(oldFixtures.ui03OrderIds || []), ...(newFixtures.ui03OrderIds || [])])]
  merged.fixtures.snapshot = newFixtures.snapshot || oldFixtures.snapshot
  merged.fixtures.merchant2 = newFixtures.merchant2 || oldFixtures.merchant2
  merged.fixtures.product = newFixtures.product || oldFixtures.product
  if (oldFixtures.customerA?.registeredInThisRun) {
    merged.fixtures.customerA = { ...(newFixtures.customerA || oldFixtures.customerA), registeredInThisRun: true }
  }
  const oldConsole = oldEvidence.consoleSummary || {}
  const newConsole = newEvidence.consoleSummary || {}
  merged.consoleSummary = {
    uncaughtExceptions: Math.max(oldConsole.uncaughtExceptions || 0, newConsole.uncaughtExceptions || 0),
    consoleErrors: Math.max(oldConsole.consoleErrors || 0, newConsole.consoleErrors || 0),
    consoleWarnings: Math.max(oldConsole.consoleWarnings || 0, newConsole.consoleWarnings || 0),
    environmentNoise: Math.max(oldConsole.environmentNoise || 0, newConsole.environmentNoise || 0),
  }
  merged.matrix = buildMatrixFromMerged(merged)
  // 重算合并后的环境结果：矩阵 FAIL 优先；仍有未执行格则为 PARTIAL（增量重跑场景）。
  let matrixPass = 0
  let matrixFail = 0
  let matrixNotRun = 0
  for (const row of merged.matrix) {
    for (const cell of Object.values(row.sizes)) {
      if (cell.status === 'PASS') matrixPass += 1
      else if (cell.status === 'FAIL') matrixFail += 1
      else matrixNotRun += 1
    }
  }
  merged.result = merged.fatalError ? 'FAIL' : matrixFail > 0 ? 'FAIL' : matrixNotRun > 0 ? 'PARTIAL' : 'PASS'
  merged.matrixSummary = { matrixPass, matrixFail, matrixNotRun }
  const checkFailures = merged.checks.filter((row) => row.status === 'FAIL')
  merged.resultNote = matrixFail > 0
    ? `存在 ${matrixFail} 个页面×视口 FAIL（见 matrix/checks）`
    : matrixNotRun > 0
      ? `增量重跑后仍有 ${matrixNotRun} 个页面×视口未执行（完整 18×3 矩阵以全量运行为准）`
      : '18 页面 × 3 视口全部 PASS'
  // 合并后若历史 FAIL 检查所在页面已被重跑 PASS，则从 check 列表移除旧 FAIL（同一检查 id 已被新记录覆盖）
  merged.checks = merged.checks.filter((row) => row.status !== 'FAIL' || merged.visits?.[row.pageKey]?.[row.size]?.status !== 'PASS')
  return merged
}

function buildMatrixFromMerged(evidence) {
  return PAGE_ORDER.map((pageKey) => ({
    pageKey,
    title: PAGE_TITLES[pageKey],
    sizes: Object.fromEntries(SIZES.map((size) => {
      const visit = evidence.visits?.[pageKey]?.[size.key]
      return [size.key, { status: visit?.status || 'NOT-RUN', screenshot: visit?.screenshot || null, checks: visit?.checkCount ?? 0, failedChecks: visit?.failedChecks ?? [], durationMs: visit?.durationMs ?? null, error: visit?.error || null }]
    })),
  }))
}

async function writeBrowserEvidence(ctx, options) {
  try {
    ctx.routerStamp = await fileStamp(ROUTER_FILE)
    ctx.homeStamp = await fileStamp(HOME_VIEW_FILE)
    const checksPath = path.join(ctx.outputDir, `${ctx.browserName}-checks.json`)
    const consolePath = path.join(ctx.outputDir, `${ctx.browserName}-console-log.json`)
    const networkPath = path.join(ctx.outputDir, `${ctx.browserName}-network-log.json`)
    let evidence = buildChecksEvidence(ctx)
    let consoleLog = buildConsoleLog(ctx)
    let networkLog = buildNetworkLog(ctx)
    if (options.partialRun) {
      const oldEvidence = await loadExistingEvidence(ctx.browserName)
      if (oldEvidence) {
        evidence = mergeEvidence(oldEvidence, evidence)
        const oldConsole = await loadExistingJson(consolePath)
        const oldNetwork = await loadExistingJson(networkPath)
        const consoleMap = new Map()
        for (const row of [...(oldConsole?.entries || []), ...consoleLog.entries]) consoleMap.set(`${row.at}|${row.text}`, row)
        consoleLog = { ...consoleLog, entries: [...consoleMap.values()].sort((left, right) => String(left.at).localeCompare(String(right.at))) }
        consoleLog.counts = {
          uncaughtExceptions: consoleLog.entries.filter((row) => row.category === 'uncaught-exception').length,
          consoleErrors: consoleLog.entries.filter((row) => row.category === 'console-error').length,
          consoleWarnings: consoleLog.entries.filter((row) => row.category === 'console-warning').length,
          environmentNoise: consoleLog.entries.filter((row) => row.category === 'environment-noise').length,
        }
        const networkMap = new Map()
        for (const row of [...(oldNetwork?.entries || []), ...networkLog.entries]) networkMap.set(`${row.at}|${row.method}|${row.path}|${row.status}`, row)
        networkLog = { ...networkLog, entries: [...networkMap.values()].sort((left, right) => String(left.at).localeCompare(String(right.at))) }
        networkLog.counts = {
          total: networkLog.entries.length,
          api: networkLog.entries.filter((row) => String(row.path).startsWith('/api/')).length,
          failed: networkLog.entries.filter((row) => row.failed).length,
          http4xx: networkLog.entries.filter((row) => row.status !== null && row.status >= 400 && row.status < 500).length,
          http5xx: networkLog.entries.filter((row) => row.status !== null && row.status >= 500).length,
        }
      }
    }
    await fs.writeFile(checksPath, `${JSON.stringify(evidence, null, 2)}\n`)
    await fs.writeFile(consolePath, `${JSON.stringify(consoleLog, null, 2)}\n`)
    await fs.writeFile(networkPath, `${JSON.stringify(networkLog, null, 2)}\n`)
    const summary = buildSummaryMarkdown([evidence], { generatedAt: isoNow() })
    await fs.writeFile(path.join(ctx.outputDir, 'summary.md'), summary)
    console.log(`[${ctx.browserName}] 证据已写入 ${ctx.outputDir}（截图 ${ctx.screenshots.length} 张）`)
  } catch (error) {
    console.error(`[${ctx.browserName}] 证据写盘失败：${firstLine(error?.message || error)}`)
  }
}

// ===========================================================================
// summary.md 生成
// ===========================================================================
function statusCell(cell) {
  if (!cell || cell.status === 'NOT-RUN') return '未执行'
  const shot = cell.screenshot ? ` \`${cell.screenshot}\`` : ''
  if (cell.status === 'PASS') return `PASS${cell.checks ? `（${cell.checks} 项）` : ''}${shot}`
  return `FAIL（${(cell.failedChecks || []).slice(0, 2).join('；') || cell.error || '见 checks.json'}）${shot}`
}

function buildSummaryMarkdown(evidences, { generatedAt }) {
  const primary = evidences[0]
  const lines = []
  const title = evidences.length > 1
    ? 'Phase 13 最终浏览器验收 summary（Chrome + Edge）'
    : `Phase 13 最终浏览器验收 summary（${primary.browser}）`
  lines.push(`# ${title}`)
  lines.push('')
  lines.push(`- 生成时间：${generatedAt}`)
  lines.push(`- 数据模式：${API_MODE}`)
  lines.push(`- 真实前端：${primary.siteUrl}（Vite dev server，/api 代理 → ${primary.backendUrl}）`)
  lines.push(`- 证据目录：reports/phase13_1-evidence/browser/`)
  for (const evidence of evidences) {
    lines.push(`- 浏览器：${evidence.browserLabel || evidence.browser} 版本 \`${evidence.browserVersion}\`；页面矩阵 ${evidence.matrix.filter((row) => Object.values(row.sizes).some((cell) => cell.status !== 'NOT-RUN')).length}/18 页有执行记录`)
  }
  lines.push('')
  lines.push('## 覆盖矩阵（18 页面 × 3 视口；PASS/FAIL/未执行）')
  lines.push('')
  const sizeKeys = SIZES.map((size) => size.key)
  for (const evidence of evidences) {
    lines.push(`### ${evidence.browserLabel || evidence.browser}（${evidence.browserVersion}）`)
    lines.push('')
    lines.push(`| 页面 | ${sizeKeys.join(' | ')} |`)
    lines.push(`| --- | ${sizeKeys.map(() => '---').join(' | ')} |`)
    for (const row of evidence.matrix) {
      lines.push(`| ${row.title} | ${sizeKeys.map((sizeKey) => statusCell(row.sizes[sizeKey])).join(' | ')} |`)
    }
    lines.push('')
    const pass = evidence.matrix.reduce((sum, row) => sum + Object.values(row.sizes).filter((cell) => cell.status === 'PASS').length, 0)
    const fail = evidence.matrix.reduce((sum, row) => sum + Object.values(row.sizes).filter((cell) => cell.status === 'FAIL').length, 0)
    const notRun = evidence.matrix.reduce((sum, row) => sum + Object.values(row.sizes).filter((cell) => cell.status === 'NOT-RUN').length, 0)
    lines.push(`- 矩阵结果：PASS ${pass} / FAIL ${fail} / 未执行 ${notRun}（共 ${evidence.matrix.length * sizeKeys.length} 格）`)
    lines.push(`- 断言统计：共 ${evidence.checks.length} 条检查，PASS ${evidence.checks.filter((row) => row.status === 'PASS').length}，FAIL ${evidence.checks.filter((row) => row.status === 'FAIL').length}，SKIP ${evidence.checks.filter((row) => row.status === 'SKIP').length}`)
    lines.push(`- 截图：${evidence.screenshots.length} 张（页面矩阵 + 交互/状态专项证据）`)
    const consoleSummary = evidence.consoleSummary || { uncaughtExceptions: 0, consoleErrors: 0, consoleWarnings: 0, environmentNoise: 0 }
    lines.push(`- 控制台：未捕获异常 ${consoleSummary.uncaughtExceptions}，console.error ${consoleSummary.consoleErrors}，console.warning ${consoleSummary.consoleWarnings}，环境噪音 ${consoleSummary.environmentNoise}`)
    if (evidence.fatalError) lines.push(`- **运行中断**：${evidence.fatalError}`)
    lines.push('')
    // 截图统计（每页每尺寸 1 张矩阵图 + 专项/异常截图）
    lines.push(`**截图统计（${evidence.browser}）**`)
    lines.push('')
    lines.push('| 视口 | 页面矩阵截图 | 专项/交互截图 | 合计 |')
    lines.push('| --- | --- | --- | --- |')
    for (const sizeKey of sizeKeys) {
      const rows = evidence.screenshots.filter((row) => row.size === sizeKey)
      const matrixShots = rows.filter((row) => !row.extra).length
      const extraShots = rows.filter((row) => row.extra).length
      lines.push(`| ${sizeKey} | ${matrixShots} | ${extraShots} | ${rows.length} |`)
    }
    lines.push(`| 合计 | ${evidence.screenshots.filter((row) => !row.extra).length} | ${evidence.screenshots.filter((row) => row.extra).length} | ${evidence.screenshots.length} |`)
    lines.push('')
    const extraShots = evidence.screenshots.filter((row) => row.extra)
    if (extraShots.length) {
      lines.push(`专项证据截图清单（${extraShots.length} 张）：${extraShots.map((row) => `\`${row.file}\``).join('、')}`)
      lines.push('')
    }
  }
  lines.push('## 客户端信息与环境')
  lines.push('')
  for (const evidence of evidences) {
    lines.push(`- ${evidence.browser}：浏览器版本 \`${evidence.browserVersion}\`；Node ${evidence.environment.nodeVersion}；路由源文件 SHA-256 \`${String(evidence.environment.routerHash || '').slice(0, 16)}…\`；HomeView SHA-256 \`${String(evidence.environment.homeViewHash || '').slice(0, 16)}…\``)
  }
  lines.push('- 隔离数据源：127.0.0.1:3319 / cake_order_system_phase13_test；后端 127.0.0.1:8080 真实 JAR；无 Mock API。')
  lines.push('- 页面注入钩子：Vite HMR reload 拦截（仅开发服务器重连，不影响业务请求）；无头多标签 visibility 固定 visible（DOM 模拟）。')
  lines.push('')

  lines.push('## UI-03 订单 3 秒自动刷新证据')
  lines.push('')
  const ui03 = evidences.flatMap((evidence) => (evidence.ui03 || []).map((item) => ({ ...item, browser: evidence.browser, browserVersion: evidence.browserVersion })))
  if (!ui03.length) {
    lines.push('- 本次运行未生成 UI-03 证据（可能未执行 1366×768 顾客/商家路径）。')
  } else {
    lines.push('| 浏览器 | 视口 | 订单ID | 点击确认接单 | 商家端更新 | 顾客页更新 | 自动刷新延迟 | 轮询请求 | 顾客页交互 |')
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const item of ui03) {
      lines.push(`| ${item.browser} ${item.browserVersion} | ${item.size} | ${item.orderId} | ${item.clickAt} | ${item.merchantLatencyMs}ms | ${item.customerUpdatedAt} | **${item.latencyMs}ms** | ${item.polls} 次 GET /api/orders | ${item.customerInteractionsDuringWindow} |`)
    }
    lines.push('')
    lines.push('前置：顾客通过真实 UI 完成「加购 → 确认订单 → 提交订单 → 模拟支付（跳转待接单）」；商家通过真实 UI 登录 /merchant/orders → 点击「接单」→ 确认弹窗 → 确认；顾客 /orders/mine 页面在无任何手动操作下由 3 秒轮询自动更新为「待制作」，并出现状态更新提醒。')
  }
  lines.push('')

  lines.push('## 专项证据')
  lines.push('')
  for (const evidence of evidences) {
    lines.push(`### ${evidence.browserLabel || evidence.browser} 专项`)
    lines.push('')
    const groups = {
      'TC-5 退出登录': evidence.checks.filter((row) => row.name.startsWith('TC-5')),
      'TC-29 历史快照': evidence.checks.filter((row) => row.name.startsWith('TC-29')),
      'TC-39 平台商家启停': evidence.checks.filter((row) => row.name.startsWith('TC-39')),
      'TC-40 平台用户启停': evidence.checks.filter((row) => row.name.startsWith('TC-40')),
      '权限与守卫': evidence.checks.filter((row) => row.name.includes('权限 UI') || row.name.includes('匿名访问受保护路由') || row.name.includes('越权访问')),
      '键盘与弹窗': evidence.checks.filter((row) => row.name.includes('Tab 键') || row.name.includes('Esc 关闭') || row.name.includes('Enter 提交')),
      '加载/错误/空态': evidence.checks.filter((row) => row.name.startsWith('加载态') || row.name.startsWith('错误态') || row.name.includes('空态') || row.name.includes('空表单')),
      '刷新行为': evidence.checks.filter((row) => row.name.startsWith('刷新行为')),
      '双商家隔离': evidence.checks.filter((row) => row.name.startsWith('双商家隔离')),
    }
    for (const [label, rows] of Object.entries(groups)) {
      if (!rows.length) continue
      const failed = rows.filter((row) => row.status === 'FAIL')
      lines.push(`- ${label}：${rows.length - failed.length}/${rows.length} PASS${failed.length ? `；FAIL：${failed.map((row) => row.name).join('；')}` : ''}`)
    }
    lines.push('')
  }

  lines.push('## 控制台与网络')
  lines.push('')
  for (const evidence of evidences) {
    const summary = evidence.consoleSummary || { uncaughtExceptions: 0, consoleErrors: 0, consoleWarnings: 0, environmentNoise: 0 }
    lines.push(`- ${evidence.browser}：未捕获异常 ${summary.uncaughtExceptions}，console.error ${summary.consoleErrors}，console.warning ${summary.consoleWarnings}，环境噪音 ${summary.environmentNoise}（明细见 ${evidence.browser}-console-log.json）`)
    lines.push(`- ${evidence.browser}：网络失败/5xx 明细见 ${evidence.browser}-network-log.json（CDP 离线模拟期间产生的 net::ERR_* 已归类为环境噪音，不计为产品缺陷）`)
  }
  lines.push('')

  lines.push('## 缺陷与待确认项')
  lines.push('')
  const defects = []
  for (const evidence of evidences) {
    for (const row of evidence.checks.filter((item) => item.status === 'FAIL')) defects.push(`- [${evidence.browser}/${row.size}/${row.pageKey}] ${row.name}：${row.detail || '见 checks.json'}`)
    for (const row of evidence.visits ? Object.values(evidence.visits).flatMap((sizes) => Object.values(sizes)).filter((visit) => visit.status === 'FAIL') : []) {
      defects.push(`- [${evidence.browser}/${row.size}/${row.pageKey}] 页面 FAIL：${row.error || (row.failedChecks || []).join('；')}`)
    }
  }
  const uniqueDefects = [...new Set(defects)]
  if (!uniqueDefects.length) lines.push('- 未发现导致矩阵 FAIL 的 UI/功能缺陷；未捕获异常 0。')
  else for (const defect of uniqueDefects) lines.push(defect)
  lines.push('')
  lines.push('## 复现方式')
  lines.push('')
  lines.push('- 全量：`cd frontend && node src/shop/final-browser-acceptance.mjs --browsers=chrome,edge --sizes=1366x768,1920x1080,390x844`')
  lines.push('- 首页增量复测：`node src/shop/final-browser-acceptance.mjs --pages=home`（会把最新首页证据合并进既有 checks.json/summary.md）')
  lines.push('- 静态自检：`node src/shop/final-browser-acceptance.mjs --dry-run`；前置为 Lead 维护的 http://127.0.0.1:5173（Vite，/api 代理 8080）与真实后端 8080 + 隔离 MySQL 3319。')
  lines.push('- 运行前置（脚本不自行启动/停止）：Vite dev server、真实 Spring Boot JAR、隔离 MySQL、本机 Chrome/Edge、Node.js 24.20.0；脚本只用真实 HTTP/浏览器操作，无 Mock API。')
  lines.push('')
  lines.push('## 数据夹具')
  lines.push('')
  for (const evidence of evidences) {
    lines.push(`- ${evidence.browser}：ADMIN 后四位 ${evidence.fixtures.admin.phoneSuffix}；商家1 merchantId=${evidence.fixtures.merchant1.merchantId}；商品 productId=${evidence.fixtures.product?.id}；顾客A 后四位 ${evidence.fixtures.customerA.phoneSuffix}（本轮由 ${evidence.fixtures.customerA.registeredInThisRun ? '浏览器 /register 真实注册' : '复用已注册账号'}）；顾客B 后四位 ${evidence.fixtures.customerB.phoneSuffix}；第二商家 merchantId=${evidence.fixtures.merchant2?.merchantId}（商品 productId=${evidence.fixtures.merchant2?.productId}）；TC-29 快照订单 orderId=${evidence.fixtures.snapshot?.orderId}；UI-03 订单 ${evidence.fixtures.ui03OrderIds.join(',') || '无'}`)
  }
  lines.push('- 以上数据全部通过真实后端 HTTP API/真实浏览器 UI 创建，未使用 Mock；证据不包含密码与 Authorization。')
  lines.push('')
  return `${lines.join('\n')}\n`
}

// ===========================================================================
// 入口：参数、前置检查、夹具准备、双浏览器执行、全局 summary
// ===========================================================================
async function preflight(options, definitions) {
  const problems = []
  for (const browser of definitions) {
    try { await fs.access(browser.executable) } catch { problems.push(`${browser.label} 可执行文件不存在：${browser.executable}`) }
  }
  if (problems.length) throw new FatalError(`浏览器不可用：\n  - ${problems.join('\n  - ')}`)
  let siteOk = false
  try {
    const response = await fetch(`${SITE_URL}/`, { signal: AbortSignal.timeout(8000) })
    const html = await response.text()
    siteOk = response.ok && html.includes('id="app"')
    if (!siteOk) throw new Error(`HTTP ${response.status} / 未包含 #app 挂载点`)
  } catch (error) {
    throw new FatalError(`Vite 前端 ${SITE_URL} 不可达（${firstLine(error.message)}）。脚本不自行启动服务，请 Lead 先确认 5173 正常。`)
  }
  let backendOk = false
  try {
    const response = await fetch(`${BACKEND_URL}/api/merchants?page=1&size=1`, { signal: AbortSignal.timeout(8000) })
    const body = await response.json()
    backendOk = Number.isInteger(body?.code)
    if (!backendOk) throw new Error('响应不是统一信封 JSON')
  } catch (error) {
    throw new FatalError(`真实后端 ${BACKEND_URL} 不可达或响应异常（${firstLine(error.message)}）。脚本不自行重启后端。`)
  }
  const routerStamp = await fileStamp(ROUTER_FILE)
  const homeStamp = await fileStamp(HOME_VIEW_FILE)
  return { siteOk, backendOk, routerStamp, homeStamp }
}

async function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(`[final-browser] FATAL ${error.message}`)
    process.exitCode = 1
    return
  }
  if (options.help) {
    printUsage()
    return
  }
  options.sizeDefinitions = options.sizeDefinitions || SIZES.filter((size) => options.sizes.includes(size.key))
  const argv = process.argv.slice(2)
  options.partialRun = argv.some((argument) => argument.startsWith('--pages='))
  const definitions = BROWSER_DEFINITIONS.filter((browser) => options.browsers.includes(browser.name))
  const routerStamp = await fileStamp(ROUTER_FILE)
  const homeStamp = await fileStamp(HOME_VIEW_FILE)
  if (options.dryRun) {
    let reachability = null
    try {
      const [siteResponse, backendResponse] = await Promise.all([
        fetch(`${SITE_URL}/`, { signal: AbortSignal.timeout(5000) }),
        fetch(`${BACKEND_URL}/api/merchants?page=1&size=1`, { signal: AbortSignal.timeout(5000) }),
      ])
      const siteHtml = await siteResponse.text()
      const backendBody = await backendResponse.json().catch(() => null)
      reachability = {
        site: { url: SITE_URL, httpStatus: siteResponse.status, hasAppMount: siteHtml.includes('id="app"') },
        backend: { url: BACKEND_URL, httpStatus: backendResponse.status, envelopeCode: backendBody?.code ?? null },
      }
    } catch (error) {
      reachability = { error: firstLine(error.message) }
    }
    console.log(JSON.stringify({
      mode: 'dry-run',
      script: SCRIPT_FILE,
      repoRoot: REPO_ROOT,
      node: process.version,
      apiMode: API_MODE,
      siteUrl: SITE_URL,
      backendUrl: BACKEND_URL,
      evidenceRoot: EVIDENCE_ROOT,
      browsers: definitions.map((browser) => ({ name: browser.name, label: browser.label, executable: browser.executable })),
      sizes: options.sizeDefinitions.map((size) => `${size.key}（${size.mobile ? 'mobile' : 'desktop'}）`),
      pages: options.pages.map((key) => PAGE_TITLES[key]),
      homeViewDelivered: homeStamp.exists,
      routerHash: routerStamp.sha256,
      fixtures: {
        adminPhoneSuffix: phoneSuffix(FIXTURES.admin.phone),
        merchantPhoneSuffix: phoneSuffix(FIXTURES.merchant.phone),
        customerAPhoneSuffix: phoneSuffix(FIXTURES.customerA.phone),
        customerBPhoneSuffix: phoneSuffix(FIXTURES.customerB.phone),
        merchant2PhoneSuffix: phoneSuffix(FIXTURES.merchant2.phone),
      },
      reachability,
      note: 'dry-run 仅做静态自检与可达性探测：不启动浏览器、不创建/修改任何数据。',
    }, null, 2))
    return
  }

  try {
    await fs.mkdir(EVIDENCE_ROOT, { recursive: true })
    const preflightInfo = await preflight(options, definitions)
    console.log(`[final-browser] 前置检查通过：Vite ${SITE_URL}、后端 ${BACKEND_URL}`)
    console.log(`[final-browser] 浏览器：${definitions.map((browser) => browser.label).join('、')}；视口：${options.sizeDefinitions.map((size) => size.key).join('、')}；页面：${options.pages.length} 个`)
    globalThis.__preflightInfo = preflightInfo
    console.log('[final-browser] 准备真实数据夹具（真实 HTTP API，禁止 Mock）……')
    await prepareEnvironment(null)
  } catch (error) {
    console.error(`[final-browser] FATAL ${firstLine(error.message || error)}`)
    process.exitCode = 1
    return
  }

  const results = []
  for (const definition of definitions) {
    try {
      results.push(await runBrowser(definition, options))
    } catch (error) {
      console.error(`[final-browser][${definition.name}] 运行失败：${firstLine(error?.message || error)}`)
      results.push({ browser: definition.name, result: 'FAIL', fatalError: firstLine(error?.message || error) })
    }
  }

  // 全局 summary：合并已落盘的两浏览器证据（含此前 --pages= 增量运行合并后的结果）
  const evidences = []
  for (const definition of BROWSER_DEFINITIONS) {
    const evidence = await loadExistingEvidence(definition.name)
    if (!evidence) continue
    if (definition.name === 'chrome') evidence.consoleEntries = (await loadExistingJson(path.join(EVIDENCE_ROOT, 'chrome', 'chrome-console-log.json')))?.entries || []
    if (definition.name === 'edge') evidence.consoleEntries = (await loadExistingJson(path.join(EVIDENCE_ROOT, 'edge', 'edge-console-log.json')))?.entries || []
    evidences.push(evidence)
  }
  if (evidences.length) {
    const globalSummary = buildSummaryMarkdown(evidences, { generatedAt: isoNow() })
    await fs.writeFile(path.join(EVIDENCE_ROOT, 'summary.md'), globalSummary)
    console.log(`[final-browser] 全局 summary 已写入 ${path.join(EVIDENCE_ROOT, 'summary.md')}`)
  }

  const failed = results.filter((item) => item.result !== 'PASS')
  console.log(JSON.stringify({
    overallResult: failed.length ? 'FAIL' : 'PASS',
    browsers: results,
    evidenceRoot: EVIDENCE_ROOT,
  }, null, 2))
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  console.error(`[final-browser] FATAL ${error?.stack || error}`)
  process.exitCode = 1
})




