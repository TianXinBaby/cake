#!/usr/bin/env node
/**
 * Phase 13.1 / TC-37 专项验收脚本：Knife4j / OpenAPI 在线接口调试（真实后端 + 真实 Chrome/Edge）
 * ------------------------------------------------------------------------------------------
 * 目标环境（均由 Lead 维护，本脚本只读取、不启动/停止任何服务）：
 *   - 真实后端 JAR : http://127.0.0.1:8080（dev profile，隔离 MySQL 3319 功能库）
 *   - 接口文档     : {base}/doc.html、OpenAPI {base}/v3/api-docs、{base}/v3/api-docs/swagger-config
 *   - 隔离 MySQL   : 127.0.0.1:3319 / cake_order_system_phase13_1_test（严禁连接 3306）
 *   - 浏览器       : 本机真实 Chrome / Edge（--headless=new，Node 24 原生 WebSocket + CDP 驱动）
 *
 * 覆盖 TC-37 的 Knife4j/OpenAPI 子项：
 *   1) /doc.html、/v3/api-docs、/v3/api-docs/swagger-config 真实 HTTP 检查；原始 OpenAPI JSON 保存；
 *   2) 45 个 API（API-01～API-45）矩阵：期望 method/path/operationId/鉴权/tag ↔ OpenAPI 实际 ↔ 控制器源码路由；
 *   3) 真实 HTTP 权限检查：三角色登录、匿名公开接口、未认证 401、越权 403、三角色列表 200；
 *   4) 真实浏览器（Chrome + Edge）：打开 doc.html、截图首页/接口清单/调试面板；通过页面 UI 在线执行
 *      登录接口并捕获真实状态码+响应正文；用 Knife4j Authorize/全局参数能力配置 Authorization: Bearer <token>；
 *      再通过页面 UI 调试三角色受保护接口（ADMIN/MERCHANT/CUSTOMER → 200）、匿名 401、CUSTOMER 越权 403；
 *      每次页面调试都用 CDP Network 事件证明请求由页面发起，并记录 URL/method/status/响应体长度；
 *   5) 证据与清理：脱敏日志、权限记录、summary、按记录 ID 精确清理本脚本注册的 CUSTOMER 夹具。
 *
 * 命令（工作目录不限）：
 *   node frontend/src/shop/knife4j-acceptance.mjs                         # 完整执行（Chrome+Edge）+ 清理
 *   node frontend/src/shop/knife4j-acceptance.mjs --dry-run               # 只检查环境并打印计划
 *   node frontend/src/shop/knife4j-acceptance.mjs --browsers=chrome       # 只跑 Chrome（edge|both）
 *   node frontend/src/shop/knife4j-acceptance.mjs --browsers=both --no-cleanup
 *   node frontend/src/shop/knife4j-acceptance.mjs --out=<目录> --base=<后端地址>
 *
 * 退出码：全部必需项 PASS → 0；任一 FAIL/BLOCKED 或脚本异常 → 非 0。
 *
 * 安全边界：
 *  - 密码/JWT/DB 凭据只存在于进程内存；证据文件、截图、报告中一律脱敏
 *    （Authorization、password、token → ***REDACTED***；手机号 → 前 3 后 4 打码）；
 *  - 截图前对页面内敏感值（请求体密码、响应 JWT、请求头 Authorization、全局参数 token）做脱敏替换后截图，
 *    并在证据中标注 redacted=true（不影响证据真实性：页面确实显示过真实值，截图按安全要求打码）；
 *  - 不修改产品源码；不执行 Git 写操作；不启动/停止 8080/5173/3319；不连接 3306；
 *  - 只通过真实 POST /api/auth/register 注册本脚本专用 CUSTOMER 夹具（1396000xxxx 段），
 *    结束后按记录 ID 用隔离库 SQL 精确删除；不触碰既有种子数据。
 *  - 共享 ADMIN/MERCHANT 账号仅登录成功路径，不做连续失败登录（最多 2 次失败即中止）。
 */

import fs from 'node:fs/promises'
import fsSync, { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPT_FILE = fileURLToPath(import.meta.url)
const SCRIPT_DIR = path.dirname(SCRIPT_FILE)
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..', '..')

// ---------------------------------------------------------------------------
// 选项
// ---------------------------------------------------------------------------
function printUsage() {
  const source = `Knife4j/OpenAPI TC-37 专项验收（真实 HTTP + 真实 Chrome/Edge CDP）

用法：
  node frontend/src/shop/knife4j-acceptance.mjs [选项]

选项：
  --dry-run              只检查环境并打印计划，不注册夹具、不执行请求
  --browsers=LIST        chrome | edge | both（默认 both，可逗号分隔）
  --base=URL             后端地址（默认 http://127.0.0.1:8080，或 CAKE_BACKEND_URL）
  --out=DIR              证据输出目录（默认 reports/phase13_1-evidence/knife4j）
  --no-cleanup           保留本脚本注册的 CUSTOMER 夹具（调试用）
  --skip-browser         跳过浏览器在线调试（仅用于排障；跳过时结论不得为 PASS）
  --mysql=PATH           mysql.exe 路径（默认 C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe）
  --db-host=HOST         （默认 127.0.0.1）
  --db-port=PORT         （默认 3319）
  --db-name=NAME         （默认 cake_order_system_phase13_1_test）
  --help, -h             显示本帮助

环境变量（不写入任何证据）：
  CAKE_ADMIN_PASSWORD     ADMIN 账号 13800000000 的隔离测试密码（必需）
  CAKE_MERCHANT_PASSWORD  MERCHANT 账号 13900000001 的隔离测试密码（必需）
  CAKE_BACKEND_URL        等价于 --base
  CAKE_DB_HOST / CAKE_DB_PORT / CAKE_DB_NAME / CAKE_MYSQL
  CAKE_EVIDENCE_OUT       等价于 --out

退出码：全部必需检查 PASS → 0；否则 → 1。
`
  console.log(source)
}

function parseArgs(argv) {
  const opt = {
    base: (process.env.CAKE_BACKEND_URL || 'http://127.0.0.1:8080').replace(/\/+$/, ''),
    out: process.env.CAKE_EVIDENCE_OUT
      ? path.resolve(process.env.CAKE_EVIDENCE_OUT)
      : path.join(REPO_ROOT, 'reports', 'phase13_1-evidence', 'knife4j'),
    browsers: ['chrome', 'edge'],
    dryRun: false,
    noCleanup: false,
    skipBrowser: false,
    mysql: process.env.CAKE_MYSQL || 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe',
    dbHost: process.env.CAKE_DB_HOST || '127.0.0.1',
    dbPort: process.env.CAKE_DB_PORT || '3319',
    dbName: process.env.CAKE_DB_NAME || 'cake_order_system_phase13_1_test',
    help: false,
  }
  for (const raw of argv) {
    const arg = String(raw)
    if (arg === '--dry-run') opt.dryRun = true
    else if (arg === '--no-cleanup') opt.noCleanup = true
    else if (arg === '--skip-browser') opt.skipBrowser = true
    else if (arg === '--help' || arg === '-h') opt.help = true
    else if (arg.startsWith('--base=')) opt.base = arg.slice(7).replace(/\/+$/, '')
    else if (arg.startsWith('--out=')) {
      const value = arg.slice(6)
      opt.out = path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value)
    } else if (arg.startsWith('--browsers=')) {
      const requested = arg.slice(11).split(',').map((part) => part.trim().toLowerCase()).filter(Boolean)
      const allowed = new Set(['chrome', 'edge', 'both'])
      const unknown = requested.filter((item) => !allowed.has(item))
      if (unknown.length) throw new Error(`未知浏览器：${unknown.join(', ')}（只支持 chrome、edge、both）`)
      opt.browsers = requested.includes('both') ? ['chrome', 'edge'] : requested
    } else if (arg.startsWith('--mysql=')) opt.mysql = arg.slice(8)
    else if (arg.startsWith('--db-host=')) opt.dbHost = arg.slice(10)
    else if (arg.startsWith('--db-port=')) opt.dbPort = arg.slice(10)
    else if (arg.startsWith('--db-name=')) opt.dbName = arg.slice(10)
    else throw new Error(`未知参数：${arg}（使用 --help 查看用法）`)
  }
  return opt
}

let OPT
try {
  OPT = parseArgs(process.argv.slice(2))
} catch (error) {
  console.error(`参数错误：${error.message}`)
  process.exit(2)
}
if (OPT.help) {
  printUsage()
  process.exit(0)
}

// ---------------------------------------------------------------------------
// 全局常量与运行状态
// ---------------------------------------------------------------------------
const BASE = OPT.base
const DOC_HTML_URL = `${BASE}/doc.html`
const OPENAPI_URL = `${BASE}/v3/api-docs`
const SWAGGER_CONFIG_URL = `${BASE}/v3/api-docs/swagger-config`
const OUT_DIR = OPT.out
const BROWSER_DIR = path.join(OUT_DIR, 'browser')

const ADMIN_PHONE = '13800000000'
const MERCHANT_PHONE = '13900000001'
const ADMIN_PASSWORD = process.env.CAKE_ADMIN_PASSWORD || ''
const MERCHANT_PASSWORD = process.env.CAKE_MERCHANT_PASSWORD || ''
const CUSTOMER_PHONE_PREFIX = '1396000'
const RUN_TAG = `KJ${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}`

const BROWSER_DEFINITIONS = [
  { name: 'chrome', label: 'Chrome', executable: 'C:/Program Files/Google/Chrome/Application/chrome.exe' },
  { name: 'edge', label: 'Edge', executable: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' },
]
const BROWSER_BY_NAME = new Map(BROWSER_DEFINITIONS.map((item) => [item.name, item]))

const VIEWPORT = { width: 1600, height: 1000 }
const MENU_VIEWPORT = { width: 1680, height: 2600 }

const REDACTED = '***REDACTED***'
const CONSOLE_NOISE_PATTERNS = [
  /favicon/i,
  /DevTools failed to load source map/i,
  /net::ERR_ABORTED/i,
]

// 10 个需求模块（口径以负责人 Phase 13.1 任务书为准，2026-12-11 确认）：
// 1 用户认证与个人资料；2 公开商家与商品浏览；3 顾客订单及模拟支付；4 商家商品、分类和库存；
// 5 商家订单履约；6 商家销售统计；7 平台商家管理；8 平台用户管理；9 平台订单查询；10 平台销售统计。
// tag 名称必须与以下名称严格一致（后端已按此实现并由后端单测锁定）。
const EXPECTED_MODULES = [
  { key: 'M01', name: '用户认证与个人资料', apis: ['API-01', 'API-10', 'API-11', 'API-12', 'API-13', 'API-14'] },
  { key: 'M02', name: '公开商家与商品浏览', apis: ['API-02', 'API-15', 'API-16', 'API-33', 'API-34'] },
  { key: 'M03', name: '顾客订单及模拟支付', apis: ['API-06', 'API-23', 'API-24', 'API-25', 'API-26'] },
  { key: 'M04', name: '商家商品、分类和库存', apis: ['API-03', 'API-04', 'API-05', 'API-17', 'API-18', 'API-19', 'API-20', 'API-21', 'API-22', 'API-29', 'API-30', 'API-31'] },
  { key: 'M05', name: '商家订单履约', apis: ['API-07', 'API-08', 'API-27', 'API-28', 'API-41'] },
  { key: 'M06', name: '商家销售统计', apis: ['API-09', 'API-32'] },
  { key: 'M07', name: '平台商家管理', apis: ['API-35', 'API-36', 'API-37', 'API-38'] },
  { key: 'M08', name: '平台用户管理', apis: ['API-39', 'API-40'] },
  { key: 'M09', name: '平台订单查询', apis: ['API-42', 'API-43'] },
  { key: 'M10', name: '平台销售统计', apis: ['API-44', 'API-45'] },
]
const MODULE_BY_API = new Map()
for (const moduleDef of EXPECTED_MODULES) {
  for (const apiId of moduleDef.apis) MODULE_BY_API.set(apiId, moduleDef)
}

// 45 个真实接口清单（需求 5.2 / README「已实现接口」）
const EXPECTED_APIS = [
  { id: 'API-01', method: 'POST', path: '/api/auth/login', name: '三角色统一登录', auth: 'PUBLIC' },
  { id: 'API-02', method: 'GET', path: '/api/products', name: '匿名商品分页', auth: 'PUBLIC' },
  { id: 'API-03', method: 'POST', path: '/api/merchant/products', name: '新增商品', auth: 'MERCHANT' },
  { id: 'API-04', method: 'PUT', path: '/api/merchant/products/{id}', name: '编辑商品', auth: 'MERCHANT' },
  { id: 'API-05', method: 'DELETE', path: '/api/merchant/products/{id}', name: '删除商品', auth: 'MERCHANT' },
  { id: 'API-06', method: 'POST', path: '/api/orders', name: '顾客下单', auth: 'CUSTOMER' },
  { id: 'API-07', method: 'GET', path: '/api/merchant/orders', name: '商家订单分页', auth: 'MERCHANT' },
  { id: 'API-08', method: 'PATCH', path: '/api/merchant/orders/{id}/status', name: '商家推进订单状态', auth: 'MERCHANT' },
  { id: 'API-09', method: 'GET', path: '/api/merchant/stats/sales', name: '商家销售统计', auth: 'MERCHANT' },
  { id: 'API-10', method: 'POST', path: '/api/auth/register', name: '顾客注册', auth: 'PUBLIC' },
  { id: 'API-11', method: 'POST', path: '/api/auth/logout', name: '退出登录', auth: 'LOGIN' },
  { id: 'API-12', method: 'GET', path: '/api/users/me', name: '查询本人资料', auth: 'LOGIN' },
  { id: 'API-13', method: 'PATCH', path: '/api/users/me', name: '修改本人昵称', auth: 'LOGIN' },
  { id: 'API-14', method: 'PATCH', path: '/api/users/me/password', name: '修改本人密码', auth: 'LOGIN' },
  { id: 'API-15', method: 'GET', path: '/api/products/{id}', name: '公开商品详情', auth: 'PUBLIC' },
  { id: 'API-16', method: 'GET', path: '/api/categories', name: '公开分类查询', auth: 'PUBLIC' },
  { id: 'API-17', method: 'GET', path: '/api/merchant/products', name: '商家商品分页', auth: 'MERCHANT' },
  { id: 'API-18', method: 'GET', path: '/api/merchant/products/{id}', name: '商家商品详情', auth: 'MERCHANT' },
  { id: 'API-19', method: 'GET', path: '/api/merchant/categories', name: '商家分类查询', auth: 'MERCHANT' },
  { id: 'API-20', method: 'POST', path: '/api/merchant/categories', name: '新增分类', auth: 'MERCHANT' },
  { id: 'API-21', method: 'PUT', path: '/api/merchant/categories/{id}', name: '编辑分类', auth: 'MERCHANT' },
  { id: 'API-22', method: 'DELETE', path: '/api/merchant/categories/{id}', name: '删除分类', auth: 'MERCHANT' },
  { id: 'API-23', method: 'GET', path: '/api/orders', name: '本人订单分页', auth: 'CUSTOMER' },
  { id: 'API-24', method: 'GET', path: '/api/orders/{id}', name: '本人订单详情', auth: 'CUSTOMER' },
  { id: 'API-25', method: 'POST', path: '/api/orders/{id}/payment', name: '模拟支付', auth: 'CUSTOMER' },
  { id: 'API-26', method: 'POST', path: '/api/orders/{id}/cancel', name: '顾客取消订单', auth: 'CUSTOMER' },
  { id: 'API-27', method: 'GET', path: '/api/merchant/orders/{id}', name: '商家订单详情', auth: 'MERCHANT' },
  { id: 'API-28', method: 'POST', path: '/api/merchant/orders/{id}/cancel', name: '商家取消订单', auth: 'MERCHANT' },
  { id: 'API-29', method: 'PATCH', path: '/api/merchant/products/{id}/stock', name: '调整库存', auth: 'MERCHANT' },
  { id: 'API-30', method: 'PATCH', path: '/api/merchant/products/{id}/status', name: '商品上下架', auth: 'MERCHANT' },
  { id: 'API-31', method: 'PATCH', path: '/api/merchant/categories/{id}/status', name: '分类启停', auth: 'MERCHANT' },
  { id: 'API-32', method: 'GET', path: '/api/merchant/stats/hot-products', name: '商家热销排行', auth: 'MERCHANT' },
  { id: 'API-33', method: 'GET', path: '/api/merchants', name: '公开商家分页', auth: 'PUBLIC' },
  { id: 'API-34', method: 'GET', path: '/api/merchants/{id}', name: '公开商家详情', auth: 'PUBLIC' },
  { id: 'API-35', method: 'GET', path: '/api/admin/merchants', name: '平台商家分页', auth: 'ADMIN' },
  { id: 'API-36', method: 'POST', path: '/api/admin/merchants', name: '平台创建商家', auth: 'ADMIN' },
  { id: 'API-37', method: 'PUT', path: '/api/admin/merchants/{id}', name: '平台编辑店铺', auth: 'ADMIN' },
  { id: 'API-38', method: 'PATCH', path: '/api/admin/merchants/{id}/status', name: '平台启停店铺', auth: 'ADMIN' },
  { id: 'API-39', method: 'GET', path: '/api/admin/users', name: '平台用户分页', auth: 'ADMIN' },
  { id: 'API-40', method: 'PATCH', path: '/api/admin/users/{id}/status', name: '平台启停用户', auth: 'ADMIN' },
  { id: 'API-41', method: 'POST', path: '/api/merchant/orders/{id}/accept', name: '商家接单', auth: 'MERCHANT' },
  { id: 'API-42', method: 'GET', path: '/api/admin/orders', name: '平台订单分页', auth: 'ADMIN' },
  { id: 'API-43', method: 'GET', path: '/api/admin/orders/{id}', name: '平台订单详情', auth: 'ADMIN' },
  { id: 'API-44', method: 'GET', path: '/api/admin/stats/sales', name: '平台销售统计', auth: 'ADMIN' },
  { id: 'API-45', method: 'GET', path: '/api/admin/stats/hot-products', name: '平台热销排行', auth: 'ADMIN' },
]
const EXPECTED_BY_ID = new Map(EXPECTED_APIS.map((item) => [item.id, item]))
if (EXPECTED_APIS.length !== 45) throw new Error(`内部错误：期望 API 数为 ${EXPECTED_APIS.length}，应为 45`)

const DOC_PATH_PATTERNS = [
  /^\/v3\/api-docs(\/.*)?$/i,
  /^\/doc\.html$/i,
  /^\/swagger-ui(\/.*)?$/i,
  /^\/webjars(\/.*)?$/i,
  /^\/favicon\.ico$/i,
  /^\/error$/i,
  /^\/actuator(\/.*)?$/i,
]

// ---------------------------------------------------------------------------
// 运行状态（全部内存态；不写敏感值）
// ---------------------------------------------------------------------------
const RUN = {
  startedAt: new Date().toISOString(),
  logLines: [],
  httpLog: [],
  httpChecks: [],
  apiMatrix: null,
  openapi: null,
  openapiInfo: null,
  controllerRoutes: null,
  tokens: {}, // role -> raw token（仅内存）
  customer: null, // 本脚本注册的 CUSTOMER 夹具
  browserRuns: [],
  checks: [], // 汇总检查：{id, group, label, expected, actual, status, evidence}
  defects: [],
  notes: [],
  attempts: [],
  cleanup: { performed: false, deleted: [], errors: [], counts: {} },
}

const runStartedMs = Date.now()
function log(message) {
  const line = String(message ?? '')
  RUN.logLines.push(line)
  console.log(line)
}
function nowIso() { return new Date().toISOString() }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)) }
function firstLine(value) { return String(value ?? '').split(/\r?\n/)[0].slice(0, 500) }
function truncate(value, max = 400) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, max)}…` : text
}
function safeFile(value) { return String(value).replace(/[^a-zA-Z0-9._-]+/g, '-') }
function sha256(value) { return crypto.createHash('sha256').update(String(value)).digest('hex') }
function isJwtLike(value) { return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(value || '')) }
function maskPhoneValue(phone) {
  const text = String(phone ?? '')
  return /^\d{11}$/.test(text) ? `${text.slice(0, 3)}****${text.slice(-4)}` : text
}
// 需求模块 tag 名称归一化：允许 OpenAPI tag 带「1. / 2. / 1、」等序号前缀（后端实际实现为 "1. 用户认证与个人资料"）
function normalizeTagName(tag) {
  return String(tag || '').replace(/^\s*\d+\s*[.、．)]\s*/, '').trim()
}
function redactText(input) {
  let text = String(input ?? '')
  text = text.replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, 'eyJ***REDACTED***')
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1***REDACTED***')
  text = text.replace(/("(?:password|oldPassword|newPassword|token|accessToken|refreshToken)"\s*:\s*")[^"]*(")/gi, '$1***REDACTED***$2')
  // 兼容 springdoc 将 example 序列化为 JSON 字符串（转义引号）的情形
  text = text.replace(/(\\"(?:password|oldPassword|newPassword|token|accessToken|refreshToken)\\"\s*:\s*\\")[^"\\]*(\\")/gi, '$1***REDACTED***$2')
  // 文档示例中的密码样式字面量（如 Admin#Cake2026 / Customer#2026 / Merchant#2026）
  text = text.replace(/\b(?:Admin|Merchant|Customer|User|Test|Demo)[#@][A-Za-z0-9@#$%^&*._!-]{3,}\b/g, '***REDACTED***')
  text = text.replace(/\b1[3-9]\d{9}\b/g, (match) => maskPhoneValue(match))
  return text
}
const SENSITIVE_KEYS = /^(password|oldPassword|newPassword|token|accessToken|refreshToken|authorization|secret|tokenType|jwt)$/i
function redactValue(value, key = null) {
  if (key && SENSITIVE_KEYS.test(key)) return REDACTED
  if (Array.isArray(value)) return value.map((item) => redactValue(item))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [childKey, childValue] of Object.entries(value)) out[childKey] = redactValue(childValue, childKey)
    return out
  }
  if (typeof value === 'string') return redactText(value)
  return value
}
// 证据写盘前的二次脱敏：额外替换环境变量中的真实密码与内存中的 JWT（用于 openapi.json 等原始响应）
function redactSecretsInText(input) {
  let text = redactText(input)
  const secrets = [
    ADMIN_PASSWORD,
    MERCHANT_PASSWORD,
    RUN.customer && RUN.customer.password,
    ...Object.values(RUN.tokens || {}),
  ]
  for (const secret of secrets) {
    const value = String(secret || '')
    if (value.length > 5) text = text.split(value).join('***REDACTED***')
  }
  return text
}
function redactHeaders(headers) {
  const out = {}
  for (const [name, value] of Object.entries(headers || {})) {
    if (/authorization|cookie|token/i.test(name)) out[name] = REDACTED
    else out[name] = redactText(value)
  }
  return out
}
function summarizeJsonData(data) {
  if (data === null || data === undefined) return null
  if (Array.isArray(data)) return { kind: 'array', length: data.length }
  if (typeof data !== 'object') return { kind: typeof data, value: redactText(data) }
  const summary = { kind: 'object', keys: Object.keys(data).slice(0, 30) }
  if (Array.isArray(data.records)) summary.records = data.records.length
  if (typeof data.total === 'number') summary.total = data.total
  if (data.id !== undefined) summary.id = String(data.id)
  if (data.status !== undefined) summary.status = data.status
  if (data.role !== undefined) summary.role = data.role
  if (Array.isArray(data.items)) summary.items = data.items.length
  if (data.user && typeof data.user === 'object') summary.userRole = data.user.role
  return summary
}
function addCheck({ id, group, label, expected, actual, status = 'PASS', evidence = [] }) {
  const record = { id, group, label, expected, actual, status, evidence }
  RUN.checks.push(record)
  return record
}
function addDefect(kind, title, detail, evidence = []) {
  RUN.defects.push({ kind, title, detail: redactText(detail), evidence, at: nowIso() })
}
function addNote(text) {
  RUN.notes.push({ at: nowIso(), text: redactText(text) })
}

// ---------------------------------------------------------------------------
// 真实 HTTP 客户端（记录脱敏日志 http-log.jsonl 的原始数据）
// ---------------------------------------------------------------------------
let httpSeq = 0
async function httpRequest({
  label,
  method,
  urlPath,
  token = null,
  body = undefined,
  headers = {},
  timeoutMs = 20000,
  apiId = null,
  allowRedirect = true,
}) {
  const seq = ++httpSeq
  const url = /^https?:\/\//i.test(urlPath) ? urlPath : `${BASE}${urlPath}`
  const requestHeaders = { Accept: 'application/json, text/html;q=0.9, */*;q=0.8', ...headers }
  if (token) requestHeaders.Authorization = `Bearer ${token}`
  if (body !== undefined && body !== null && !requestHeaders['Content-Type']) requestHeaders['Content-Type'] = 'application/json'
  const startedMs = Date.now()
  let response = null
  let responseText = ''
  let transportError = null
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body === undefined || body === null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      redirect: allowRedirect ? 'follow' : 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    })
    responseText = await response.text()
  } catch (error) {
    transportError = `${error.name}: ${error.message}`
  }
  const durationMs = Date.now() - startedMs
  let json = null
  if (responseText) {
    try { json = JSON.parse(responseText) } catch { json = null }
  }
  const contentType = response ? String(response.headers.get('content-type') || '') : ''
  const entry = {
    ref: `http:#${seq}`,
    seq,
    ts: nowIso(),
    label,
    apiId,
    method,
    url: redactText(url),
    requestHeaders: redactHeaders(requestHeaders),
    requestBody: body === undefined || body === null ? null : redactValue(typeof body === 'string' ? body : body),
    status: response ? response.status : null,
    contentType,
    responseBytes: Buffer.byteLength(responseText, 'utf8'),
    responseSha256: responseText ? sha256(responseText) : null,
    responseSnippet: redactText(truncate(responseText, 400)),
    businessCode: json && typeof json.code !== 'undefined' ? json.code : null,
    msg: json && json.msg ? redactText(json.msg) : null,
    dataSummary: json ? summarizeJsonData(json.data) : null,
    durationMs,
    transportError,
  }
  RUN.httpLog.push(entry)
  return {
    ref: entry.ref,
    seq,
    url,
    status: response ? response.status : 0,
    ok: response ? response.ok : false,
    contentType,
    text: responseText,
    json,
    code: json && typeof json.code !== 'undefined' ? json.code : null,
    data: json ? json.data : null,
    transportError,
    durationMs,
    redirectLocation: response ? response.headers.get('location') : null,
    headers: response,
  }
}

// 简单 get/post 包装
function get(pathOrUrl, options = {}) { return httpRequest({ ...options, method: 'GET', urlPath: pathOrUrl }) }
function post(pathOrUrl, body, options = {}) { return httpRequest({ ...options, method: 'POST', urlPath: pathOrUrl, body }) }
function patch(pathOrUrl, body, options = {}) { return httpRequest({ ...options, method: 'PATCH', urlPath: pathOrUrl, body }) }

// ---------------------------------------------------------------------------
// 后端控制器源码静态路由扫描（矩阵第三维：实际控制器路由是否存在）
// ---------------------------------------------------------------------------
function scanControllerRoutes() {
  const root = path.join(REPO_ROOT, 'backend', 'src', 'main', 'java', 'com', 'cake', 'platform', 'controller')
  const files = []
  const walk = (dir) => {
    if (!existsSync(dir)) return
    for (const name of fsSync.readdirSync(dir)) {
      const full = path.join(dir, name)
      let stat
      try { stat = fsSync.statSync(full) } catch { continue }
      if (stat.isDirectory()) walk(full)
      else if (name.endsWith('.java')) files.push(full)
    }
  }
  walk(root)
  const routes = []
  for (const file of files) {
    const source = fsSync.readFileSync(file, 'utf8')
    if (!/@RestController/.test(source)) continue
    const classMatch = source.match(/@RequestMapping\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/)
    const classBase = classMatch ? classMatch[1] : ''
    const methodRegex = /@(Get|Post|Put|Patch|Delete)Mapping(?:\s*\(\s*(?:value\s*=\s*)?["']([^"']*)["']\s*\))?/g
    let match
    while ((match = methodRegex.exec(source)) !== null) {
      const method = match[1].toUpperCase()
      const suffix = match[2] || ''
      let fullPath = `${classBase}${suffix}`.replace(/\/{2,}/g, '/')
      if (!fullPath.startsWith('/')) fullPath = `/${fullPath}`
      if (fullPath.length > 1) fullPath = fullPath.replace(/\/+$/, '')
      routes.push({
        method,
        path: fullPath,
        file: path.relative(REPO_ROOT, file).replace(/\\/g, '/'),
        line: source.slice(0, match.index).split(/\r?\n/).length,
      })
    }
  }
  return routes
}
// ---------------------------------------------------------------------------
// OpenAPI JSON → 45 API 矩阵（期望 ↔ 实际 ↔ 控制器路由）
// ---------------------------------------------------------------------------
function isDocPath(apiPath) {
  return DOC_PATH_PATTERNS.some((pattern) => pattern.test(apiPath))
}
function collectOpenApiOperations(openapi) {
  const operations = []
  const paths = openapi && openapi.paths && typeof openapi.paths === 'object' ? openapi.paths : {}
  for (const [apiPath, pathItem] of Object.entries(paths)) {
    if (!pathItem || typeof pathItem !== 'object') continue
    for (const method of ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']) {
      const operation = pathItem[method]
      if (!operation || typeof operation !== 'object') continue
      operations.push({ method: method.toUpperCase(), path: apiPath, operation, pathItem })
    }
  }
  return operations
}
function buildOpenApiMatrix(openapi, controllerRoutes) {
  const generatedAt = nowIso()
  const globalSecurity = Array.isArray(openapi.security) ? openapi.security : []
  const allOperations = collectOpenApiOperations(openapi)
  const docOperations = allOperations.filter((item) => isDocPath(item.path))
  const businessOperations = allOperations.filter((item) => !isDocPath(item.path))
  const routeKey = new Map(controllerRoutes.map((route) => [`${route.method} ${route.path}`, route]))
  const operationIdSet = new Set()
  const rows = []
  for (const expected of EXPECTED_APIS) {
    const moduleDef = MODULE_BY_API.get(expected.id)
    const matches = businessOperations.filter((item) => item.path === expected.path && item.method === expected.method)
    const actual = matches[0] || null
    const reasons = []
    let status = 'PASS'
    const fail = (reason) => { reasons.push(reason); status = 'FAIL' }
    if (matches.length === 0) fail('OpenAPI 中未找到该 method+path 的 operation')
    if (matches.length > 1) fail(`OpenAPI 中同一 method+path 出现 ${matches.length} 个 operation`)
    let operationId = null
    let tags = []
    let summary = null
    let effectiveSecurity = []
    let parameters = []
    let hasRequestBody = false
    let hasQueryParameters = false
    let requestContentTypes = []
    let responseCodes = []
    if (actual) {
      operationId = actual.operation.operationId || null
      tags = Array.isArray(actual.operation.tags) ? actual.operation.tags : []
      summary = actual.operation.summary || null
      effectiveSecurity = Array.isArray(actual.operation.security) ? actual.operation.security : globalSecurity
      parameters = Array.isArray(actual.operation.parameters) ? actual.operation.parameters : []
      hasRequestBody = Boolean(actual.operation.requestBody)
      hasQueryParameters = parameters.some((parameter) => parameter && parameter.in === 'query')
      const content = actual.operation.requestBody && actual.operation.requestBody.content
      requestContentTypes = content && typeof content === 'object' ? Object.keys(content) : []
      responseCodes = Object.keys(actual.operation.responses || {})
      if (operationId !== expected.id) fail(`operationId 实际为 ${JSON.stringify(operationId)}，期望 ${expected.id}`)
      if (operationIdSet.has(operationId)) fail(`operationId 重复：${operationId}`)
      operationIdSet.add(operationId)
      if (tags.length === 0) fail('operation 未声明 tag')
      const secured = effectiveSecurity.some((requirement) => requirement && typeof requirement === 'object')
      if (expected.auth === 'PUBLIC' && secured) fail('公开接口在 OpenAPI 中错误声明了 security')
      if (expected.auth !== 'PUBLIC' && !secured) fail('受保护接口在 OpenAPI 中缺少 security（未声明 Bearer 要求）')
      if (expected.auth !== 'PUBLIC' && tags.length === 0) fail('受保护接口缺少 tag')
    }
    const controllerRoute = routeKey.get(`${expected.method} ${expected.path}`) || null
    if (!controllerRoute) fail('后端控制器源码中未找到该 method+path 路由')
    let conclusion = 'PASS'
    if (status === 'FAIL') conclusion = 'FAIL'
    else if (tags.length && moduleDef && !moduleDef.apis.includes(expected.id)) conclusion = 'FAIL'
    rows.push({
      apiId: expected.id,
      expectedName: expected.name,
      expectedMethod: expected.method,
      expectedPath: expected.path,
      expectedAuth: expected.auth,
      expectedModule: moduleDef ? moduleDef.key : null,
      expectedModuleName: moduleDef ? moduleDef.name : null,
      controllerRouteExists: Boolean(controllerRoute),
      controllerRouteFile: controllerRoute ? controllerRoute.file : null,
      controllerRouteLine: controllerRoute ? controllerRoute.line : null,
      openapiFound: Boolean(actual),
      actualMethod: actual ? actual.method : null,
      actualPath: actual ? actual.path : null,
      operationId,
      tags,
      summary,
      secured: actual ? effectiveSecurity.some((requirement) => requirement && typeof requirement === 'object') : null,
      securityRequirementKeys: actual ? effectiveSecurity.flatMap((requirement) => Object.keys(requirement || {})) : [],
      parameterCount: parameters.length,
      hasQueryParameters,
      hasRequestBody,
      requestContentTypes,
      responseCodes,
      conclusion,
      reasons,
    })
  }
  // tag / 模块分组一致性
  const tagNames = new Set()
  for (const operation of businessOperations) {
    for (const tag of (operation.operation.tags || [])) tagNames.add(tag)
  }
  const moduleGrouping = []
  for (const moduleDef of EXPECTED_MODULES) {
    const actualTagSet = new Set()
    for (const apiId of moduleDef.apis) {
      const row = rows.find((item) => item.apiId === apiId)
      if (!row) continue
      if (row.tags.length) actualTagSet.add(row.tags[0])
    }
    const actualTags = [...actualTagSet].sort()
    const singleTag = actualTagSet.size === 1
    const nameMatches = singleTag && normalizeTagName(actualTags[0]) === moduleDef.name
    moduleGrouping.push({
      moduleKey: moduleDef.key,
      moduleName: moduleDef.name,
      expectedApis: moduleDef.apis,
      actualTags,
      singleTag,
      nameMatches,
      conclusion: nameMatches ? 'PASS' : 'FAIL',
    })
  }
  const tagGroupSets = new Map()
  for (const row of rows) {
    const tag = row.tags && row.tags[0]
    if (!tag) continue
    if (!tagGroupSets.has(tag)) tagGroupSets.set(tag, [])
    tagGroupSets.get(tag).push(row.apiId)
  }
  const expectedTagModules = []
  let tagPartitionMatches = tagGroupSets.size === 10
  for (const moduleDef of EXPECTED_MODULES) {
    const actualTagKey = [...tagGroupSets.keys()].find((tag) => normalizeTagName(tag) === moduleDef.name)
    const actualApis = actualTagKey ? tagGroupSets.get(actualTagKey) : null
    const expectedApis = [...moduleDef.apis].sort()
    const apiSetMatches = Boolean(actualApis) && actualApis.slice().sort().join(',') === expectedApis.join(',')
    if (!apiSetMatches) tagPartitionMatches = false
    expectedTagModules.push({
      moduleKey: moduleDef.key,
      expectedTag: moduleDef.name,
      actualTag: actualTagKey || null,
      expectedApis,
      actualApis: actualApis ? actualApis.slice().sort() : null,
      tagExists: Boolean(actualApis),
      apiSetMatches,
    })
  }
  const unexpectedTags = [...tagGroupSets.keys()].filter((tag) => !EXPECTED_MODULES.some((moduleDef) => normalizeTagName(tag) === moduleDef.name))
  const businessOperationCount = businessOperations.length
  const businessPathCount = new Set(businessOperations.map((item) => item.path)).size
  const expectedUniquePathCount = new Set(EXPECTED_APIS.map((api) => api.path)).size
  const expectedPass = rows.every((row) => row.conclusion === 'PASS')
  const uniqueOperationIds = rows.map((row) => row.operationId).filter(Boolean)
  const duplicateOperationIds = uniqueOperationIds.filter((value, index, array) => array.indexOf(value) !== index)
  const matrix = {
    generatedAt,
    runTag: RUN_TAG,
    baseUrl: BASE,
    kind: 'TC-37 Knife4j/OpenAPI 45 API 矩阵',
    expectations: {
      apiCount: EXPECTED_APIS.length,
      moduleCount: EXPECTED_MODULES.length,
      modules: EXPECTED_MODULES.map((item) => ({ key: item.key, name: item.name, apis: item.apis })),
    },
    openapiOverview: {
      openapiVersion: openapi.openapi || null,
      apiDocsEndpoint: OPENAPI_URL,
      docHtmlEndpoint: DOC_HTML_URL,
      pathCount: Object.keys(openapi.paths || {}).length,
      operationCount: allOperations.length,
      businessPathCount,
      businessOperationCount,
      documentOperationCount: docOperations.length,
      documentPaths: [...new Set(docOperations.map((item) => item.path))],
      businessPaths: [...new Set(businessOperations.map((item) => item.path))].sort(),
      tagCount: tagNames.size,
      tags: [...tagNames],
      globalSecurity,
      securitySchemes: openapi.components && openapi.components.securitySchemes ? openapi.components.securitySchemes : {},
    },
    counts: {
      pass: rows.filter((row) => row.conclusion === 'PASS').length,
      fail: rows.filter((row) => row.conclusion === 'FAIL').length,
      total: rows.length,
      controllerRouteMissing: rows.filter((row) => !row.controllerRouteExists).length,
      openapiMissing: rows.filter((row) => !row.openapiFound).length,
      operationIdMismatch: rows.filter((row) => row.operationId !== row.apiId).length,
      securityMismatch: rows.filter((row) => row.reasons.some((reason) => reason.includes('security'))).length,
      duplicateOperationIds,
      expectedUniquePathCount,
    },
    moduleGrouping,
    tagPartition: {
      expectedModuleCount: EXPECTED_MODULES.length,
      actualTagCount: tagGroupSets.size,
      expectedModules: expectedTagModules,
      unexpectedTags,
      actualSets: [...tagGroupSets.entries()].map(([tag, apis]) => ({ tag, apis })),
      conclusion: tagGroupSets.size === 10 && tagPartitionMatches && unexpectedTags.length === 0 ? 'PASS' : 'FAIL',
    },
    rows,
    conclusion: expectedPass
      && businessOperationCount === 45
      && businessPathCount === expectedUniquePathCount
      && duplicateOperationIds.length === 0
      && tagGroupSets.size === 10
      && tagPartitionMatches
      && unexpectedTags.length === 0
      ? 'PASS' : 'FAIL',
  }
  return matrix
}

// ---------------------------------------------------------------------------
// 真实浏览器：单页面 CDP 客户端（Node 24 原生 WebSocket）
// ---------------------------------------------------------------------------
class Page {
  constructor(browserRun, label, targetId, ws) {
    this.browserRun = browserRun
    this.label = label
    this.targetId = targetId
    this.ws = ws
    this.serial = 0
    this.pending = new Map()
    this.network = []
    this.byRequestId = new Map()
    this.closed = false
    this.sendStartTs = 0
    this.ws.addEventListener('message', (event) => this.handleMessage(event))
  }

  static async connect(browserRun, label, targetId, wsUrl) {
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', () => reject(new Error(`页面 CDP WebSocket 连接失败：${wsUrl}`)), { once: true })
    })
    return new Page(browserRun, label, targetId, ws)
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
        let pathname = ''
        let fullUrl = String(request.url || '')
        try { pathname = new URL(fullUrl).pathname } catch { pathname = '' }
        const headers = request.headers || {}
        const authorization = Object.entries(headers).find(([name]) => String(name).toLowerCase() === 'authorization')
        const entry = {
          requestId: params.requestId,
          method: String(request.method || 'GET').toUpperCase(),
          url: fullUrl,
          pathname,
          resourceType: String(params.type || ''),
          ts: Date.now(),
          documentURL: String(params.documentURL || ''),
          initiatorType: params.initiator ? String(params.initiator.type || '') : '',
          hasAuthorizationHeader: Boolean(authorization && /^Bearer\s+/i.test(String(authorization[1]))),
          postDataSha256: request.postData ? sha256(request.postData) : null,
          postDataLength: request.postData ? Buffer.byteLength(request.postData) : 0,
          status: null,
          mimeType: '',
          failed: false,
          errorText: '',
          responseBody: null,
          responseBodyLength: null,
        }
        this.network.push(entry)
        this.byRequestId.set(params.requestId, entry)
        break
      }
      case 'Network.responseReceived': {
        const entry = this.byRequestId.get(params.requestId)
        if (entry) {
          entry.status = params.response?.status ?? null
          entry.mimeType = String(params.response?.mimeType || '')
        }
        break
      }
      case 'Network.loadingFailed': {
        const entry = this.byRequestId.get(params.requestId)
        if (entry) {
          entry.failed = true
          entry.errorText = String(params.errorText || '')
          this.browserRun.networkFailures.push({
            page: this.label,
            method: entry.method,
            pathname: entry.pathname,
            errorText: entry.errorText,
            at: nowIso(),
          })
        }
        break
      }
      case 'Runtime.exceptionThrown': {
        const details = params.exceptionDetails || {}
        const text = String(details.exception?.description || details.text || '未知异常')
        const record = { kind: 'uncaught-exception', text: firstLine(text), url: details.url || '', at: nowIso() }
        if (!CONSOLE_NOISE_PATTERNS.some((pattern) => pattern.test(text))) this.browserRun.consoleErrors.push(record)
        else this.browserRun.consoleNoise.push(record)
        break
      }
      case 'Runtime.consoleAPICalled': {
        const type = String(params.type || '')
        if (type !== 'error' && type !== 'warning') break
        const text = (params.args || []).map((argument) => argument.value ?? argument.description ?? '').join(' ').slice(0, 800)
        const record = { kind: `console.${type}`, text: firstLine(text), at: nowIso() }
        if (CONSOLE_NOISE_PATTERNS.some((pattern) => pattern.test(text))) this.browserRun.consoleNoise.push(record)
        else if (type === 'error') this.browserRun.consoleErrors.push(record)
        else this.browserRun.consoleWarnings.push(record)
        break
      }
      case 'Log.entryAdded': {
        const entry = params.entry || {}
        if (String(entry.level || '') === 'error') {
          this.browserRun.consoleNoise.push({ kind: `log-${entry.source || 'unknown'}`, text: firstLine(entry.text || ''), at: nowIso() })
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
    await this.send('Network.enable', { maxTotalBufferSize: 128 * 1024 * 1024, maxResourceBufferSize: 16 * 1024 * 1024 })
    try { await this.send('Log.enable') } catch { /* 可选 */ }
    try { await this.send('Network.setCacheDisabled', { cacheDisabled: true }) } catch { /* 非关键 */ }
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (result.exceptionDetails) {
      const description = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '页面执行异常'
      throw new Error(`[${this.label}] evaluate 异常：${firstLine(description)}`)
    }
    return result.result?.value
  }

  async evaluateOrNull(expression) {
    try { return await this.evaluate(expression) } catch { return null }
  }

  async until(expression, description, timeout = 20000) {
    const deadline = Date.now() + timeout
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return Date.now()
      } catch (error) { lastError = error }
      await sleep(100)
    }
    throw new Error(`等待超时：${description}${lastError ? `（最近错误：${firstLine(lastError.message)}）` : ''}`)
  }

  async navigate(url, { timeout = 40000 } = {}) {
    await this.send('Page.navigate', { url })
    await this.until('document.readyState === "complete" || document.readyState === "interactive"', `页面加载 ${url}`, timeout)
    await sleep(300)
  }

  async waitLoad() {
    await this.until('document.readyState === "complete"', 'document.readyState=complete', 40000)
  }

  async getResponseBody(requestId) {
    try {
      const result = await this.send('Network.getResponseBody', { requestId }, 15000)
      return { body: result.body ?? null, base64Encoded: Boolean(result.base64Encoded) }
    } catch {
      return { body: null, base64Encoded: false }
    }
  }

  async waitNetwork(predicate, { since = 0, timeout = 20000, description = '网络响应' } = {}) {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const hit = this.network.find((entry) => entry.ts >= since && predicate(entry) && (entry.status !== null || entry.failed))
      if (hit) return hit
      await sleep(80)
    }
    throw new Error(`${this.label}：等待 ${description} 超时（${timeout}ms）`)
  }

  async clickPoint(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x, y })
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x, y })
    await sleep(120)
  }

  async clickSelector(selector, description = selector) {
    await this.until(`!!document.querySelector(${JSON.stringify(selector)})`, `元素 ${selector}`, 20000)
    const point = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return null;
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: rect.width, height: rect.height };
    })()`)
    if (!point || point.width <= 0 || point.height <= 0) {
      const clicked = await this.evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.click(); return true })()`)
      if (!clicked) throw new Error(`无法点击元素：${description}`)
      this.browserRun.interactions.push({ kind: 'js-click-fallback', selector, description, at: Date.now() })
      return
    }
    await this.clickPoint(point.x, point.y)
    this.browserRun.interactions.push({ kind: 'mouse-click', selector, description, x: point.x, y: point.y, at: Date.now() })
  }

  // 在页面中找到满足表达式的元素，打标记后用真实鼠标点击
  async clickByExpression(findExpression, description) {
    const marker = `data-kj-mark-${++this.serial}`
    const found = await this.evaluate(`(() => {
      const element = (${findExpression});
      if (!element) return false;
      element.setAttribute(${JSON.stringify(marker)}, '1');
      return true;
    })()`)
    if (!found) throw new Error(`未找到可点击目标：${description}`)
    try {
      await this.clickSelector(`[${marker}="1"]`, description)
    } finally {
      await this.evaluateOrNull(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
    }
  }

  async screenshotTo(filePath) {
    const shot = await this.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    const buffer = Buffer.from(shot.data, 'base64')
    if (buffer.length < 2000) throw new Error(`截图内容过小，疑似空白：${filePath}（${buffer.length} bytes）`)
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, buffer)
    return buffer.length
  }

  async setViewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await sleep(200)
  }

  async close() {
    this.closed = true
    try { this.ws.close() } catch { /* 忽略 */ }
  }
}

// ---------------------------------------------------------------------------
// 浏览器进程 + 浏览器级 CDP
// ---------------------------------------------------------------------------
class BrowserHost {
  constructor(profileDir, browserName) {
    this.profileDir = profileDir
    this.browserName = browserName
    this.process = null
    this.port = null
    this.version = null
    this.browserWs = null
    this.serial = 0
    this.pending = new Map()
  }

  static async start(executable, browserName) {
    const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), `knife4j-${browserName}-`))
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
      '--window-size=1600,1000',
      'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    let port = null
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        const raw = await fs.readFile(path.join(this.profileDir, 'DevToolsActivePort'), 'utf8')
        port = Number(raw.split('\n')[0])
        if (port) break
      } catch { /* 浏览器启动中 */ }
      await sleep(100)
    }
    if (!port) throw new Error(`${this.browserName} 浏览器 CDP 端口未就绪（DevToolsActivePort 未生成）`)
    this.port = port
    const versionResponse = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(10000) })
    this.version = await versionResponse.json()
    this.browserWs = new WebSocket(this.version.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      this.browserWs.addEventListener('open', resolve, { once: true })
      this.browserWs.addEventListener('error', () => reject(new Error(`${this.browserName} 浏览器级 CDP 连接失败`)), { once: true })
    })
    this.browserWs.addEventListener('message', (event) => {
      let data
      try { data = JSON.parse(event.data) } catch { return }
      const call = this.pending.get(data.id)
      if (!call) return
      clearTimeout(call.timer)
      this.pending.delete(data.id)
      if (data.error) call.reject(new Error(`${this.browserName} CDP ${call.method} 失败：${JSON.stringify(data.error)}`))
      else call.resolve(data.result)
    })
  }

  bcdp(method, params = {}, timeout = 20000) {
    const id = ++this.serial
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`${this.browserName} 浏览器级 CDP ${method} 超时`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer, method })
      this.browserWs.send(JSON.stringify({ id, method: method, params }))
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
      } catch { /* 启动中 */ }
      await sleep(120)
    }
    throw new Error(`${this.browserName} 未找到可用的页面标签页`)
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

// ---------------------------------------------------------------------------
// 浏览器运行上下文与 Knife4j UI 自动化
// ---------------------------------------------------------------------------
function createBrowserRun(definition) {
  return {
    browser: definition.name,
    label: definition.label,
    executable: definition.executable,
    outputDir: path.join(BROWSER_DIR, definition.name),
    page: null,
    host: null,
    browserVersion: null,
    checks: [],
    attempts: [],
    screenshots: [],
    interactions: [],
    debugSessions: [],
    consoleErrors: [],
    consoleWarnings: [],
    consoleNoise: [],
    networkFailures: [],
    menu: null,
    language: null,
    pageLoginToken: null,
    authMechanism: null,
    authHeaderName: null,
    failure: null,
    conclusion: 'BLOCKED',
  }
}

function browserCheck(ctx, id, label, passed, detail, evidence = []) {
  const record = {
    id,
    label,
    status: passed ? 'PASS' : 'FAIL',
    detail: redactText(detail),
    evidence,
    at: nowIso(),
  }
  ctx.checks.push(record)
  addCheck({ id: `${ctx.browser}-${id}`, group: `browser:${ctx.browser}`, label, expected: 'PASS', actual: record.detail, status: record.status, evidence })
  return record
}
function browserAttempt(ctx, step, detail, status = 'INFO') {
  ctx.attempts.push({ step, status, detail: redactText(detail), at: nowIso() })
}

// 页面内注入脚本：安全读取 Vuex 菜单、组件编辑器等（只读/操作页面自身 UI）
const PAGE_HELPERS = `(() => {
  if (window.__knife4jAcceptHelpers) return;
  window.__knife4jAcceptHelpers = true;
  window.__kj = {
    findStore: function () {
      const root = document.querySelector('#app') && document.querySelector('#app').__vue__;
      if (!root) return null;
      const walk = (vm, depth) => {
        if (!vm || depth > 14) return null;
        if (vm.$store) return vm.$store;
        for (const child of (vm.$children || [])) { const found = walk(child, depth + 1); if (found) return found; }
        return null;
      };
      return walk(root, 0);
    },
    // 当前激活的接口 Tab 内容面板（Knife4j 多 Tab 时旧的调试面板仍留在 DOM，
    // 且嵌套的 .api-tab 内也有 tabpane-active，必须精确定位顶层激活面板）
    activeRoot: function () {
      const direct = document.querySelector('.knife4j-tab > .ant-tabs-content > .ant-tabs-tabpane-active, .knife4j-tab > .ant-tabs-content-holder > .ant-tabs-content > .ant-tabs-tabpane-active');
      if (direct) return direct;
      const all = Array.from(document.querySelectorAll('.knife4j-tab .ant-tabs-tabpane-active'));
      const topLevel = all.find((pane) => !(pane.parentElement && pane.parentElement.closest('.ant-tabs-tabpane')));
      return topLevel || all[0] || document;
    },
    menuState: function () {
      const store = this.findStore();
      const state = store ? store.state : null;
      const menuData = (state && state.globals && state.globals.menuData) || [];
      const flat = [];
      const walk = (items, parentName) => {
        for (const item of items || []) {
          if (item && item.children && item.children.length) walk(item.children, item.name || parentName);
          else if (item) flat.push({ key: item.key, name: item.name, path: item.path, method: item.method || null, url: item.url || null, parentName: parentName || null });
        }
      };
      walk(menuData, null);
      return {
        language: state && state.globals ? state.globals.language : null,
        title: state && state.globals && state.globals.swaggerCurrentInstance ? state.globals.swaggerCurrentInstance.title : null,
        topLevel: (menuData || []).map((item) => ({ name: item.name, path: item.path, childCount: (item.children || []).length })),
        flat: flat,
      };
    },
    editorValue: function (element) {
      try { if (element.env && element.env.editor) return element.env.editor.getValue(); } catch (error) {}
      try { if (element.__vue__ && element.__vue__.editor) return element.__vue__.editor.getValue(); } catch (error) {}
      try { const layer = element.querySelector('.ace_text-layer'); if (layer) return Array.from(layer.querySelectorAll('.ace_line')).map((line) => line.textContent).join('\\n'); } catch (error) {}
      return null;
    },
    setEditorValue: function (element, value) {
      try {
        if (element.env && element.env.editor) { element.env.editor.setValue(value, -1); element.env.editor.clearSelection && element.env.editor.clearSelection(); return true; }
      } catch (error) {}
      try {
        if (element.__vue__ && element.__vue__.editor) { element.__vue__.editor.setValue(value, -1); return true; }
      } catch (error) {}
      return false;
    },
    aceEditors: function () {
      const root = this.activeRoot();
      return Array.from(root.querySelectorAll('.ace_editor')).map((element, index) => {
        let readOnly = null;
        let value = null;
        try { if (element.env && element.env.editor) { readOnly = element.env.editor.getReadOnly(); value = element.env.editor.getValue(); } } catch (error) {}
        return { index: index, readOnly: readOnly, valueLength: value === null ? null : String(value).length, inResponse: Boolean(element.closest('.knife4j-debug-response')), inDebug: Boolean(element.closest('.knife4j-debug')), inTabs: Boolean(element.closest('.knife4j-debug-tabs')) };
      });
    },
    debugState: function () {
      const activeRoot = this.activeRoot();
      const debug = activeRoot.querySelector('.knife4j-debug');
      const status = activeRoot.querySelector('.knife4j-debug-status');
      const ace = Array.from(activeRoot.querySelectorAll('.knife4j-debug .ace_editor')).map((element) => {
        let readOnly = null; let value = null;
        try { if (element.env && element.env.editor) { readOnly = element.env.editor.getReadOnly(); value = element.env.editor.getValue(); } } catch (error) {}
        return { readOnly: readOnly, value: value, inResponse: Boolean(element.closest('.knife4j-debug-response')) };
      });
      const requestEditors = ace.filter((item) => !item.readOnly && item.value !== null);
      const responseEditors = ace.filter((item) => item.readOnly || item.inResponse);
      const responseLayer = activeRoot.querySelector('.knife4j-debug-response .ace_text-layer');
      const responseLayerText = responseLayer ? Array.from(responseLayer.querySelectorAll('.ace_line')).map((line) => line.textContent).join('\\n') : null;
      const tables = Array.from(activeRoot.querySelectorAll('.knife4j-debug .ant-table-tbody tr')).map((row) => {
        return Array.from(row.querySelectorAll('td')).map((cell) => {
          const inputs = Array.from(cell.querySelectorAll('input,textarea')).map((input) => ({ value: input.value, placeholder: input.placeholder || '' }));
          return { text: (cell.textContent || '').trim().slice(0, 200), inputs: inputs };
        });
      });
      const radios = Array.from(activeRoot.querySelectorAll('.knife4j-debug-request-content-type input[type=radio]')).map((radio) => ({ checked: Boolean(radio.checked), value: radio.value }));
      const urlInput = debug ? debug.querySelector('.ant-input-group .ant-input') : null;
      return {
        exists: Boolean(debug),
        activeTabTitle: (() => { const activeTab = document.querySelector('.knife4j-tab .ant-tabs-tab-active'); return activeTab ? (activeTab.innerText || '').replace(/\\s+/g, ' ').trim() : null; })(),
        statusText: status ? (status.innerText || status.textContent || '').trim() : null,
        requestEditors: requestEditors.map((item) => ({ value: item.value })),
        responseEditors: responseEditors.map((item) => ({ value: item.value })),
        responseLayerText: responseLayerText,
        tables: tables,
        requestRadios: radios,
        urlValue: urlInput ? urlInput.value : null,
        debugText: debug ? (debug.innerText || '').slice(0, 2000) : null,
      };
    },
    maskSecrets: function (secrets) {
      const list = (secrets || []).filter((item) => item && String(item).length > 5);
      const mask = (text) => {
        let out = String(text);
        for (const secret of list) out = out.split(secret).join('***REDACTED***');
        out = out.replace(/eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}/g, 'eyJ***REDACTED***');
        out = out.replace(/(Bearer\\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1***REDACTED***');
        out = out.replace(/"((?:password|oldPassword|newPassword|token|accessToken|refreshToken))"\\s*:\\s*"[^"]*"/gi, '"$1":"***REDACTED***"');
        out = out.replace(/\\b1[3-9]\\d{9}\\b/g, (m) => m.slice(0, 3) + '****' + m.slice(-4));
        return out;
      };
      let changed = 0;
      const setNative = (element, value) => {
        try {
          const proto = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
          if (setter) setter.call(element, value); else element.value = value;
        } catch (error) {}
      };
      for (const element of document.querySelectorAll('input,textarea')) {
        try {
          const current = element.value;
          if (!current) continue;
          const masked = mask(current);
          if (masked !== current) { setNative(element, masked); changed += 1; }
        } catch (error) {}
      }
      for (const element of document.querySelectorAll('.ace_editor')) {
        try {
          const current = window.__kj.editorValue(element);
          if (current === null) continue;
          const masked = mask(current);
          if (masked !== current) { window.__kj.setEditorValue(element, masked); changed += 1; }
        } catch (error) {}
      }
      return { changed: changed, secrets: list.length };
    },
  };
})();`

async function ensureHelpers(page) {
  await page.evaluate(PAGE_HELPERS).catch(() => {})
}

async function readMenuState(page) {
  await ensureHelpers(page)
  return page.evaluate('window.__kj.menuState()')
}

async function openDocHome(ctx, page) {
  await page.navigate(DOC_HTML_URL)
  await page.until('!!document.querySelector("#app")', 'doc.html #app 挂载', 40000)
  await page.until('document.querySelectorAll(".knife4j-menu .ant-menu-submenu").length >= 10 || document.querySelectorAll(".knife4j-menu a[href]").length > 2', 'Knife4j 菜单渲染', 45000)
  await page.until('!document.querySelector(".knife4j-loading-container") || document.querySelector("#app").innerText.length > 80', 'Knife4j 应用初始化', 30000)
  await sleep(800)
  await ensureHelpers(page)
  const state = await page.evaluate('({ title: document.title, textLength: (document.body.innerText || "").length, hasMenu: !!document.querySelector(".knife4j-menu, .knife4j-menu-all"), anchors: document.querySelectorAll(".knife4j-menu a[href], .knife4j-menu-all a[href]").length })')
  // 首页即文档首页：菜单/标题/简介可见
  return state
}

async function saveScreenshot(ctx, page, name, note, options = {}) {
  const target = path.join(ctx.outputDir, `${name}.png`)
  const maskResult = await page.evaluate(`window.__kj ? window.__kj.maskSecrets(${JSON.stringify(ctx.screenshotSecrets || [])}) : { changed: -1 }`).catch(() => ({ changed: -1 }))
  const bytes = await page.screenshotTo(target)
  const record = {
    file: `browser/${ctx.browser}/${name}.png`,
    name,
    note: redactText(note),
    masked: true,
    maskedValues: maskResult && typeof maskResult.changed === 'number' ? maskResult.changed : null,
    bytes,
    at: nowIso(),
  }
  ctx.screenshots.push(record)
  return record
}

// 逐个点击左侧分组标题（Knife4j 菜单为手风琴：同时只展开一组；逐个点开后所有分组的接口项均会渲染进 DOM）
async function expandAllMenuGroups(page) {
  const titles = await page.evaluate(`Array.from(document.querySelectorAll('.knife4j-menu .ant-menu-submenu-title')).map((element) => (element.innerText || '').trim())`)
  let clicked = 0
  for (const title of titles) {
    const ok = await page.evaluate(`(() => {
      const titles = Array.from(document.querySelectorAll('.knife4j-menu .ant-menu-submenu-title'));
      const target = titles.find((element) => (element.innerText || '').trim() === ${JSON.stringify(title)});
      if (!target) return false;
      target.click();
      return true;
    })()`)
    if (ok) clicked += 1
    await sleep(280)
  }
  // 再点回第一组，保证后续按组点击时行为稳定
  if (titles.length) {
    await page.evaluate(`(() => {
      const titles = Array.from(document.querySelectorAll('.knife4j-menu .ant-menu-submenu-title'));
      const target = titles.find((element) => (element.innerText || '').trim() === ${JSON.stringify(titles[0])});
      if (target) target.click();
    })()`)
    await sleep(300)
  }
  return clicked
}

// 截图专用：页面 CSS 临时展开所有分组（Knife4j 菜单为手风琴，单屏无法同时展开 10 组；
// 接口项本身已由逐组点开渲染进 DOM，这里仅为了在一张截图中完整呈现 10 模块/45 接口）
async function applyMenuScreenshotCss(page) {
  return page.evaluate(`(() => {
    if (document.getElementById('kj-accept-menu-expand-style')) return false;
    const style = document.createElement('style');
    style.id = 'kj-accept-menu-expand-style';
    style.textContent = '.knife4j-menu .ant-menu-sub { display: block !important; } .knife4j-menu .ant-menu-submenu { height: auto !important; }';
    document.head.appendChild(style);
    return true;
  })()`)
}
async function removeMenuScreenshotCss(page) {
  return page.evaluate(`(() => { const style = document.getElementById('kj-accept-menu-expand-style'); if (style) { style.remove(); return true; } return false; })()`)
}

async function openMenuSubmenuByName(page, namePart) {
  const marker = `data-kj-menu-${Date.now()}`
  const found = await page.evaluate(`(() => {
    const titles = Array.from(document.querySelectorAll('.knife4j-menu .ant-menu-submenu-title, .knife4j-menu-all .ant-menu-submenu-title'));
    const title = titles.find((item) => (item.textContent || '').includes(${JSON.stringify(namePart)}));
    if (!title) return false;
    const parent = title.closest('.ant-menu-submenu');
    if (parent && !parent.classList.contains('ant-menu-submenu-open')) title.click();
    return true;
  })()`)
  if (!found) throw new Error(`未找到菜单分组：${namePart}`)
  await sleep(500)
}

// 通过页面左侧真实菜单点击打开某个 API 详情页
async function openApiViaMenu(ctx, page, apiId, expectedPath) {
  const menu = ctx.menu
  if (!menu) throw new Error('菜单数据尚未读取')
  const item = (menu.flat || []).find((entry) => entry.method && entry.path && entry.path.split('/').filter(Boolean).some((part) => part === apiId))
  if (!item) throw new Error(`菜单中未找到 ${apiId} 对应的接口项（menu flat 共 ${menu.flat.length} 项）`)
  const group = item.parentName
  if (group) await openMenuSubmenuByName(page, group)
  await sleep(250)
  const clicked = await page.evaluate(`(() => {
    const targetPath = ${JSON.stringify(item.path)};
    const anchors = Array.from(document.querySelectorAll('.knife4j-menu a[href], .knife4j-menu-all a[href]'));
    const anchor = anchors.find((element) => {
      const href = element.getAttribute('href') || '';
      return href === '#' + targetPath || decodeURI(href) === '#' + decodeURI(targetPath) || href.endsWith('/' + ${JSON.stringify(apiId)});
    });
    if (!anchor) return false;
    anchor.scrollIntoView({ block: 'center' });
    anchor.setAttribute('data-kj-open', '1');
    return true;
  })()`)
  if (!clicked) throw new Error(`菜单中未找到 ${apiId} 的 router-link（path=${item.path}）`)
  await page.clickSelector('[data-kj-open="1"]', `菜单接口 ${apiId}`)
  await page.evaluate(`document.querySelector('[data-kj-open="1"]')?.removeAttribute('data-kj-open')`)
  // 等待路由切换到该接口、顶部 Tab 激活并渲染该接口详情（顶部 Tab 文本为接口 summary，不含 API 编号）
  await page.until(`(() => {
    const activeTab = document.querySelector('.knife4j-tab .ant-tabs-tab-active');
    const activePane = window.__kj.activeRoot();
    const summary = ${JSON.stringify(String(item.name || ''))};
    const tabText = activeTab ? (activeTab.innerText || '') : '';
    const tabOk = summary ? tabText.includes(summary) : true;
    const paneOk = activePane && (activePane.innerText || '').includes(${JSON.stringify(expectedPath)});
    return Boolean(tabOk && paneOk);
  })()`, `${apiId} 详情页激活渲染`, 30000)
  await sleep(700)
  browserAttempt(ctx, 'openApiViaMenu', `${apiId} ${expectedPath} 已通过菜单点击打开并激活`, 'PASS')
}

// 点击接口详情页顶部的「调试」Tab
async function openDebugTab(ctx, page, apiId) {
  const found = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    let tabs = Array.from(root.querySelectorAll('.api-tab .ant-tabs-tab'));
    if (!tabs.length) tabs = Array.from(root.querySelectorAll('.ant-tabs-tab'));
    const tab = tabs.find((element) => (element.textContent || '').replace(/\\s+/g, '') === '调试');
    if (!tab) return false;
    tab.setAttribute('data-kj-debug-tab', '1');
    return true;
  })()`)
  if (!found) throw new Error(`${apiId} 未找到「调试」Tab`)
  await page.clickSelector('[data-kj-debug-tab="1"]', `${apiId} 调试 Tab`)
  await page.evaluate(`document.querySelector('[data-kj-debug-tab="1"]')?.removeAttribute('data-kj-debug-tab')`)
  await page.until('Boolean(window.__kj.activeRoot().querySelector(".knife4j-debug"))', `${apiId} 调试面板`, 30000)
  await page.until('(() => { const root = window.__kj.activeRoot(); return Boolean(root.querySelector(".knife4j-debug .ant-input-group .ant-input")) || !root.querySelector(".knife4j-debug .ant-spin-spinning"); })()', `${apiId} 调试面板初始化`, 30000)
  await sleep(1200)
  browserAttempt(ctx, 'openDebugTab', `${apiId} 调试 Tab 已点击展开（仅操作当前激活面板）`, 'PASS')
  return page.evaluate('window.__kj.debugState()')
}

// 读取调试面板状态
async function readDebugState(page) {
  await ensureHelpers(page)
  return page.evaluate('window.__kj.debugState()')
}

// 写入 JSON 请求体到 debug 的 Ace 编辑器
async function setDebugRequestBody(page, jsonText) {
  const result = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    const editors = Array.from(root.querySelectorAll('.knife4j-debug .ace_editor'));
    const target = editors.find((element) => {
      try { return element.env && element.env.editor && !element.env.editor.getReadOnly(); } catch (error) { return false; }
    }) || editors.find((element) => !element.closest('.knife4j-debug-response'));
    if (!target) return { ok: false, reason: 'no-editor' };
    const ok = window.__kj.setEditorValue(target, ${JSON.stringify(jsonText)});
    return { ok: ok, editors: editors.length, valueLength: ok ? ${JSON.stringify(jsonText)}.length : null };
  })()`)
  await sleep(300)
  if (!result || !result.ok) return result || { ok: false, reason: 'evaluate-failed' }
  return result
}

async function ensureRawContentType(page) {
  const state = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    const radios = Array.from(root.querySelectorAll('.knife4j-debug-request-content-type input[type=radio]'));
    const raw = radios.find((radio) => radio.value === 'raw');
    return { checked: raw ? raw.checked : null, exists: Boolean(raw), values: radios.map((radio) => radio.value) };
  })()`)
  if (state.exists && state.checked === true) return { ...state, switched: false }
  if (state.exists && state.checked === false) {
    await page.evaluate(`(() => {
      const root = window.__kj.activeRoot();
      const radios = Array.from(root.querySelectorAll('.knife4j-debug-request-content-type input[type=radio]'));
      const raw = radios.find((radio) => radio.value === 'raw');
      if (raw) raw.click();
    })()`)
    await sleep(500)
    return { ...state, switched: true }
  }
  return { ...state, switched: false }
}

async function clickSend(ctx, page, apiId) {
  const found = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    const buttons = Array.from(root.querySelectorAll('.knife4j-debug .knife4j-api-send'));
    const button = buttons.find((element) => (element.textContent || '').replace(/\\s+/g, '').includes('发送'));
    if (!button) return false;
    button.setAttribute('data-kj-send', '1');
    return true;
  })()`)
  if (!found) throw new Error(`${apiId} 未找到「发 送」按钮`)
  const sendTs = Date.now()
  await page.clickSelector('[data-kj-send="1"]', `${apiId} 发送按钮`)
  await page.evaluate(`document.querySelector('[data-kj-send="1"]')?.removeAttribute('data-kj-send')`)
  await sleep(500)
  const recent = page.network.filter((entry) => entry.ts >= sendTs - 100).slice(-6).map((entry) => `${entry.method} ${entry.pathname} status=${entry.status} failed=${entry.failed}`)
  browserAttempt(ctx, 'clickSend', `${apiId} 已点击页面「发送」按钮；点击后网络=${JSON.stringify(recent)}`, 'PASS')
  return sendTs
}

function matchNetworkEntryForApi(page, apiId, expectedPath, sendTs) {
  const expected = EXPECTED_BY_ID.get(apiId)
  const method = expected ? expected.method : null
  return page.network.find((entry) => entry.ts >= sendTs
    && entry.pathname === expectedPath
    && (!method || entry.method === method))
}

async function waitUiDebugResponse(ctx, page, apiId, expectedPath, sendTs, timeoutMs = 30000) {
  let entry
  try {
    entry = await page.waitNetwork(
      (networkEntry) => networkEntry.method === (EXPECTED_BY_ID.get(apiId)?.method || networkEntry.method) && networkEntry.pathname === expectedPath,
      { since: sendTs, timeout: timeoutMs, description: `${apiId} ${expectedPath} 的真实网络响应` },
    )
  } catch (error) {
    const recent = page.network.filter((item) => item.ts >= sendTs - 2000).slice(-10).map((item) => `${item.method} ${item.pathname} status=${item.status} failed=${item.failed} ${item.errorText || ''}`)
    browserAttempt(ctx, 'waitNetworkTimeout', `${apiId} 未捕获目标网络响应；发送后最近的网络请求=${JSON.stringify(recent)}`, 'FAIL')
    throw new Error(`${error.message}；发送后最近网络=${JSON.stringify(recent)}`)
  }
  // 等待页面渲染响应状态（Knife4j 响应码/耗时/大小）
  await page.until('(() => { const root = window.__kj.activeRoot(); const status = root.querySelector(".knife4j-debug-status"); return Boolean(status) && (status.innerText || "").includes("响应码"); })()', `${apiId} 响应面板渲染`, 25000)
  await sleep(500)
  let responseBody = null
  try {
    const body = await page.getResponseBody(entry.requestId)
    responseBody = body && body.body ? body.body : null
  } catch { responseBody = null }
  const debugState = await readDebugState(page)
  const domResponseText = [
    ...(debugState.responseEditors || []).map((item) => item.value),
    debugState.responseLayerText,
  ].filter((value) => typeof value === 'string' && value.trim().length > 0).join('\n')
  const statusMatch = (debugState.statusText || '').match(/(\d{3})/)
  const domStatus = statusMatch ? Number(statusMatch[1]) : null
  let responseJson = null
  if (responseBody) {
    try { responseJson = JSON.parse(responseBody) } catch { responseJson = null }
  }
  return {
    session: {
      apiId,
      request: {
        requestId: entry.requestId,
        method: entry.method,
        url: redactText(entry.url),
        pathname: entry.pathname,
        documentURL: entry.documentURL,
        initiatorType: entry.initiatorType,
        hasAuthorizationHeader: entry.hasAuthorizationHeader,
        postDataLength: entry.postDataLength,
        postDataSha256: entry.postDataSha256,
        fromPage: entry.documentURL === DOC_HTML_URL || entry.documentURL.startsWith(DOC_HTML_URL),
        status: entry.status,
        mimeType: entry.mimeType,
      },
      dom: {
        statusText: redactText(debugState.statusText || ''),
        statusCode: domStatus,
        responseTextLength: domResponseText.length,
        responseTextSnippet: redactText(truncate(domResponseText, 1200)),
        urlValue: debugState.urlValue ? redactText(debugState.urlValue) : null,
        tables: (debugState.tables || []).map((row) => row.map((cell) => ({
          text: redactText(cell.text),
          inputs: cell.inputs.map((input) => ({ value: redactText(input.value), placeholder: input.placeholder })),
        }))),
      },
      cdp: {
        status: entry.status,
        mimeType: entry.mimeType,
        responseBodyLength: responseBody ? Buffer.byteLength(responseBody, 'utf8') : null,
        responseBodySha256: responseBody ? sha256(responseBody) : null,
        businessCode: responseJson ? responseJson.code ?? null : null,
      },
      redactedResponse: responseBody ? redactText(truncate(responseBody, 800)) : null,
    },
    rawBody: responseBody,
  }
}

// ---------------------------------------------------------------------------
// Knife4j 鉴权配置（Authorize / 全局参数）与清除
// ---------------------------------------------------------------------------
function analyzeOpenApiSecurity(openapi) {
  const schemes = (openapi && openapi.components && openapi.components.securitySchemes) || {}
  const entries = Object.entries(schemes)
  const bearerScheme = entries.find(([, scheme]) => scheme && String(scheme.type).toLowerCase() === 'http' && String(scheme.scheme).toLowerCase() === 'bearer')
  const apiKeyAuthorization = entries.find(([, scheme]) => scheme && String(scheme.type).toLowerCase() === 'apikey'
    && String(scheme.in || '').toLowerCase() === 'header'
    && String(scheme.name || '').toLowerCase() === 'authorization')
  let authorizeCompatible = null
  if (apiKeyAuthorization) {
    authorizeCompatible = {
      schemeName: apiKeyAuthorization[0],
      scheme: apiKeyAuthorization[1],
      headerName: 'Authorization',
      valueMode: 'full-bearer',
      reason: 'OpenAPI securitySchemes 为 apiKey(header, name=Authorization)，Knife4j Authorize 会直接注入 Authorization 请求头',
    }
  } else if (bearerScheme) {
    const scheme = bearerScheme[1]
    const knif4jHeaderName = scheme.name || bearerScheme[0]
    if (String(knif4jHeaderName).toLowerCase() === 'authorization') {
      authorizeCompatible = {
        schemeName: bearerScheme[0],
        scheme,
        headerName: 'Authorization',
        valueMode: 'raw-token',
        reason: 'OpenAPI securitySchemes 为 http/bearer 且 Knife4j 推导的请求头名为 Authorization',
      }
    }
  }
  return {
    schemes: entries.map(([name, scheme]) => ({
      name,
      type: scheme ? scheme.type : null,
      scheme: scheme ? scheme.scheme : null,
      bearerFormat: scheme ? scheme.bearerFormat : null,
      in: scheme ? scheme.in : null,
      headerName: scheme ? scheme.name : null,
    })),
    hasBearerScheme: Boolean(bearerScheme) || Boolean(apiKeyAuthorization),
    bearerSchemeName: bearerScheme ? bearerScheme[0] : (apiKeyAuthorization ? apiKeyAuthorization[0] : null),
    authorizeCompatible,
    mechanism: authorizeCompatible ? 'authorize' : 'global-param',
    mechanismReason: authorizeCompatible
      ? authorizeCompatible.reason
      : 'securitySchemes 无法让 Knife4j Authorize 生成标准 Authorization 请求头（例如 http/bearer 方案名非 Authorization），改用 Knife4j「全局参数设置」注入 header: Authorization',
  }
}

async function openMenuUtilityPage(ctx, page, matches, waitSelector, description) {
  const menu = ctx.menu
  if (!menu) throw new Error('菜单数据尚未读取')
  const item = (menu.flat || []).find((entry) => matches(entry))
  if (!item) throw new Error(`菜单中未找到 ${description}`)
  if (item.parentName) await openMenuSubmenuByName(page, item.parentName)
  await sleep(250)
  const clicked = await page.evaluate(`(() => {
    const targetPath = ${JSON.stringify(item.path)};
    const anchors = Array.from(document.querySelectorAll('.knife4j-menu a[href], .knife4j-menu-all a[href]'));
    const anchor = anchors.find((element) => {
      const href = element.getAttribute('href') || '';
      return href === '#' + targetPath || decodeURI(href) === '#' + decodeURI(targetPath);
    });
    if (!anchor) return false;
    anchor.scrollIntoView({ block: 'center' });
    anchor.setAttribute('data-kj-open', '1');
    return true;
  })()`)
  if (!clicked) throw new Error(`菜单中未找到 ${description} 的 router-link（path=${item.path}）`)
  await page.clickSelector('[data-kj-open="1"]', description)
  await page.evaluate(`document.querySelector('[data-kj-open="1"]')?.removeAttribute('data-kj-open')`)
  await page.until(`(() => { const root = window.__kj.activeRoot(); return Boolean(root.querySelector(${JSON.stringify(waitSelector)})) || Boolean(document.querySelector(${JSON.stringify(waitSelector)})); })()`, `${description} 页面渲染`, 30000)
  await sleep(600)
  browserAttempt(ctx, 'openUtilityPage', `${description} 已打开（path=${item.path}）`, 'PASS')
  return item
}

// 读取 Authorize 页面表格
async function readAuthorizeRows(page) {
  return page.evaluate(`(() => {
    const activeRoot = window.__kj.activeRoot();
    const root = activeRoot.querySelector('.authorize') || document.querySelector('.authorize');
    if (!root) return { exists: false, rows: [] };
    const rows = Array.from(root.querySelectorAll('.ant-table-tbody tr')).map((row) => {
      const cells = Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent || '').trim());
      const input = row.querySelector('input');
      return { cells: cells, inputValue: input ? input.value : null, inputType: input ? input.type : null };
    });
    return { exists: true, rows: rows };
  })()`)
}

async function setAuthValueThroughAuthorize(ctx, page, token, mechanism) {
  const value = mechanism.valueMode === 'full-bearer' ? `Bearer ${token}` : token
  await openMenuUtilityPage(
    ctx,
    page,
    (entry) => (entry.name && String(entry.name).toLowerCase().includes('authorize')) || String(entry.path || '').includes('/Authorize/'),
    '.authorize',
    'Knife4j Authorize 页面',
  )
  let rowsInfo = await readAuthorizeRows(page)
  if (!rowsInfo.exists) throw new Error('Authorize 页面未渲染 .authorize 容器')
  if (!rowsInfo.rows.length) throw new Error('Authorize 页面没有 securitySchemes 配置行（OpenAPI 未声明 securitySchemes）')
  const targetIndex = rowsInfo.rows.findIndex((row) => row.cells.some((cell) => cell.toLowerCase().includes('authorization')))
  if (targetIndex < 0) throw new Error(`Authorize 页面未找到 Authorization 配置行：${JSON.stringify(rowsInfo.rows.map((row) => row.cells))}`)
  const marker = `data-kj-auth-${Date.now()}`
  const set = await page.evaluate(`(() => {
    const activeRoot = window.__kj.activeRoot();
    const root = activeRoot.querySelector('.authorize') || document.querySelector('.authorize');
    const rows = Array.from(root.querySelectorAll('.ant-table-tbody tr'));
    const row = rows[${targetIndex}];
    const input = row && row.querySelector('input');
    if (!input) return false;
    input.setAttribute(${JSON.stringify(marker)}, '1');
    return true;
  })()`)
  if (!set) throw new Error('Authorize 页面未找到参数值输入框')
  await page.clickSelector(`[${marker}="1"]`, 'Authorize 参数值输入框')
  await page.evaluate(`(() => { const input = document.querySelector('[${marker}="1"]'); if (input) { input.select && input.select(); } })()`)
  await page.send('Input.insertText', { text: value })
  await page.evaluate(`(() => {
    const input = document.querySelector('[${marker}="1"]');
    if (!input) return false;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
    return true;
  })()`)
  await sleep(700)
  await page.evaluate(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
  rowsInfo = await readAuthorizeRows(page)
  const stored = rowsInfo.rows.some((row) => row.inputValue && row.inputValue.length > 10)
  browserAttempt(ctx, 'authorize', `Authorize 页面已写入 ${mechanism.schemeName} 的 JWT（valueMode=${mechanism.valueMode}），配置行数=${rowsInfo.rows.length}，已保存=${stored}`, stored ? 'PASS' : 'WARN')
  return { mechanism: 'authorize', headerName: 'Authorization', rows: rowsInfo.rows.length, stored }
}

async function readGlobalParamRows(page) {
  return page.evaluate(`(() => {
    const activeRoot = window.__kj.activeRoot();
    const roots = Array.from(activeRoot.querySelectorAll('.globalparameters'));
    const root = roots.find((element) => element.querySelector('.ant-table'));
    if (!root) return { exists: roots.length > 0, rows: [] };
    const table = root.querySelector('.ant-table');
    if (!table) return { exists: true, rows: [] };
    const rows = Array.from(table.querySelectorAll('.ant-table-tbody tr')).map((row) => {
      const cells = Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent || '').trim());
      const textarea = row.querySelector('textarea');
      return { cells: cells, value: textarea ? textarea.value : null };
    });
    return { exists: true, rows: rows };
  })()`)
}

async function addGlobalParamThroughModal(ctx, page, name, value) {
  const clicked = await page.evaluate(`(() => {
    const activeRoot = window.__kj.activeRoot();
    const buttons = Array.from(activeRoot.querySelectorAll('.globalparameters button'));
    const button = buttons.find((element) => (element.textContent || '').replace(/\\s+/g, '').includes('添加参数'));
    if (!button) return false;
    button.setAttribute('data-kj-addparam', '1');
    return true;
  })()`)
  if (!clicked) throw new Error('全局参数页面未找到「添加参数」按钮')
  await page.clickSelector('[data-kj-addparam="1"]', '全局参数-添加参数')
  await page.evaluate(`document.querySelector('[data-kj-addparam="1"]')?.removeAttribute('data-kj-addparam')`)
  await page.until('!!document.querySelector(".ant-modal-content")', '全局参数新增弹窗', 15000)
  await sleep(500)
  // 弹窗内：参数名称、参数值两个 input；参数类型默认 header
  const inputs = await page.evaluate(`(() => {
    const modal = document.querySelector('.ant-modal-content');
    const list = Array.from(modal.querySelectorAll('input')).filter((input) => input.type !== 'hidden');
    return list.map((input, index) => { input.setAttribute('data-kj-modal-input', String(index)); return { index, placeholder: input.placeholder || '' }; });
  })()`)
  if (inputs.length < 2) throw new Error(`全局参数弹窗输入框数量异常：${inputs.length}`)
  for (const [index, text] of [[0, name], [1, value]]) {
    await page.clickSelector(`[data-kj-modal-input="${index}"]`, `全局参数弹窗输入框${index}`)
    await page.send('Input.insertText', { text })
    await page.evaluate(`(() => {
      const input = document.querySelector('[data-kj-modal-input="${index}"]');
      if (!input) return false;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    await sleep(150)
  }
  // 参数类型确认 header（默认值即 header，若下拉被改动则重新选择 header）
  const typeText = await page.evaluate(`(() => {
    const modal = document.querySelector('.ant-modal-content');
    const select = modal.querySelector('.ant-select-selection-selected-value, .ant-select-selection-item');
    return select ? (select.textContent || '').trim() : null;
  })()`)
  if (typeText && !typeText.toLowerCase().includes('header')) {
    const selectMarker = `data-kj-type-${Date.now()}`
    await page.evaluate(`(() => { const modal = document.querySelector('.ant-modal-content'); const select = modal.querySelector('.ant-select'); if (!select) return false; select.setAttribute(${JSON.stringify(selectMarker)}, '1'); return true; })()`)
    await page.clickSelector(`[${selectMarker}="1"]`, '全局参数类型下拉')
    await sleep(400)
    await page.evaluate(`(() => {
      const items = Array.from(document.querySelectorAll('.ant-select-dropdown li'));
      const target = items.find((item) => (item.textContent || '').trim() === 'header');
      if (target) target.click();
      return Boolean(target);
    })()`)
    await page.evaluate(`document.querySelector('[${selectMarker}="1"]')?.removeAttribute(${JSON.stringify(selectMarker)})`)
    await sleep(300)
  }
  const confirmed = await page.evaluate(`(() => {
    const footer = document.querySelector('.ant-modal-content .ant-modal-footer') || document.querySelector('.ant-modal-footer');
    if (!footer) return false;
    const buttons = Array.from(footer.querySelectorAll('button'));
    const button = buttons.find((element) => (element.textContent || '').replace(/\\s+/g, '') === '确定') || buttons[buttons.length - 1];
    if (!button) return false;
    button.setAttribute('data-kj-modal-ok', '1');
    return true;
  })()`)
  if (!confirmed) throw new Error('全局参数弹窗未找到「确定」按钮')
  await page.clickSelector('[data-kj-modal-ok="1"]', '全局参数弹窗-确定')
  await page.evaluate(`document.querySelector('[data-kj-modal-ok="1"]')?.removeAttribute('data-kj-modal-ok')`)
  await page.until('!document.querySelector(".ant-modal-content") || document.querySelector(".ant-modal-content").offsetParent === null', '全局参数弹窗关闭', 15000)
  await sleep(700)
}

async function setAuthValueThroughGlobalParam(ctx, page, token, mechanism) {
  const value = `Bearer ${token}`
  await openMenuUtilityPage(
    ctx,
    page,
    (entry) => (entry.name && String(entry.name).includes('全局参数')) || String(entry.path || '').includes('GlobalParameters'),
    '.globalparameters',
    'Knife4j 全局参数设置页面',
  )
  let rows = await readGlobalParamRows(page)
  const targetIndex = rows.rows.findIndex((row) => row.cells.some((cell) => cell.toLowerCase().includes('authorization')))
  if (targetIndex >= 0) {
    const marker = `data-kj-global-${Date.now()}`
    const set = await page.evaluate(`(() => {
      const activeRoot = window.__kj.activeRoot();
      const table = activeRoot.querySelector('.globalparameters .ant-table');
      if (!table) return false;
      const rows = Array.from(table.querySelectorAll('.ant-table-tbody tr'));
      const row = rows[${targetIndex}];
      const textarea = row && row.querySelector('textarea');
      if (!textarea) return false;
      textarea.setAttribute(${JSON.stringify(marker)}, '1');
      return true;
    })()`)
    if (!set) throw new Error('全局参数 Authorization 行未找到参数值输入框')
    await page.clickSelector(`[${marker}="1"]`, '全局参数 Authorization 值')
    // 全选后输入，触发真实 change
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 })
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: 2 })
    await page.send('Input.insertText', { text: value })
    await page.evaluate(`(() => {
      const textarea = document.querySelector('[${marker}="1"]');
      if (!textarea) return false;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));
      textarea.blur();
      return true;
    })()`)
    await sleep(800)
    await page.evaluate(`document.querySelector('[${marker}="1"]')?.removeAttribute(${JSON.stringify(marker)})`)
  } else {
    await addGlobalParamThroughModal(ctx, page, 'Authorization', value)
  }
  rows = await readGlobalParamRows(page)
  const stored = rows.rows.some((row) => row.cells.some((cell) => cell.toLowerCase().includes('authorization')) && row.value && row.value.startsWith('Bearer '))
  if (!stored) {
    // 再兜底一次：删除同名行后通过弹窗重建
    browserAttempt(ctx, 'globalParam', '全局参数行更新后校验失败，尝试删除后重新新增', 'WARN')
    await removeGlobalParamRow(page)
    await addGlobalParamThroughModal(ctx, page, 'Authorization', value)
    rows = await readGlobalParamRows(page)
  }
  const finalStored = rows.rows.some((row) => row.cells.some((cell) => cell.toLowerCase().includes('authorization')) && row.value && row.value.startsWith('Bearer '))
  browserAttempt(ctx, 'globalParam', `全局参数设置已配置 header: Authorization（值以 Bearer 开头，长度=${value.length}），已保存=${finalStored}`, finalStored ? 'PASS' : 'FAIL')
  return { mechanism: 'global-param', headerName: 'Authorization', rows: rows.rows.length, stored: finalStored }
}

async function removeGlobalParamRow(page) {
  const clicked = await page.evaluate(`(() => {
    const activeRoot = window.__kj.activeRoot();
    const table = activeRoot.querySelector('.globalparameters .ant-table');
    if (!table) return false;
    const rows = Array.from(table.querySelectorAll('.ant-table-tbody tr'));
    const row = rows.find((item) => (item.textContent || '').toLowerCase().includes('authorization'));
    if (!row) return false;
    const button = row.querySelector('button');
    if (!button) return false;
    button.setAttribute('data-kj-delparam', '1');
    return true;
  })()`)
  if (!clicked) return false
  await page.clickSelector('[data-kj-delparam="1"]', '全局参数删除按钮')
  await page.evaluate(`document.querySelector('[data-kj-delparam="1"]')?.removeAttribute('data-kj-delparam')`)
  await sleep(600)
  return true
}

async function clearAuthorization(ctx, page) {
  const mechanism = ctx.authMechanism || { used: 'global-param' }
  if (mechanism.used === 'authorize') {
    await openMenuUtilityPage(
      ctx,
      page,
      (entry) => (entry.name && String(entry.name).toLowerCase().includes('authorize')) || String(entry.path || '').includes('/Authorize/'),
      '.authorize',
      'Knife4j Authorize 页面',
    )
    const clicked = await page.evaluate(`(() => {
      const activeRoot = window.__kj.activeRoot();
      const buttons = Array.from(activeRoot.querySelectorAll('.authorize button'));
      const button = buttons.find((element) => (element.textContent || '').replace(/\\s+/g, '').includes('注销'));
      if (!button) return false;
      button.setAttribute('data-kj-logout', '1');
      return true;
    })()`)
    if (!clicked) throw new Error('Authorize 页面未找到「注销」按钮')
    await page.clickSelector('[data-kj-logout="1"]', 'Authorize-注销')
    await page.evaluate(`document.querySelector('[data-kj-logout="1"]')?.removeAttribute('data-kj-logout')`)
    await sleep(800)
    const rows = await readAuthorizeRows(page)
    const cleared = rows.rows.every((row) => !row.inputValue || row.inputValue.length === 0)
    browserAttempt(ctx, 'clearAuth', `Authorize 注销完成，全部配置行已清空=${cleared}`, cleared ? 'PASS' : 'WARN')
    return { mechanism: 'authorize', cleared }
  }
  await openMenuUtilityPage(
    ctx,
    page,
    (entry) => (entry.name && String(entry.name).includes('全局参数')) || String(entry.path || '').includes('GlobalParameters'),
    '.globalparameters',
    'Knife4j 全局参数设置页面',
  )
  const removed = await removeGlobalParamRow(page)
  const rows = await readGlobalParamRows(page)
  const cleared = !rows.rows.some((row) => row.cells.some((cell) => cell.toLowerCase().includes('authorization')))
  browserAttempt(ctx, 'clearAuth', `全局参数 Authorization 行已删除=${removed}，当前已清空=${cleared}`, cleared ? 'PASS' : 'FAIL')
  return { mechanism: 'global-param', cleared }
}

// 探测 Knife4j Authorize 页面对当前 securityScheme 的处理方式（记录为何改用全局参数）
async function probeAuthorizeCompatibility(ctx, page) {
  if (ctx.authorizeProbeDone) return ctx.authorizeProbeResult || null
  ctx.authorizeProbeDone = true
  try {
    await openMenuUtilityPage(
      ctx,
      page,
      (entry) => (entry.name && String(entry.name).toLowerCase().includes('authorize')) || String(entry.path || '').includes('/Authorize/'),
      '.authorize',
      'Knife4j Authorize 页面',
    )
    const rows = await readAuthorizeRows(page)
    const summary = rows.rows.map((row) => ({ cells: row.cells.map((cell) => redactText(cell)), hasValue: Boolean(row.inputValue && row.inputValue.length) }))
    await saveScreenshot(ctx, page, '06b-authorize-page', 'Knife4j Authorize 页面：securityScheme 名称/类型/位置（用于判定 Authorize 注入的请求头名是否符合标准 Authorization）')
    browserAttempt(ctx, 'authorize-probe', `Authorize 页面 securityScheme 配置行=${JSON.stringify(summary)}；Knife4j 对 http/bearer 方案会以方案名作为请求头名，故改用「全局参数设置」注入标准 Authorization 头`, 'INFO')
    ctx.authorizeProbeResult = summary
    return summary
  } catch (error) {
    browserAttempt(ctx, 'authorize-probe', `Authorize 页面探测失败（继续使用全局参数）：${firstLine(error.message)}`, 'WARN')
    return null
  }
}

async function configureAuthorization(ctx, page, roleLabel, token) {
  const mechanism = ctx.authMechanism
  if (!mechanism) throw new Error('未初始化鉴权方案')
  if (mechanism.mechanism === 'authorize') {
    try {
      const result = await setAuthValueThroughAuthorize(ctx, page, token, mechanism)
      ctx.authUsed = 'authorize'
      browserCheck(ctx, `auth-config-${roleLabel}`, `${roleLabel} JWT 已通过 Knife4j Authorize 页面配置（Authorization: Bearer ***REDACTED***）`, Boolean(result.stored), `rows=${result.rows} header=${result.headerName}`)
      return result
    } catch (error) {
      browserAttempt(ctx, 'authorize', `Authorize 页面配置失败，回退全局参数：${error.message}`, 'WARN')
    }
  } else {
    await probeAuthorizeCompatibility(ctx, page)
  }
  const result = await setAuthValueThroughGlobalParam(ctx, page, token, mechanism)
  ctx.authUsed = 'global-param'
  browserCheck(ctx, `auth-config-${roleLabel}`, `${roleLabel} JWT 已通过 Knife4j 全局参数配置 header: Authorization = Bearer ***REDACTED***`, Boolean(result.stored), `rows=${result.rows} header=${result.headerName}`)
  return result
}

// 切换调试面板内部子 Tab（请求头部 / 请求参数）
async function openDebugSubTab(page, label) {
  const clicked = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    const tabs = Array.from(root.querySelectorAll('.knife4j-debug-tabs .ant-tabs-tab'));
    const tab = tabs.find((element) => (element.textContent || '').replace(/\\s+/g, '').includes(${JSON.stringify(label)}));
    if (!tab) return false;
    tab.setAttribute('data-kj-subtab', '1');
    return true;
  })()`)
  if (!clicked) return false
  await page.clickSelector('[data-kj-subtab="1"]', `调试子Tab-${label}`)
  await page.evaluate(`document.querySelector('[data-kj-subtab="1"]')?.removeAttribute('data-kj-subtab')`)
  await sleep(500)
  return true
}

// 读取调试面板「请求头部」表格（Authorization 只以脱敏形式记录）
async function readDebugHeaderRows(page) {
  const opened = await openDebugSubTab(page, '请求头部')
  if (!opened) return { opened: false, rows: [] }
  const rows = await page.evaluate(`(() => {
    const root = window.__kj.activeRoot();
    const container = root.querySelector('.knife4j-debug-tabs');
    if (!container) return [];
    return Array.from(container.querySelectorAll('.ant-table-tbody tr')).map((row) => {
      const inputs = Array.from(row.querySelectorAll('input')).map((input) => ({ value: input.value, placeholder: input.placeholder || '' }));
      const cells = Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent || '').trim().slice(0, 120));
      return { cells: cells, inputs: inputs };
    });
  })()`)
  await openDebugSubTab(page, '请求参数')
  return {
    opened: true,
    rows: rows.map((row) => {
      const name = (row.inputs[0] && row.inputs[0].value) || (row.cells[0] || '')
      const value = (row.inputs[1] && row.inputs[1].value) || ''
      return {
        name: redactText(name),
        valueMasked: redactText(value),
        hasBearer: /^Bearer\s+\S+/i.test(value),
        valueLength: value.length,
      }
    }),
  }
}

// 页面 UI 调试一个受保护/匿名接口并捕获真实响应
async function runUiDebugSession(ctx, page, options) {
  const {
    apiId,
    label,
    expectStatus,
    expectBusinessCode,
    screenshotName,
    screenshotNote,
    requireAuthHeader = true,
  } = options
  const expected = EXPECTED_BY_ID.get(apiId)
  if (!expected) throw new Error(`未知 API：${apiId}`)
  await openApiViaMenu(ctx, page, apiId, expected.path)
  await openDebugTab(ctx, page, apiId)
  const debugHeaders = await readDebugHeaderRows(page)
  const tableHasBearer = debugHeaders.rows.some((row) => row.hasBearer)
  browserAttempt(ctx, `${apiId}-debug-headers`, `调试面板请求头表格行数=${debugHeaders.rows.length}，含 Bearer 行=${tableHasBearer}（最终以 CDP 真实请求头为准）`, 'INFO')
  const sendTs = await clickSend(ctx, page, apiId)
  const { session } = await waitUiDebugResponse(ctx, page, apiId, expected.path, sendTs)
  const statusOk = session.request.status === expectStatus && session.dom.statusCode === expectStatus
  const codeOk = session.cdp.businessCode === expectBusinessCode
  const domBodyOk = !session.dom.responseTextSnippet || session.dom.responseTextSnippet.includes(`"code":${expectBusinessCode}`) || session.dom.responseTextSnippet.includes(`"code": ${expectBusinessCode}`)
  const fromPageOk = Boolean(session.request.fromPage) && Boolean(session.request.requestId)
  const authHeaderOk = Boolean(session.request.hasAuthorizationHeader) === Boolean(requireAuthHeader)
  browserCheck(ctx, `${apiId}-auth-header`, `${label}：页面发起的真实请求${requireAuthHeader ? '携带' : '不携带'} Authorization: Bearer <token>（CDP Network 请求头）`,
    authHeaderOk, `CDP hasAuthorizationHeader=${session.request.hasAuthorizationHeader}；调试面板表格含 Bearer 行=${tableHasBearer}（${debugHeaders.rows.length} 行）`)
  browserCheck(ctx, `${apiId}-status`, `${label}：页面调试返回真实 HTTP ${expectStatus}（DOM 响应码与 CDP 一致）`,
    statusOk, `CDP status=${session.request.status} DOM 响应码=${session.dom.statusCode} 状态栏=${firstLine(session.dom.statusText)}`, [session.request.url])
  browserCheck(ctx, `${apiId}-code`, `${label}：响应业务码为 ${expectBusinessCode}`,
    codeOk, `CDP body business code=${session.cdp.businessCode}；响应体长度=${session.cdp.responseBodyLength}；DOM 响应长度=${session.dom.responseTextLength}`, [session.request.url])
  browserCheck(ctx, `${apiId}-dom-body`, `${label}：页面响应面板展示真实响应正文（包含 code）`,
    domBodyOk, `DOM 响应正文片段：${session.dom.responseTextSnippet ? truncate(session.dom.responseTextSnippet, 240) : '(空)'}`)
  browserCheck(ctx, `${apiId}-page-origin`, `${label}：请求由 doc.html 页面发起（CDP Network requestId=${session.request.requestId}）`,
    fromPageOk, `initiatorType=${session.request.initiatorType} documentURL=${truncate(session.request.documentURL, 120)} method=${session.request.method} url=${session.request.url} postDataLength=${session.request.postDataLength} status=${session.request.status} responseBodyLength=${session.cdp.responseBodyLength}`)
  const shot = await saveScreenshot(ctx, page, screenshotName, screenshotNote)
  session.screenshot = shot.file
  session.label = label
  session.expectStatus = expectStatus
  session.expectBusinessCode = expectBusinessCode
  session.debugHeaderTable = { rows: debugHeaders.rows.length, hasBearer: tableHasBearer }
  session.authHeaderPresent = Boolean(session.request.hasAuthorizationHeader)
  ctx.debugSessions.push(session)
  return session
}

// ---------------------------------------------------------------------------
// OpenAPI 摘要与矩阵检查
// ---------------------------------------------------------------------------
function buildOpenApiInfo(openapi, swaggerConfig) {
  const allOperations = collectOpenApiOperations(openapi)
  const businessOperations = allOperations.filter((item) => !isDocPath(item.path))
  const tagCounts = new Map()
  for (const item of businessOperations) {
    for (const tag of (item.operation.tags || [])) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
  }
  const tags = (openapi.tags || []).map((tag) => ({
    name: tag.name,
    description: tag.description ? redactText(tag.description) : null,
    apiCount: tagCounts.get(tag.name) || 0,
  }))
  for (const [tag, count] of tagCounts.entries()) {
    if (!tags.some((item) => item.name === tag)) tags.push({ name: tag, description: null, apiCount: count })
  }
  const securityAnalysis = analyzeOpenApiSecurity(openapi)
  const securitySchemes = Object.entries((openapi.components && openapi.components.securitySchemes) || {}).map(([name, scheme]) => ({
    name,
    type: scheme ? scheme.type : null,
    scheme: scheme ? scheme.scheme : null,
    bearerFormat: scheme ? scheme.bearerFormat : null,
    in: scheme ? scheme.in : null,
    headerName: scheme ? scheme.name : null,
    description: scheme && scheme.description ? redactText(scheme.description) : null,
  }))
  return {
    generatedAt: nowIso(),
    runTag: RUN_TAG,
    endpoints: { docHtml: DOC_HTML_URL, apiDocs: OPENAPI_URL, swaggerConfig: SWAGGER_CONFIG_URL },
    title: openapi.info ? openapi.info.title : null,
    version: openapi.info ? openapi.info.version : null,
    description: openapi.info && openapi.info.description ? redactText(openapi.info.description) : null,
    servers: Array.isArray(openapi.servers) ? openapi.servers.map((server) => ({ url: server.url, description: server.description || null })) : [],
    tags,
    tagCount: tags.length,
    securitySchemes,
    securityAnalysis,
    globalSecurity: openapi.security || [],
    counts: {
      pathCount: Object.keys(openapi.paths || {}).length,
      operationCount: allOperations.length,
      businessPathCount: new Set(businessOperations.map((item) => item.path)).size,
      businessOperationCount: businessOperations.length,
      documentOperationCount: allOperations.length - businessOperations.length,
      documentPaths: [...new Set(allOperations.filter((item) => isDocPath(item.path)).map((item) => item.path))],
    },
    swaggerConfig: swaggerConfig && typeof swaggerConfig === 'object'
      ? {
        configUrl: swaggerConfig.configUrl || null,
        urls: Array.isArray(swaggerConfig.urls) ? swaggerConfig.urls.map((item) => ({ url: item.url, name: item.name })) : null,
        hasValidatorUrl: Object.prototype.hasOwnProperty.call(swaggerConfig, 'validatorUrl'),
      }
      : null,
  }
}

function evaluateMatrixChecks(matrix) {
  const { counts, openapiOverview, tagPartition } = matrix
  addCheck({
    id: 'CONTROLLER-ROUTES',
    group: 'matrix',
    label: '后端控制器源码中真实存在 45 条 method+path 路由',
    expected: '45',
    actual: `${RUN.controllerRoutes.length} 条（${new Set(RUN.controllerRoutes.map((route) => route.file)).size} 个控制器）`,
    status: RUN.controllerRoutes.length === 45 ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'MATRIX-45-APIS',
    group: 'matrix',
    label: '45 个 API 逐项矩阵全部 PASS（method/path/operationId/tag/security/控制器路由）',
    expected: '45/45 PASS',
    actual: `${counts.pass}/${counts.total} PASS，FAIL=${counts.fail}；operationId 不匹配=${counts.operationIdMismatch}；控制器路由缺失=${counts.controllerRouteMissing}；OpenAPI 缺失=${counts.openapiMissing}；security 不匹配=${counts.securityMismatch}；重复 operationId=${JSON.stringify(counts.duplicateOperationIds)}`,
    status: counts.pass === 45 && counts.fail === 0 ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-BUSINESS-COUNT',
    group: 'matrix',
    label: 'OpenAPI 业务 path 总数与 operation 总数符合期望（唯一路径数 = 期望路径去重数；operation = 45；不含文档端点）',
    expected: `path=${matrix.counts.expectedUniquePathCount}（45 个 method+path 去重后的业务路径数）/ operation=45`,
    actual: `path=${openapiOverview.businessPathCount} / operation=${openapiOverview.businessOperationCount}；文档端点 operation=${openapiOverview.documentOperationCount} ${JSON.stringify(openapiOverview.documentPaths)}`,
    status: openapiOverview.businessPathCount === matrix.counts.expectedUniquePathCount && openapiOverview.businessOperationCount === 45 ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-OPERATION-IDS',
    group: 'matrix',
    label: 'OpenAPI operationId 严格等于 API-01～API-45 且唯一',
    expected: '45 个唯一 operationId',
    actual: `不匹配=${matrix.rows.filter((row) => row.operationId !== row.apiId).length}；重复=${JSON.stringify(counts.duplicateOperationIds)}`,
    status: matrix.rows.every((row) => row.operationId === row.apiId) && counts.duplicateOperationIds.length === 0 ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-TAGS',
    group: 'matrix',
    label: 'OpenAPI 按负责人确认的 10 个中文模块（tag）严格分组（允许后端实现带 1.~10. 序号前缀）',
    expected: '10 个 tag 名称（归一化后）与分组严格等于任务书 10 模块',
    actual: `tag 数=${openapiOverview.tagCount} ${JSON.stringify(openapiOverview.tags)}；tag 分组结论=${tagPartition.conclusion}；分组明细=${JSON.stringify(tagPartition.expectedModules.map((item) => ({ tag: item.expectedTag, exists: item.tagExists, apiSet: item.apiSetMatches })))}；多余 tag=${JSON.stringify(tagPartition.unexpectedTags)}`,
    status: openapiOverview.tagCount === 10 && tagPartition.conclusion === 'PASS' ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-PUBLIC-SECURITY',
    group: 'matrix',
    label: '公开接口（API-01/02/10/15/16/33/34 共 7 个）无 security，其余 38 个声明 Bearer security',
    expected: '公开=7 无 security；受保护=38 有 security',
    actual: `公开且无 security=${matrix.rows.filter((row) => row.expectedAuth === 'PUBLIC' && row.secured === false).length}/7；受保护且有 security=${matrix.rows.filter((row) => row.expectedAuth !== 'PUBLIC' && row.secured === true).length}/38；公开但错误声明=${matrix.rows.filter((row) => row.expectedAuth === 'PUBLIC' && row.secured).map((row) => row.apiId).join(',') || '无'}；受保护但缺 security=${matrix.rows.filter((row) => row.expectedAuth !== 'PUBLIC' && !row.secured).map((row) => row.apiId).join(',') || '无'}`,
    status: matrix.rows.filter((row) => row.expectedAuth === 'PUBLIC' && row.secured === false).length === 7
      && matrix.rows.filter((row) => row.expectedAuth !== 'PUBLIC' && row.secured === true).length === 38 ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-SECURITY-SCHEMES',
    group: 'matrix',
    label: 'OpenAPI securitySchemes 支持 JWT Bearer 在线调试鉴权',
    expected: '至少一个 http/bearer 或 apiKey(header, Authorization) 方案，且受保护接口声明 security',
    actual: `方案=${JSON.stringify(matrix.openapiOverview.securitySchemes)}；globalSecurity=${JSON.stringify(openapiOverview.globalSecurity)}`,
    status: (RUN.securityAnalysis && RUN.securityAnalysis.hasBearerScheme) ? 'PASS' : 'FAIL',
  })
  addCheck({
    id: 'OPENAPI-SECURED-OPERATIONS',
    group: 'matrix',
    label: '受保护接口均声明 security，公开接口未误声明 security',
    expected: '受保护 API（39 个）有 security；公开/登录接口（6 个）无 security',
    actual: `security 不匹配=${matrix.rows.filter((row) => row.reasons.some((reason) => reason.includes('security'))).map((row) => row.apiId).join(',') || '无'}`,
    status: matrix.rows.filter((row) => row.reasons.some((reason) => reason.includes('security'))).length === 0 ? 'PASS' : 'FAIL',
  })
  for (const moduleDef of matrix.moduleGrouping) {
    if (moduleDef.conclusion !== 'PASS') {
      addCheck({
        id: `MODULE-GROUP-${moduleDef.moduleKey}`,
        group: 'matrix',
        label: `模块分组一致性：${moduleDef.moduleName}`,
        expected: `${moduleDef.expectedApis.join(',')} 归属同一 tag`,
        actual: `实际 tag=${JSON.stringify(moduleDef.actualTags)}`,
        status: moduleDef.conclusion === 'WARN' ? 'WARN' : 'FAIL',
      })
    }
  }
}

// ---------------------------------------------------------------------------
// 真实 HTTP 验收（文档端点 / OpenAPI / 三角色权限）
// ---------------------------------------------------------------------------
async function loginRole(role, phone, password, label) {
  RUN.loginAttempts = RUN.loginAttempts || {}
  RUN.loginAttempts[role] = (RUN.loginAttempts[role] || 0) + 1
  const response = await post('/api/auth/login', { username: phone, password }, { label: `POST /api/auth/login（${role}）`, apiId: 'API-01' })
  const token = response.data && response.data.token ? String(response.data.token) : null
  const roleActual = response.data && response.data.user ? response.data.user.role : null
  const ok = response.status === 200 && response.code === 200 && isJwtLike(token) && roleActual === role
  addCheck({
    id: `HTTP-LOGIN-${role}`,
    group: 'http',
    label: `${label}：POST /api/auth/login 真实登录成功并取得 JWT`,
    expected: 'HTTP 200 / code 200 / role=' + role + ' / JWT',
    actual: `HTTP ${response.status} / code ${response.code} / role=${roleActual || '-'} / token=${token ? `JWT(${token.length}字符)` : '缺失'} / ${response.durationMs}ms`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: [response.ref],
  })
  if (ok) RUN.tokens[role] = token
  else RUN.loginFailures = { ...(RUN.loginFailures || {}), [role]: (RUN.loginFailures?.[role] || 0) + 1 }
  return { response, token, ok }
}

async function registerCustomerFixture() {
  const suffix = String(crypto.randomInt(1, 9999)).padStart(4, '0')
  const phone = `${CUSTOMER_PHONE_PREFIX}${suffix}`
  const password = `Kj#${crypto.randomBytes(9).toString('base64url')}`
  RUN.customer = { phone, password, nickname: 'Knife4j在线调试顾客', id: null, registered: false }
  const response = await post('/api/auth/register', { phone, nickname: RUN.customer.nickname, password }, { label: 'POST /api/auth/register（本脚本专用 CUSTOMER 夹具）', apiId: 'API-10' })
  const data = response.data || {}
  const ok = response.status === 201 && response.code === 200 && data.id && String(data.role) === 'CUSTOMER'
  if (ok) {
    RUN.customer.id = String(data.id)
    RUN.customer.registered = true
  }
  addCheck({
    id: 'HTTP-REGISTER-CUSTOMER',
    group: 'http',
    label: '真实 POST /api/auth/register 注册本脚本 CUSTOMER 夹具（固定 CUSTOMER 角色）',
    expected: 'HTTP 201 / code 200 / role=CUSTOMER / 记录 ID',
    actual: `HTTP ${response.status} / code ${response.code} / id=${RUN.customer.id || '缺失'} / phone=${maskPhoneValue(phone)} / role=${data.role || '-'} / ${response.durationMs}ms`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: [response.ref],
  })
  return { response, ok }
}

async function expectBusiness(response, { id, label, expectStatus, expectCode = 200, evidenceNote = '' }) {
  const ok = response.status === expectStatus && response.code === expectCode
  addCheck({
    id,
    group: 'http',
    label,
    expected: `HTTP ${expectStatus} / code ${expectCode}`,
    actual: `HTTP ${response.status} / code ${response.code} / msg=${response.msg || '-'} / ${response.durationMs}ms${evidenceNote ? ` / ${evidenceNote}` : ''}`,
    status: ok ? 'PASS' : 'FAIL',
    evidence: [response.ref],
  })
  return ok
}

async function runHttpAcceptance() {
  log('\n==============================================================')
  log('[HTTP] 1/4 接口文档端点检查')
  // 1) /doc.html
  const doc = await get('/doc.html', { label: 'GET /doc.html' })
  const docMarkers = []
  if (/knife4j/i.test(doc.text)) docMarkers.push('Knife4j 字样')
  if (/webjars\/js\/app/i.test(doc.text)) docMarkers.push('webjars/js/app 资源引用')
  if (/id=["']?app["']?/i.test(doc.text)) docMarkers.push('#app 挂载点')
  const docOk = doc.status === 200 && docMarkers.length >= 2
  addCheck({
    id: 'HTTP-DOC-HTML',
    group: 'http',
    label: 'GET /doc.html 返回 200 且 HTML 含 Knife4j UI 标志',
    expected: 'HTTP 200 + 至少 2 个 Knife4j UI 标志',
    actual: `HTTP ${doc.status} / content-type=${doc.contentType} / bytes=${doc.text.length} / 标志=${docMarkers.join('、') || '无'}`,
    status: docOk ? 'PASS' : 'FAIL',
    evidence: [doc.ref],
  })
  RUN.docHtml = { status: doc.status, markers: docMarkers, bytes: doc.text.length }

  // 2) /v3/api-docs（原始响应真实保存）
  const apiDocs = await get('/v3/api-docs', { label: 'GET /v3/api-docs' })
  const openapiJson = apiDocs.json
  const openapiOk = apiDocs.status === 200 && openapiJson && typeof openapiJson === 'object' && openapiJson.openapi && openapiJson.paths
  addCheck({
    id: 'HTTP-API-DOCS',
    group: 'http',
    label: 'GET /v3/api-docs 返回 200 且为合法 OpenAPI JSON',
    expected: 'HTTP 200 + openapi + paths',
    actual: `HTTP ${apiDocs.status} / bytes=${apiDocs.text.length} / openapi=${openapiJson ? openapiJson.openapi : '-'} / paths=${openapiJson ? Object.keys(openapiJson.paths || {}).length : '-'}`,
    status: openapiOk ? 'PASS' : 'FAIL',
    evidence: [apiDocs.ref],
  })
  RUN.openapiRawText = apiDocs.text
  if (openapiOk) {
    RUN.openapi = openapiJson
    RUN.securityAnalysis = analyzeOpenApiSecurity(openapiJson)
  }

  // 3) /v3/api-docs/swagger-config
  const swaggerConfig = await get('/v3/api-docs/swagger-config', { label: 'GET /v3/api-docs/swagger-config' })
  const configOk = swaggerConfig.status === 200 && swaggerConfig.json && typeof swaggerConfig.json === 'object'
  addCheck({
    id: 'HTTP-SWAGGER-CONFIG',
    group: 'http',
    label: 'GET /v3/api-docs/swagger-config 返回 200 JSON（Knife4j/springdoc 分组配置）',
    expected: 'HTTP 200 + JSON object',
    actual: `HTTP ${swaggerConfig.status} / bytes=${swaggerConfig.text.length} / keys=${swaggerConfig.json ? Object.keys(swaggerConfig.json).join(',') : '-'}`,
    status: configOk ? 'PASS' : 'FAIL',
    evidence: [swaggerConfig.ref],
  })
  RUN.swaggerConfigRawText = swaggerConfig.text
  RUN.swaggerConfig = swaggerConfig.json

  // 4) 控制器源码路由 + 45 API 矩阵
  if (openapiOk) {
    RUN.controllerRoutes = scanControllerRoutes()
    RUN.openapiInfo = buildOpenApiInfo(openapiJson, swaggerConfig.json)
    RUN.apiMatrix = buildOpenApiMatrix(openapiJson, RUN.controllerRoutes)
    evaluateMatrixChecks(RUN.apiMatrix)
  } else {
    addCheck({ id: 'MATRIX-45-APIS', group: 'matrix', label: '45 个 API 逐项矩阵', expected: '45/45 PASS', actual: 'OpenAPI 不可用，无法构建矩阵', status: 'BLOCKED' })
  }

  log('\n[HTTP] 2/4 匿名公开接口、三角色真实登录与夹具注册')
  const publicMerchants = await get('/api/merchants?page=1&size=5', { label: 'GET /api/merchants（匿名公开）', apiId: 'API-33' })
  await expectBusiness(publicMerchants, {
    id: 'HTTP-PUBLIC-MERCHANTS',
    label: '匿名访问公开商家接口 GET /api/merchants 返回 200（经真实后端）',
    expectStatus: 200,
    evidenceNote: `records=${Array.isArray(publicMerchants.data && publicMerchants.data.records) ? publicMerchants.data.records.length : '-'}`,
  })

  if (!ADMIN_PASSWORD) {
    addCheck({ id: 'HTTP-LOGIN-ADMIN', group: 'http', label: 'ADMIN 真实登录', expected: 'HTTP 200 + JWT', actual: '缺少环境变量 CAKE_ADMIN_PASSWORD', status: 'BLOCKED' })
  } else {
    await loginRole('ADMIN', ADMIN_PHONE, ADMIN_PASSWORD, 'ADMIN（138****0000）')
  }
  if (!MERCHANT_PASSWORD) {
    addCheck({ id: 'HTTP-LOGIN-MERCHANT', group: 'http', label: 'MERCHANT 真实登录', expected: 'HTTP 200 + JWT', actual: '缺少环境变量 CAKE_MERCHANT_PASSWORD', status: 'BLOCKED' })
  } else {
    await loginRole('MERCHANT', MERCHANT_PHONE, MERCHANT_PASSWORD, 'MERCHANT（139****0001）')
  }
  const registered = await registerCustomerFixture()
  if (registered.ok) {
    await loginRole('CUSTOMER', RUN.customer.phone, RUN.customer.password, `CUSTOMER（本脚本夹具 ${maskPhoneValue(RUN.customer.phone)}）`)
  } else {
    addCheck({ id: 'HTTP-LOGIN-CUSTOMER', group: 'http', label: 'CUSTOMER 真实登录', expected: 'HTTP 200 + JWT', actual: 'CUSTOMER 注册失败，无法登录', status: 'BLOCKED' })
  }

  log('\n[HTTP] 3/4 未认证 401 与越权 403')
  const unauthMe = await get('/api/users/me', { label: 'GET /api/users/me（未认证）', apiId: 'API-12' })
  await expectBusiness(unauthMe, { id: 'HTTP-UNAUTH-ME', label: '未认证访问 GET /api/users/me 返回 401（code 40102）', expectStatus: 401, expectCode: 40102 })
  const unauthAdminOrders = await get('/api/admin/orders?page=1&size=5', { label: 'GET /api/admin/orders（未认证）', apiId: 'API-42' })
  await expectBusiness(unauthAdminOrders, { id: 'HTTP-UNAUTH-ADMIN-ORDERS', label: '未认证访问 GET /api/admin/orders 返回 401（code 40102）', expectStatus: 401, expectCode: 40102 })

  const customerToken = RUN.tokens.CUSTOMER || null
  const merchantToken = RUN.tokens.MERCHANT || null
  const adminToken = RUN.tokens.ADMIN || null
  if (customerToken) {
    const cross = await get('/api/merchant/orders?page=1&size=5', { token: customerToken, label: 'GET /api/merchant/orders（CUSTOMER token 越权）' })
    await expectBusiness(cross, { id: 'HTTP-CUSTOMER-TO-MERCHANT', label: 'CUSTOMER token 调商家接口 GET /api/merchant/orders 返回 403（code 40302）', expectStatus: 403, expectCode: 40302 })
  } else {
    addCheck({ id: 'HTTP-CUSTOMER-TO-MERCHANT', group: 'http', label: 'CUSTOMER token 调商家接口 → 403', expected: 'HTTP 403 / code 40302', actual: 'CUSTOMER token 缺失', status: 'BLOCKED' })
  }
  if (merchantToken) {
    const cross = await get('/api/admin/orders?page=1&size=5', { token: merchantToken, label: 'GET /api/admin/orders（MERCHANT token 越权）' })
    await expectBusiness(cross, { id: 'HTTP-MERCHANT-TO-ADMIN', label: 'MERCHANT token 调平台接口 GET /api/admin/orders 返回 403（code 40302）', expectStatus: 403, expectCode: 40302 })
  } else {
    addCheck({ id: 'HTTP-MERCHANT-TO-ADMIN', group: 'http', label: 'MERCHANT token 调平台接口 → 403', expected: 'HTTP 403 / code 40302', actual: 'MERCHANT token 缺失', status: 'BLOCKED' })
  }
  if (adminToken) {
    const accept = await post('/api/merchant/orders/1/accept', {}, { token: adminToken, label: 'POST /api/merchant/orders/1/accept（ADMIN token 越权履约）' })
    await expectBusiness(accept, { id: 'HTTP-ADMIN-ACCEPT', label: 'ADMIN token 调商家履约 POST /api/merchant/orders/{id}/accept 返回 403（code 40302）', expectStatus: 403, expectCode: 40302 })
  } else {
    addCheck({ id: 'HTTP-ADMIN-ACCEPT', group: 'http', label: 'ADMIN token 调商家履约 → 403', expected: 'HTTP 403 / code 40302', actual: 'ADMIN token 缺失', status: 'BLOCKED' })
  }

  log('\n[HTTP] 4/4 三角色查询本人/本店/平台数据')
  if (customerToken) {
    const orders = await get('/api/orders?page=1&size=10', { token: customerToken, label: 'GET /api/orders（CUSTOMER 本人）', apiId: 'API-23' })
    await expectBusiness(orders, { id: 'HTTP-CUSTOMER-ORDERS', label: 'CUSTOMER token 查询本人订单 GET /api/orders 返回 200', expectStatus: 200 })
  } else {
    addCheck({ id: 'HTTP-CUSTOMER-ORDERS', group: 'http', label: 'CUSTOMER token 查询本人订单 → 200', expected: 'HTTP 200', actual: 'CUSTOMER token 缺失', status: 'BLOCKED' })
  }
  if (merchantToken) {
    const orders = await get('/api/merchant/orders?page=1&size=10', { token: merchantToken, label: 'GET /api/merchant/orders（MERCHANT 本店）', apiId: 'API-07' })
    await expectBusiness(orders, { id: 'HTTP-MERCHANT-ORDERS', label: 'MERCHANT token 查询本店订单 GET /api/merchant/orders 返回 200', expectStatus: 200 })
  } else {
    addCheck({ id: 'HTTP-MERCHANT-ORDERS', group: 'http', label: 'MERCHANT token 查询本店订单 → 200', expected: 'HTTP 200', actual: 'MERCHANT token 缺失', status: 'BLOCKED' })
  }
  if (adminToken) {
    const orders = await get('/api/admin/orders?page=1&size=10', { token: adminToken, label: 'GET /api/admin/orders（ADMIN 平台）', apiId: 'API-42' })
    await expectBusiness(orders, { id: 'HTTP-ADMIN-ORDERS', label: 'ADMIN token 查询平台订单 GET /api/admin/orders 返回 200', expectStatus: 200 })
  } else {
    addCheck({ id: 'HTTP-ADMIN-ORDERS', group: 'http', label: 'ADMIN token 查询平台订单 → 200', expected: 'HTTP 200', actual: 'ADMIN token 缺失', status: 'BLOCKED' })
  }
}

// ---------------------------------------------------------------------------
// 浏览器验收主流程（Chrome / Edge 各自执行）
// ---------------------------------------------------------------------------
async function runBrowserLoginFlow(ctx, page) {
  if (RUN.loginFailures && RUN.loginFailures.ADMIN && !RUN.tokens.ADMIN) {
    throw new Error('ADMIN 真实 HTTP 登录已失败一次，为避免共享账号连续失败锁定（5 次失败锁 10 分钟），跳过浏览器页面重复登录')
  }
  await openApiViaMenu(ctx, page, 'API-01', '/api/auth/login')
  await saveScreenshot(ctx, page, '03-api-01-detail', 'API-01 登录接口详情页（文档视图）')
  await openDebugTab(ctx, page, 'API-01')
  const rawState = await ensureRawContentType(page)
  browserCheck(ctx, 'login-content-type', `${ctx.label}：登录接口调试面板为 raw(application/json) 请求体模式`, rawState.exists ? Boolean(rawState.checked) || rawState.switched : true, JSON.stringify(rawState))
  await saveScreenshot(ctx, page, '04-api-01-debug-panel', 'API-01 调试面板（页面自动生成的请求体示例，发送前）')
  if (!ADMIN_PASSWORD) throw new Error('缺少 CAKE_ADMIN_PASSWORD，无法在页面 UI 执行登录接口')
  const loginBody = JSON.stringify({ username: ADMIN_PHONE, password: ADMIN_PASSWORD }, null, 2)
  const setResult = await setDebugRequestBody(page, loginBody)
  browserCheck(ctx, 'login-body-set', `${ctx.label}：已在调试面板写入登录 JSON 请求体`, Boolean(setResult && setResult.ok), JSON.stringify({ ok: setResult && setResult.ok, editors: setResult && setResult.editors }))
  await sleep(400)
  const debugState = await readDebugState(page)
  const requestEditorText = (debugState.requestEditors || []).map((item) => String(item.value || '')).join('\n')
  browserCheck(ctx, 'login-body-visible', `${ctx.label}：调试面板请求体编辑器已显示 username/password 字段`, requestEditorText.includes('username') && requestEditorText.includes('password'), `请求体长度=${requestEditorText.length}`)
  const sendTs = await clickSend(ctx, page, 'API-01')
  const { session, rawBody } = await waitUiDebugResponse(ctx, page, 'API-01', '/api/auth/login', sendTs)
  let parsed = null
  try { parsed = rawBody ? JSON.parse(rawBody) : null } catch { parsed = null }
  const token = parsed && parsed.data && parsed.data.token ? String(parsed.data.token) : null
  const statusOk = session.request.status === 200 && session.dom.statusCode === 200
  browserCheck(ctx, 'login-status', `${ctx.label}：页面 UI 在线执行登录接口返回真实 HTTP 200`, statusOk, `CDP status=${session.request.status} DOM 响应码=${session.dom.statusCode} 状态栏=${firstLine(session.dom.statusText)}`)
  browserCheck(ctx, 'login-token', `${ctx.label}：页面登录响应正文包含真实 JWT（证据中脱敏）`, Boolean(token && isJwtLike(token)), token ? `JWT(${token.length}字符)` : '未取得 JWT')
  browserCheck(ctx, 'login-page-origin', `${ctx.label}：登录请求由 doc.html 页面发出（CDP Network requestId=${session.request.requestId}）`, Boolean(session.request.fromPage) && session.request.postDataLength > 0, `documentURL=${truncate(session.request.documentURL, 120)} method=${session.request.method} url=${session.request.url} postDataLength=${session.request.postDataLength} responseBodyLength=${session.cdp.responseBodyLength}`)
  ctx.pageLoginToken = token
  if (token) ctx.screenshotSecrets.push(token)
  const shot = await saveScreenshot(ctx, page, '05-api-01-login-response-200', 'API-01 页面在线发送登录请求的真实响应（HTTP 200；JWT、手机号、密码已脱敏）')
  session.screenshot = shot.file
  session.label = '页面 UI 在线执行登录接口'
  session.expectStatus = 200
  session.expectBusinessCode = 200
  ctx.debugSessions.push(session)
  return token
}

async function runBrowserAcceptance(definition) {
  const ctx = createBrowserRun(definition)
  ctx.screenshotSecrets = []
  let host = null
  let page = null
  try {
    log(`\n[浏览器] ${ctx.label} 启动：${definition.executable}`)
    host = await BrowserHost.start(definition.executable, definition.name)
    ctx.host = host
    ctx.browserVersion = host.version ? host.version.Browser : 'unknown'
    const target = await host.firstPageTarget()
    page = await Page.connect(ctx, ctx.label, target.id, target.webSocketDebuggerUrl)
    ctx.page = page
    await page.enableDomains()
    await page.setViewport(VIEWPORT.width, VIEWPORT.height)
    if (RUN.securityAnalysis) {
      ctx.authMechanism = { ...RUN.securityAnalysis }
      ctx.authMechanism.mechanism = RUN.securityAnalysis.mechanism
    }
    for (const token of Object.values(RUN.tokens)) if (token) ctx.screenshotSecrets.push(token)
    if (ctx.authMechanism) {
      browserAttempt(ctx, 'auth-mechanism', `鉴权配置方案=${ctx.authMechanism.mechanism}（${ctx.authMechanism.mechanismReason}）`, 'PASS')
    }

    // 1) 首页
    const home = await openDocHome(ctx, page)
    const docEntry = page.network.find((entry) => entry.pathname === '/doc.html' && entry.method === 'GET')
    browserCheck(ctx, 'doc-http', `${ctx.label}：真实浏览器导航 /doc.html 返回 HTTP 200`, Boolean(docEntry && docEntry.status === 200), `CDP status=${docEntry ? docEntry.status : '未捕获'} mimeType=${docEntry ? docEntry.mimeType : '-'}`)
    browserCheck(ctx, 'doc-render', `${ctx.label}：Knife4j UI 渲染成功（菜单/标题可见）`, Boolean(home && home.hasMenu && home.textLength > 80), JSON.stringify(home))
    await saveScreenshot(ctx, page, '01-doc-home', 'doc.html 首页（Knife4j 文档首页）')

    // 2) 接口清单（10 模块 / 45 接口）
    await page.setViewport(MENU_VIEWPORT.width, MENU_VIEWPORT.height)
    await sleep(400)
    const expandedGroups = await expandAllMenuGroups(page)
    const menu = await readMenuState(page)
    ctx.menu = menu
    ctx.language = menu.language
    await sleep(500)
    const domCounts = await page.evaluate(`(() => {
      const menuRoot = document.querySelector('.knife4j-menu, .knife4j-menu-all');
      return {
        methodBadges: menuRoot ? menuRoot.querySelectorAll('.knife4j-menu-line').length : 0,
        submenuTitles: Array.from(document.querySelectorAll('.knife4j-menu .ant-menu-submenu-title, .knife4j-menu-all .ant-menu-submenu-title')).map((element) => (element.innerText || '').trim()),
        anchorCount: menuRoot ? menuRoot.querySelectorAll('a[href]').length : 0,
      };
    })()`)
    const menuApiItems = (menu.flat || []).filter((entry) => entry.method)
    const expectedTagNames = RUN.openapiInfo && RUN.openapiInfo.tags ? RUN.openapiInfo.tags.map((tag) => tag.name) : []
    const menuGroupNames = (menu.topLevel || []).filter((entry) => entry.childCount > 0).map((entry) => entry.name)
    const foundTags = expectedTagNames.filter((tag) => menuGroupNames.some((name) => normalizeTagName(name) === normalizeTagName(tag)))
    const menuIds = menuApiItems.map((entry) => String(entry.path || '').split('/').filter(Boolean).pop())
    const missingMenuIds = EXPECTED_APIS.map((api) => api.id).filter((id) => !menuIds.includes(id))
    browserCheck(ctx, 'menu-groups', `${ctx.label}：接口清单可见 ${foundTags.length}/10 个模块（tag）`, foundTags.length === 10, `菜单分组名=${JSON.stringify(menuGroupNames)}；期望 tag=${JSON.stringify(expectedTagNames)}；已逐组展开=${expandedGroups} 组`)
    browserCheck(ctx, 'menu-apis', `${ctx.label}：接口清单可见 45 个接口（DOM 方法徽标 ${domCounts.methodBadges} 个）`, domCounts.methodBadges === 45 && menuApiItems.length === 45 && missingMenuIds.length === 0, `DOM 方法徽标=${domCounts.methodBadges}；menuData 接口项=${menuApiItems.length}；缺失=${JSON.stringify(missingMenuIds)}；菜单链接数=${domCounts.anchorCount}`)
    await applyMenuScreenshotCss(page)
    await sleep(500)
    await saveScreenshot(ctx, page, '02-api-menu-10-groups-45-apis', '接口清单：10 个模块 / 45 个接口全部可见（Chrome/Edge 同源真实页面；为单屏展示临时展开全部分组）')
    await removeMenuScreenshotCss(page)
    await page.setViewport(VIEWPORT.width, VIEWPORT.height)
    await sleep(400)

    // 3) 页面 UI 在线执行登录接口
    const pageLoginToken = await runBrowserLoginFlow(ctx, page)
    const effectiveAdminToken = pageLoginToken || RUN.tokens.ADMIN || null

    // 4) 配置 Authorization（Authorize / 全局参数）
    if (!effectiveAdminToken) throw new Error('未取得 ADMIN JWT，无法配置 Authorize/全局参数')
    if (RUN.tokens.ADMIN) ctx.screenshotSecrets.push(RUN.tokens.ADMIN)
    const authResult = await configureAuthorization(ctx, page, 'ADMIN', effectiveAdminToken)
    await saveScreenshot(ctx, page, '06-auth-config', 'Knife4j Authorize/全局参数配置 Authorization: Bearer <JWT>（值已脱敏）')
    browserCheck(ctx, 'auth-config-effective', `${ctx.label}：Authorize/全局参数配置已保存（${authResult.mechanism}）`, Boolean(authResult.stored), JSON.stringify({ mechanism: authResult.mechanism, rows: authResult.rows }))

    // 5) 受保护接口：ADMIN → 200
    await runUiDebugSession(ctx, page, {
      apiId: 'API-42',
      label: 'ADMIN 页面调试 GET /api/admin/orders',
      expectStatus: 200,
      expectBusinessCode: 200,
      screenshotName: '07-admin-admin-orders-200',
      screenshotNote: 'ADMIN 通过页面调试平台订单接口：HTTP 200 + 真实响应正文',
    })

    // 6) 清除 Authorization → 匿名 401
    const cleared = await clearAuthorization(ctx, page)
    browserCheck(ctx, 'clear-auth', `${ctx.label}：已清除 Authorization 配置`, Boolean(cleared.cleared), JSON.stringify(cleared))
    await runUiDebugSession(ctx, page, {
      apiId: 'API-12',
      label: '匿名页面调试 GET /api/users/me',
      expectStatus: 401,
      expectBusinessCode: 40102,
      screenshotName: '08-anon-users-me-401',
      screenshotNote: '清除 Authorization 后页面调试受保护接口：HTTP 401 / code 40102',
      requireAuthHeader: false,
    })

    // 7) 受保护接口：MERCHANT → 200
    if (!RUN.tokens.MERCHANT) throw new Error('缺少 MERCHANT JWT，无法完成 MERCHANT 页面调试')
    ctx.screenshotSecrets.push(RUN.tokens.MERCHANT)
    await configureAuthorization(ctx, page, 'MERCHANT', RUN.tokens.MERCHANT)
    await runUiDebugSession(ctx, page, {
      apiId: 'API-07',
      label: 'MERCHANT 页面调试 GET /api/merchant/orders',
      expectStatus: 200,
      expectBusinessCode: 200,
      screenshotName: '09-merchant-merchant-orders-200',
      screenshotNote: 'MERCHANT 通过页面调试本店订单接口：HTTP 200 + 真实响应正文',
    })

    // 8) 受保护接口：CUSTOMER → 200
    if (!RUN.tokens.CUSTOMER) throw new Error('缺少 CUSTOMER JWT，无法完成 CUSTOMER 页面调试')
    ctx.screenshotSecrets.push(RUN.tokens.CUSTOMER)
    await configureAuthorization(ctx, page, 'CUSTOMER', RUN.tokens.CUSTOMER)
    await runUiDebugSession(ctx, page, {
      apiId: 'API-23',
      label: 'CUSTOMER 页面调试 GET /api/orders',
      expectStatus: 200,
      expectBusinessCode: 200,
      screenshotName: '10-customer-orders-200',
      screenshotNote: 'CUSTOMER 通过页面调试本人订单接口：HTTP 200 + 真实响应正文',
    })

    // 9) CUSTOMER 越权 → 403
    await runUiDebugSession(ctx, page, {
      apiId: 'API-17',
      label: 'CUSTOMER 页面调试 GET /api/merchant/products（越权）',
      expectStatus: 403,
      expectBusinessCode: 40302,
      screenshotName: '11-customer-merchant-products-403',
      screenshotNote: 'CUSTOMER 通过页面调试商家商品接口：HTTP 403 / code 40302（越权拒绝）',
    })
  } catch (error) {
    ctx.failure = redactText(error && error.message ? error.message : String(error))
    log(`[浏览器] ${ctx.label} 执行失败：${ctx.failure}`)
    log(`[浏览器] 失败堆栈：${truncate(error && error.stack ? error.stack : String(error), 2500)}`)
    if (page && !page.closed) {
      try {
        const debugSnapshot = await readDebugState(page)
        ctx.attempts.push({ step: 'failure-debug-state', status: 'INFO', detail: redactText(truncate(JSON.stringify({ statusText: debugSnapshot.statusText, urlValue: debugSnapshot.urlValue, tablesRows: (debugSnapshot.tables || []).length, requestEditors: (debugSnapshot.requestEditors || []).length, responseEditors: (debugSnapshot.responseEditors || []).length, debugText: debugSnapshot.debugText }), 3000)), at: nowIso() })
      } catch { /* 忽略 */ }
      try { await saveScreenshot(ctx, page, '99-failure-state', `执行中断时的页面状态（${firstLine(ctx.failure)}）`) } catch { /* 忽略 */ }
    }
    browserCheck(ctx, 'fatal', `${ctx.label}：浏览器在线调试执行中断`, false, firstLine(ctx.failure))
    addDefect('BLOCKED', `${ctx.label} 浏览器在线调试未完成`, ctx.failure, ctx.screenshots.map((item) => item.file))
  } finally {
    try { if (page) await page.close() } catch { /* 忽略 */ }
    try { if (host) await host.close() } catch { /* 忽略 */ }
    const fatal = ctx.checks.some((check) => check.id === 'fatal' && check.status === 'FAIL')
    const failed = ctx.checks.filter((check) => check.status === 'FAIL')
    ctx.conclusion = fatal ? 'BLOCKED' : (failed.length ? 'FAIL' : (ctx.checks.length ? 'PASS' : 'BLOCKED'))
    try { await writeBrowserEvidence(ctx) } catch (error) { log(`[浏览器] 证据写盘失败：${firstLine(error.message)}`) }
  }
  return ctx
}

async function writeBrowserEvidence(ctx) {
  await fs.mkdir(ctx.outputDir, { recursive: true })
  const redactList = (list) => (list || []).map((item) => ({ ...item, text: redactText(item.text || ''), detail: item.detail ? redactText(item.detail) : undefined }))
  const evidence = {
    browser: ctx.browser,
    label: ctx.label,
    browserVersion: ctx.browserVersion,
    baseUrl: BASE,
    docUrl: DOC_HTML_URL,
    language: ctx.language,
    authMechanism: ctx.authMechanism ? {
      mechanism: ctx.authMechanism.mechanism,
      schemeName: ctx.authMechanism.bearerSchemeName || null,
      schemes: ctx.authMechanism.schemes,
      reason: ctx.authMechanism.mechanismReason,
    } : null,
    menu: ctx.menu ? {
      topLevel: ctx.menu.topLevel,
      apiItemCount: (ctx.menu.flat || []).filter((entry) => entry.method).length,
      title: ctx.menu.title,
    } : null,
    checks: ctx.checks,
    attempts: ctx.attempts,
    screenshots: ctx.screenshots,
    debugSessions: ctx.debugSessions,
    consoleErrors: redactList(ctx.consoleErrors),
    consoleWarnings: redactList(ctx.consoleWarnings),
    consoleNoise: redactList(ctx.consoleNoise),
    networkFailures: ctx.networkFailures,
    failure: ctx.failure,
    conclusion: ctx.conclusion,
    generatedAt: nowIso(),
  }
  await fs.writeFile(path.join(ctx.outputDir, `${ctx.browser}-evidence.json`), JSON.stringify(evidence, null, 2), 'utf8')
  await fs.writeFile(path.join(ctx.outputDir, `${ctx.browser}-console-log.json`), JSON.stringify({
    browser: ctx.browser,
    consoleErrors: evidence.consoleErrors,
    consoleWarnings: evidence.consoleWarnings,
    consoleNoise: evidence.consoleNoise,
    networkFailures: evidence.networkFailures,
  }, null, 2), 'utf8')
  await fs.writeFile(path.join(ctx.outputDir, `${ctx.browser}-network-debug.json`), JSON.stringify({
    browser: ctx.browser,
    note: '页面 UI 调试请求的 CDP Network 记录（响应正文以长度/哈希/脱敏片段记录，Authorization/JWT 不落盘）',
    sessions: ctx.debugSessions,
  }, null, 2), 'utf8')
}

// ---------------------------------------------------------------------------
// CUSTOMER 夹具清理（隔离 MySQL 3319，按记录 ID 精确删除）
// ---------------------------------------------------------------------------
const MYSQL_BASE_ARGS = () => [
  '-u', 'root', '--skip-password',
  '-h', OPT.dbHost, '-P', OPT.dbPort,
  '--default-character-set=utf8mb4',
  `--database=${OPT.dbName}`,
  '-N', '-B',
]

function mysqlExec(statement, purpose) {
  const started = Date.now()
  const output = execFileSync(OPT.mysql, MYSQL_BASE_ARGS(), {
    input: statement,
    encoding: 'utf8',
    timeout: 45000,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  return { output: String(output || '').trim(), durationMs: Date.now() - started, purpose }
}

function mysqlScalar(statement, purpose) {
  const result = mysqlExec(statement, purpose)
  const first = result.output.split(/\r?\n/).filter(Boolean)[0]
  return first === undefined ? null : first
}

async function cleanupCustomerFixture() {
  log('\n==============================================================')
  log('[CLEANUP] 清理本脚本注册的 CUSTOMER 夹具（按隔离库记录 ID 精确删除）')
  RUN.cleanup.performed = false
  RUN.cleanup.deletes = []
  RUN.cleanup.errors = []
  if (!RUN.customer || !RUN.customer.registered || !RUN.customer.id) {
    RUN.cleanup.performed = true
    RUN.cleanup.note = '本轮未成功注册 CUSTOMER 夹具，无需清理'
    addCheck({
      id: 'CLEANUP-CUSTOMER',
      group: 'cleanup',
      label: 'CUSTOMER 夹具清理（按记录 ID 精确删除）',
      expected: '无需清理 / 已删除',
      actual: '本轮未成功注册 CUSTOMER 夹具，无需清理',
      status: 'PASS',
    })
    log('[CLEANUP] 无夹具需要清理')
    return
  }
  const id = String(RUN.customer.id)
  if (!/^\d+$/.test(id)) {
    RUN.cleanup.errors.push(`夹具 ID 非十进制：${id}`)
    addCheck({ id: 'CLEANUP-CUSTOMER', group: 'cleanup', label: 'CUSTOMER 夹具清理', expected: '按记录 ID 精确删除', actual: `ID 非十进制，拒绝执行：${id}`, status: 'FAIL' })
    return
  }
  if (!existsSync(OPT.mysql)) {
    RUN.cleanup.errors.push(`未找到 MySQL 客户端：${OPT.mysql}`)
    addCheck({ id: 'CLEANUP-CUSTOMER', group: 'cleanup', label: 'CUSTOMER 夹具清理', expected: '按记录 ID 精确删除', actual: `未找到 MySQL 客户端：${OPT.mysql}`, status: 'FAIL' })
    return
  }
  try {
    const before = mysqlScalar(`SELECT COUNT(*) FROM sys_user WHERE id=${id};`, '清理前确认夹具用户存在')
    const orderRefs = mysqlScalar(`SELECT COUNT(*) FROM cake_order WHERE user_id=${id};`, '确认夹具用户无订单引用')
    RUN.cleanup.performed = true
    RUN.cleanup.target = { table: 'sys_user', id, phoneMasked: maskPhoneValue(RUN.customer.phone) }
    RUN.cleanup.counts = { before: Number(before), orderRefs: Number(orderRefs) }
    if (Number(before) === 1) {
      mysqlExec(`DELETE FROM sys_user WHERE id=${id};`, '按记录 ID 删除本轮注册的 CUSTOMER 夹具')
      RUN.cleanup.deletes.push({ target: 'sys_user', id, attempted: 1 })
      log(`[CLEANUP] 已按记录 ID 删除 sys_user.id=${id}（手机号 ${maskPhoneValue(RUN.customer.phone)}）`)
    } else {
      log(`[CLEANUP] 清理前记录数为 ${before}，未执行删除（可能已被其他流程清理）`)
      RUN.cleanup.deletes.push({ target: 'sys_user', id, attempted: 0, note: `before=${before}` })
    }
    const after = mysqlScalar(`SELECT COUNT(*) FROM sys_user WHERE id=${id};`, '清理后确认夹具用户已删除')
    RUN.cleanup.counts.after = Number(after)
    const ok = Number(after) === 0 && Number(orderRefs) === 0 && Number(before) <= 1
    addCheck({
      id: 'CLEANUP-CUSTOMER',
      group: 'cleanup',
      label: 'CUSTOMER 夹具清理（隔离库按记录 ID 精确删除，不删其他数据）',
      expected: 'sys_user 记录删除后剩余 0；无订单引用；未触碰其他数据',
      actual: `库=${OPT.dbHost}:${OPT.dbPort}/${OPT.dbName}；sys_user.id=${id}；清理前=${before}；订单引用=${orderRefs}；清理后=${after}；手机号=${maskPhoneValue(RUN.customer.phone)}`,
      status: ok ? 'PASS' : 'FAIL',
    })
  } catch (error) {
    RUN.cleanup.errors.push(redactText(error.message))
    addCheck({
      id: 'CLEANUP-CUSTOMER',
      group: 'cleanup',
      label: 'CUSTOMER 夹具清理（隔离库按记录 ID 精确删除）',
      expected: '按记录 ID 精确删除',
      actual: `清理失败：${firstLine(error.message)}`,
      status: 'FAIL',
    })
  }
}

// ---------------------------------------------------------------------------
// 证据写盘
// ---------------------------------------------------------------------------
function mdCell(value) {
  return String(value === null || value === undefined ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
function mdRow(cells) {
  return `| ${cells.map(mdCell).join(' | ')} |`
}

function buildMatrixMarkdown(matrix) {
  const lines = []
  lines.push('# TC-37 Knife4j/OpenAPI 45 API 矩阵')
  lines.push('')
  lines.push(`- 生成时间：${matrix.generatedAt}`)
  lines.push(`- 后端：${matrix.baseUrl}`)
  lines.push(`- OpenAPI：${OPENAPI_URL}（原始响应见 [openapi.json](openapi.json)）`)
  lines.push(`- 接口文档：${DOC_HTML_URL}`)
  lines.push(`- 运行标识：${matrix.runTag}`)
  lines.push('')
  lines.push('## 判定规则')
  lines.push('')
  lines.push('逐项对比三维来源：① 需求/README 的 45 API 期望清单 + 负责人 Phase 13.1 任务书确认的 10 个 tag 与鉴权口径 ② 真实 `GET /v3/api-docs` 响应 ③ 后端控制器源码中的真实路由。method/path/operationId 必须严格一致；10 个 tag 名称必须与任务书一致（后端实际实现带「1.」～「10.」序号前缀，比较时归一化序号前缀）；公开接口 7 个不得声明 security、其余 38 个必须声明 bearerAuth。任一不一致即 FAIL。')
  lines.push('')
  lines.push('## 总览')
  lines.push('')
  lines.push(`| 指标 | 值 |`)
  lines.push('| --- | --- |')
  lines.push(`| 期望 API 数 | ${matrix.expectations.apiCount} |`)
  lines.push(`| 期望业务路径数（45 个 method+path 去重） | ${matrix.counts.expectedUniquePathCount} |`)
  lines.push(`| 矩阵 PASS / FAIL / 合计 | ${matrix.counts.pass} / ${matrix.counts.fail} / ${matrix.counts.total} |`)
  lines.push(`| OpenAPI 业务 path 数 | ${matrix.openapiOverview.businessPathCount} |`)
  lines.push(`| OpenAPI 业务 operation 数 | ${matrix.openapiOverview.businessOperationCount} |`)
  lines.push(`| OpenAPI 文档端点 operation 数（已排除出业务统计） | ${matrix.openapiOverview.documentOperationCount} |`)
  lines.push(`| OpenAPI tag 数 | ${matrix.openapiOverview.tagCount} |`)
  lines.push(`| operationId 不匹配 | ${matrix.counts.operationIdMismatch} |`)
  lines.push(`| 重复 operationId | ${JSON.stringify(matrix.counts.duplicateOperationIds)} |`)
  lines.push(`| 控制器源码路由缺失 | ${matrix.counts.controllerRouteMissing} |`)
  lines.push(`| 矩阵总结论 | **${matrix.conclusion}** |`)
  lines.push('')
  lines.push('## 45 API 逐项矩阵')
  lines.push('')
  lines.push('| API | Method | Path | 期望鉴权 | 控制器源码路由 | OpenAPI 存在 | 实际操作 | operationId | tag | security | 期望模块 | 结论 | 原因 |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const row of matrix.rows) {
    lines.push(mdRow([
      row.apiId,
      row.expectedMethod,
      `\`${row.expectedPath}\``,
      row.expectedAuth,
      row.controllerRouteExists ? `存在（${row.controllerRouteFile}:${row.controllerRouteLine}）` : '缺失',
      row.openapiFound ? '是' : '否',
      row.openapiFound ? `${row.actualMethod} ${row.actualPath}` : '-',
      row.operationId || '-',
      JSON.stringify(row.tags),
      row.secured === null ? '-' : (row.secured ? `是（${row.securityRequirementKeys.join(',')}）` : '否'),
      row.expectedModuleName || '-',
      row.conclusion === 'PASS' ? 'PASS' : 'FAIL',
      row.reasons.length ? row.reasons.join('；') : '-',
    ]))
  }
  lines.push('')
  lines.push('## 10 模块 / tag 分组一致性')
  lines.push('')
  lines.push('| 模块 | 期望 API | 实际 tag | 结论 |')
  lines.push('| --- | --- | --- | --- |')
  for (const moduleDef of matrix.moduleGrouping) {
    lines.push(mdRow([moduleDef.moduleName, moduleDef.expectedApis.join(','), JSON.stringify(moduleDef.actualTags), moduleDef.conclusion]))
  }
  lines.push('')
  lines.push(`- OpenAPI 实际 tag 集合（${matrix.openapiOverview.tagCount} 个）：${matrix.openapiOverview.tags.map((tag) => `\`${tag}\``).join('、')}`)
  lines.push(`- tag 分组与 10 模块集合对比结论：**${matrix.tagPartition.conclusion}**`)
  lines.push('')
  lines.push('## OpenAPI 业务路径清单（45 条，已排除文档端点）')
  lines.push('')
  for (const apiPath of matrix.openapiOverview.businessPaths) lines.push(`- \`${apiPath}\``)
  lines.push('')
  lines.push('## 文档端点（不计入业务接口统计）')
  lines.push('')
  for (const apiPath of matrix.openapiOverview.documentPaths) lines.push(`- \`${apiPath}\``)
  if (matrix.openapiOverview.documentPaths.length === 0) lines.push('- 无')
  lines.push('')
  lines.push('## securitySchemes')
  lines.push('')
  lines.push('| 名称 | type | scheme | bearerFormat | in | headerName |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const scheme of Object.entries(matrix.openapiOverview.securitySchemes).map(([name, value]) => ({ name, ...value }))) {
    lines.push(mdRow([scheme.name, scheme.type, scheme.scheme, scheme.bearerFormat, scheme.in, scheme.headerName]))
  }
  lines.push('')
  return lines.join('\n')
}

function findCheckInBrowsers(suffix) {
  const results = []
  for (const run of RUN.browserRuns) {
    const check = run.checks.find((item) => item.id === suffix)
    if (check) results.push({ browser: run.browser, ...check })
  }
  return results
}

function buildPermissionRecordsMd() {
  const getCheck = (id) => RUN.checks.find((item) => item.id === id)
  const browserSuffixes = (suffix) => findCheckInBrowsers(suffix)
  const screenshotBySuffix = {
    'API-23-status': '10-customer-orders-200.png',
    'API-07-status': '09-merchant-merchant-orders-200.png',
    'API-42-status': '07-admin-admin-orders-200.png',
    'API-12-status': '08-anon-users-me-401.png',
    'API-17-status': '11-customer-merchant-products-403.png',
  }
  const rows = []
  const addRow = (no, name, expectation, httpChecks, browserSuffix, extraEvidence) => {
    const httpResults = httpChecks.map((id) => ({ id, check: getCheck(id) })).filter((item) => item.check)
    const browserResults = browserSuffix ? browserSuffixes(browserSuffix) : []
    const all = [...httpResults.map((item) => item.check.status), ...browserResults.map((item) => item.status)]
    const status = all.length === 0 ? 'BLOCKED' : (all.every((value) => value === 'PASS') ? 'PASS' : (all.some((value) => value === 'FAIL') ? 'FAIL' : 'BLOCKED'))
    const evidence = [
      ...httpResults.map((item) => `${item.id}（http-log.jsonl ${item.check.evidence.join(',')}）`),
      ...browserResults.map((item) => `browser/${item.browser}/${item.browser}-evidence.json 检查项 ${item.id}`),
      ...browserResults.filter((item) => screenshotBySuffix[item.id]).map((item) => `browser/${item.browser}/${screenshotBySuffix[item.id]}`),
      ...extraEvidence,
    ]
    rows.push({ no, name, expectation, status, actual: httpResults.concat(browserResults).map((item) => `${item.id || item.browser}: ${item.check ? item.check.actual : item.detail}`).join('；'), evidence })
  }
  addRow(1, '匿名公开接口可访问', 'GET /api/merchants 等公开接口无需登录返回 200，OpenAPI 未声明 security', ['HTTP-PUBLIC-MERCHANTS'], null, ['api-matrix.json：API-02/15/16/33/34 的 security 为空'])
  addRow(2, 'CUSTOMER 仅本人数据', 'CUSTOMER token 查询本人订单返回 200；页面 UI 在线调试同样 200', ['HTTP-CUSTOMER-ORDERS'], 'API-23-status', [])
  addRow(3, 'MERCHANT 仅本店数据', 'MERCHANT token 查询本店订单返回 200；页面 UI 在线调试同样 200', ['HTTP-MERCHANT-ORDERS'], 'API-07-status', [])
  addRow(4, 'ADMIN 平台数据', 'ADMIN token 查询平台订单返回 200；页面 UI 在线调试同样 200', ['HTTP-ADMIN-ORDERS'], 'API-42-status', [])
  addRow(5, '未认证拒绝', '无 token 访问受保护接口返回 401（code 40102）；页面 UI 同样 401', ['HTTP-UNAUTH-ME', 'HTTP-UNAUTH-ADMIN-ORDERS'], 'API-12-status', [])
  addRow(6, 'CUSTOMER 越权拒绝', 'CUSTOMER token 调商家接口返回 403（code 40302）；页面 UI 同样 403', ['HTTP-CUSTOMER-TO-MERCHANT'], 'API-17-status', [])
  addRow(7, 'MERCHANT 越权拒绝', 'MERCHANT token 调平台接口返回 403（code 40302）', ['HTTP-MERCHANT-TO-ADMIN'], null, [])
  addRow(8, 'ADMIN 不得履约', 'ADMIN token 调商家履约接口返回 403（code 40302）', ['HTTP-ADMIN-ACCEPT'], null, [])
  const lines = []
  lines.push('# TC-37 §7 权限验证记录（Knife4j/OpenAPI 在线调试 + 真实 HTTP）')
  lines.push('')
  lines.push(`- 生成时间：${nowIso()}`)
  lines.push(`- 后端：${BASE}（真实 JAR）`)
  lines.push(`- OpenAPI：${OPENAPI_URL}`)
  lines.push(`- 权限证据同时覆盖：真实 HTTP 调用（http-checks.json/http-log.jsonl）与真实 Chrome/Edge 页面 UI 在线调试（browser/<browser>/）`)
  lines.push('')
  lines.push('| # | 权限验证点 | 期望 | 结果 | 实际（脱敏） | 证据 |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const row of rows) {
    lines.push(mdRow([row.no, row.name, row.expectation, row.status, truncate(row.actual, 400), row.evidence.join('<br>')]))
  }
  lines.push('')
  lines.push('## OpenAPI security 声明（逐 API 参考 api-matrix.md）')
  lines.push('')
  if (RUN.apiMatrix) {
    lines.push('| API | security 声明 | 声明键 |')
    lines.push('| --- | --- | --- |')
    for (const row of RUN.apiMatrix.rows) {
      lines.push(mdRow([row.apiId, row.secured ? '是' : '否', JSON.stringify(row.securityRequirementKeys)]))
    }
  } else {
    lines.push('OpenAPI 不可用，security 声明缺失。')
  }
  lines.push('')
  return lines.join('\n')
}

function buildSummaryMd(fatalError, exitCode) {
  const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, WARN: 0 }
  for (const check of RUN.checks) counts[check.status] = (counts[check.status] || 0) + 1
  const groups = new Map()
  for (const check of RUN.checks) {
    if (!groups.has(check.group)) groups.set(check.group, { PASS: 0, FAIL: 0, BLOCKED: 0, WARN: 0 })
    const bucket = groups.get(check.group)
    bucket[check.status] = (bucket[check.status] || 0) + 1
  }
  const browserRuns = RUN.browserRuns
  const matrixOk = RUN.apiMatrix && RUN.apiMatrix.conclusion === 'PASS'
  const browsersOk = !OPT.skipBrowser && browserRuns.length === OPT.browsers.length && browserRuns.every((run) => run.conclusion === 'PASS')
  const blocking = RUN.checks.filter((check) => check.status === 'FAIL' || check.status === 'BLOCKED')
  const conclusion = fatalError ? 'BLOCKED'
    : (blocking.length === 0 && matrixOk && browsersOk) ? 'PASS'
      : (RUN.checks.some((check) => check.status === 'PASS') ? 'PARTIAL' : 'BLOCKED')
  const lines = []
  lines.push('# TC-37 Knife4j/OpenAPI 在线接口调试专项验收 summary')
  lines.push('')
  lines.push(`- 运行标识：${RUN_TAG}`)
  lines.push(`- 开始时间：${RUN.startedAt}`)
  lines.push(`- 生成时间：${nowIso()}`)
  lines.push(`- 脚本：\`frontend/src/shop/knife4j-acceptance.mjs\``)
  lines.push(`- 证据目录：\`reports/phase13_1-evidence/knife4j/\``)
  lines.push(`- 后端：${BASE}（真实 JAR，dev profile）`)
  lines.push(`- 接口文档：${DOC_HTML_URL}；OpenAPI：${OPENAPI_URL}；swagger-config：${SWAGGER_CONFIG_URL}`)
  lines.push(`- 隔离库：${OPT.dbHost}:${OPT.dbPort}/${OPT.dbName}（严禁 3306；本脚本只按记录 ID 清理自建 CUSTOMER 夹具）`)
  lines.push(`- 浏览器：${OPT.browsers.map((name) => `${BROWSER_BY_NAME.get(name).label}（真实 headless=new，CDP 驱动）`).join('、')}`)
  lines.push(`- 执行命令：\`node frontend/src/shop/knife4j-acceptance.mjs --browsers=${OPT.browsers.join(',') === 'chrome,edge' ? 'both' : OPT.browsers.join(',')}${OPT.noCleanup ? ' --no-cleanup' : ''}\``)
  lines.push('')
  lines.push(`## 结论：**${conclusion}**（退出码 ${exitCode}）`)
  lines.push('')
  if (conclusion === 'PASS') {
    lines.push(`TC-37 的 Knife4j/OpenAPI 子项全部达成：文档端点可用、45 API 与 OpenAPI/控制器一致、三角色在线调试（含 JWT Bearer Authorize/全局参数）在真实 ${browserRuns.map((run) => run.label).join(' 与 ')} 中均通过、权限边界完整。`)
  } else if (conclusion === 'PARTIAL') {
    lines.push('TC-37 的 Knife4j/OpenAPI 子项未全部达成，存在失败或阻塞项；详见下方「失败 / 阻塞」与 defects.json。不得据此声明 PASS。')
  } else {
    lines.push('TC-37 的 Knife4j/OpenAPI 子项无法完成（执行中断或环境不可用）；详见缺陷与日志。')
  }
  lines.push('')
  lines.push('## 验收检查统计')
  lines.push('')
  lines.push('| 分组 | PASS | FAIL | BLOCKED | WARN |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const [group, bucket] of groups.entries()) lines.push([group, bucket.PASS || 0, bucket.FAIL || 0, bucket.BLOCKED || 0, bucket.WARN || 0].map(mdCell).join(' | '))
  lines.push(['合计', counts.PASS || 0, counts.FAIL || 0, counts.BLOCKED || 0, counts.WARN || 0].map(mdCell).join(' | '))
  lines.push('')
  lines.push('## 文档端点与 OpenAPI')
  lines.push('')
  if (RUN.docHtml) lines.push(`- \`/doc.html\`：HTTP ${RUN.docHtml.status}，bytes=${RUN.docHtml.bytes}，Knife4j UI 标志=${RUN.docHtml.markers.join('、') || '无'}`)
  if (RUN.openapiInfo) {
    lines.push(`- \`/v3/api-docs\`：OpenAPI ${RUN.openapiInfo.title} / ${RUN.openapiInfo.version}；业务 path=${RUN.openapiInfo.counts.businessPathCount}、业务 operation=${RUN.openapiInfo.counts.businessOperationCount}、文档端点 operation=${RUN.openapiInfo.counts.documentOperationCount}；tag=${RUN.openapiInfo.tagCount}`)
    lines.push(`- securitySchemes：${JSON.stringify(RUN.openapiInfo.securitySchemes)}`)
    if (RUN.openapiInfo.rawResponse) lines.push(`- openapi.json：原始响应已保存（原始 ${RUN.openapiInfo.rawResponse.originalBytes} 字节，sha256=${RUN.openapiInfo.rawResponse.originalSha256}；按安全要求脱敏后保存 ${RUN.openapiInfo.rawResponse.savedBytes} 字节）`)
    lines.push(`- 45 API 矩阵：${RUN.apiMatrix ? `${RUN.apiMatrix.counts.pass}/45 PASS（结论 ${RUN.apiMatrix.conclusion}）` : '未构建'}`)
  } else {
    lines.push('- OpenAPI 不可用，45 API 矩阵未构建。')
  }
  lines.push('')
  lines.push('## 真实浏览器在线调试')
  lines.push('')
  if (!browserRuns.length) {
    lines.push('- 未执行浏览器在线调试（--skip-browser 或执行中断）。')
  } else {
    for (const run of browserRuns) {
      lines.push(`### ${run.label}（${run.browserVersion || '版本未知'}）—— 结论 ${run.conclusion}`)
      lines.push('')
      lines.push(`- doc.html 首页截图：\`browser/${run.browser}/01-doc-home.png\``)
      lines.push(`- 接口清单截图（10 模块/45 接口）：\`browser/${run.browser}/02-api-menu-10-groups-45-apis.png\``)
      lines.push(`- 页面 UI 在线调试会话：`)
      for (const session of run.debugSessions) {
        lines.push(`  - ${session.apiId} ${session.label || ''}：requestId=${session.request.requestId}；${session.request.method} ${session.request.url}；CDP status=${session.request.status}；DOM 响应码=${session.dom.statusCode}；响应体长度=${session.cdp.responseBodyLength}；由页面发起=${session.request.fromPage}；截图=\`${session.screenshot || '-'}\``)
      }
      lines.push(`- 截图清单：`)
      for (const shot of run.screenshots) lines.push(`  - \`${shot.file}\`（已脱敏，maskedValues=${shot.maskedValues}）`)
      lines.push(`- 控制台错误：${run.consoleErrors.length} 条；网络失败：${run.networkFailures.length} 条；失败原因：${run.failure || '无'}`)
      lines.push('')
    }
  }
  lines.push('## 权限验证')
  lines.push('')
  lines.push('§7 要求的 8 条权限验证逐条结果见 [permission-records.md](permission-records.md)。')
  lines.push('')
  lines.push('## 失败 / 阻塞项')
  lines.push('')
  if (RUN.defects.length === 0 && blocking.length === 0) {
    lines.push('- 无')
  } else {
    for (const defect of RUN.defects) lines.push(`- [${defect.kind}] ${defect.title}：${defect.detail}（证据：${defect.evidence.join('、') || '-'}）`)
    for (const check of blocking) lines.push(`- [${check.status}] ${check.id} ${check.label}：${check.actual}（期望：${check.expected}）`)
  }
  lines.push('')
  lines.push('## 夹具清理')
  lines.push('')
  lines.push(`- 执行：${RUN.cleanup.performed ? '是' : '否（无需清理或未执行）'}；目标：${RUN.cleanup.target ? `sys_user.id=${RUN.cleanup.target.id}（${RUN.cleanup.target.phoneMasked}）` : '无'}；前=${RUN.cleanup.counts.before ?? '-'}、后=${RUN.cleanup.counts.after ?? '-'}；订单引用=${RUN.cleanup.counts.orderRefs ?? '-'}`)
  lines.push(`- 说明：${RUN.cleanup.note || '按记录 ID 精确删除本轮注册的 CUSTOMER 夹具，未删除其他数据；未停止/重启 8080/5173/3319。'}`)
  lines.push(`- 错误：${RUN.cleanup.errors.length ? RUN.cleanup.errors.join('；') : '无'}`)
  lines.push('')
  lines.push('## 证据文件清单')
  lines.push('')
  const files = [
    ['openapi.json', 'GET /v3/api-docs 原始响应（真实保存）'],
    ['openapi-swagger-config.json', 'GET /v3/api-docs/swagger-config 原始响应（真实保存）'],
    ['openapi-info.json', 'OpenAPI 摘要（title/version/servers/securitySchemes/tags/计数）'],
    ['api-matrix.json / api-matrix.md', '45 API 逐项矩阵与统计'],
    ['http-checks.json', '真实 HTTP 检查记录（含期望/实际/结论）'],
    ['http-log.jsonl', '全部真实 HTTP 请求脱敏日志'],
    ['permission-records.md', '§7 权限验证记录'],
    ['browser/<chrome|edge>/*.png', '真实浏览器截图（首页/接口清单/调试面板/三角色在线调试/401/403）'],
    ['browser/<chrome|edge>/{浏览器}-evidence.json', '逐浏览器检查、截图、在线调试会话与结论'],
    ['browser/<chrome|edge>/{浏览器}-console-log.json', '浏览器控制台/网络失败日志'],
    ['browser/<chrome|edge>/{浏览器}-network-debug.json', '页面在线调试请求的 CDP Network 记录'],
    ['attempts.json', '浏览器 UI 自动化尝试与回退记录'],
    ['cleanup-report.json', 'CUSTOMER 夹具清理结果'],
    ['defects.json', 'FAIL/BLOCKED 与限制'],
    ['summary.md', '本文件'],
    ['raw-run.log', '脚本执行日志'],
  ]
  for (const [file, description] of files) lines.push(`- \`${file}\`：${description}`)
  lines.push('')
  lines.push('## 限制与边界')
  lines.push('')
  lines.push('- 本脚本不修改产品源码、不执行 Git 写操作、不启动/停止 8080/5173/3319。')
  lines.push('- 截图在截图前对页面中的 JWT/密码/Authorization/完整手机号做了脱敏替换（证据中 masked=true），不改变「页面确实发起真实请求并显示真实状态码/正文」的事实；原始值只存在于进程内存。')
  lines.push('- 真实 HTTP 检查与浏览器在线调试均打真实后端（dev profile）与隔离 MySQL 3319；未连接 3306。')
  lines.push('- 共享 ADMIN/MERCHANT 账号只走成功登录路径；脚本不做失败登录重试，避免触发 5 次失败锁定 10 分钟。')
  lines.push('')
  return lines.join('\n')
}

async function writeEvidence(fatalError) {
  await fs.mkdir(OUT_DIR, { recursive: true })
  await fs.mkdir(BROWSER_DIR, { recursive: true })
  const writeJson = async (name, value) => { await fs.writeFile(path.join(OUT_DIR, name), JSON.stringify(value, null, 2), 'utf8') }
  const writeText = async (name, value) => { await fs.writeFile(path.join(OUT_DIR, name), String(value ?? ''), 'utf8') }

  if (RUN.openapiRawText !== undefined && RUN.openapiRawText !== null) {
    const redacted = redactSecretsInText(RUN.openapiRawText)
    if (RUN.openapiInfo) {
      RUN.openapiInfo.rawResponse = {
        savedFile: 'openapi.json',
        originalBytes: Buffer.byteLength(RUN.openapiRawText, 'utf8'),
        originalSha256: sha256(RUN.openapiRawText),
        savedBytes: Buffer.byteLength(redacted, 'utf8'),
        savedSha256: sha256(redacted),
        redactedForSecrets: redacted !== RUN.openapiRawText,
        note: 'GET /v3/api-docs 原始响应真实保存；仅按安全要求把 password 示例、完整手机号、JWT 等敏感字面量替换为 ***REDACTED***，未手工构造任何结构或内容。',
      }
    }
    await writeText('openapi.json', redacted)
  }
  if (RUN.swaggerConfigRawText !== undefined && RUN.swaggerConfigRawText !== null) await writeText('openapi-swagger-config.json', redactSecretsInText(RUN.swaggerConfigRawText))
  if (RUN.openapiInfo) await writeJson('openapi-info.json', RUN.openapiInfo)
  if (RUN.apiMatrix) {
    await writeJson('api-matrix.json', RUN.apiMatrix)
    await writeText('api-matrix.md', buildMatrixMarkdown(RUN.apiMatrix))
  }
  await writeJson('http-checks.json', RUN.checks.filter((check) => check.group === 'http'))
  await writeText('http-log.jsonl', RUN.httpLog.map((entry) => JSON.stringify(entry)).join('\n') + (RUN.httpLog.length ? '\n' : ''))
  await writeText('permission-records.md', buildPermissionRecordsMd())
  await writeText('attempts.json', JSON.stringify({
    runTag: RUN_TAG,
    browsers: RUN.browserRuns.map((run) => ({ browser: run.browser, attempts: run.attempts })),
  }, null, 2))
  await writeJson('cleanup-report.json', {
    runTag: RUN_TAG,
    generatedAt: nowIso(),
    performed: RUN.cleanup.performed,
    target: RUN.cleanup.target || null,
    counts: RUN.cleanup.counts,
    deletes: RUN.cleanup.deletes,
    errors: RUN.cleanup.errors,
    note: RUN.cleanup.note || null,
  })
  await writeJson('defects.json', {
    runTag: RUN_TAG,
    generatedAt: nowIso(),
    fatalError: fatalError ? redactText(String(fatalError.stack || fatalError.message || fatalError)).slice(0, 4000) : null,
    defects: RUN.defects,
    failedChecks: RUN.checks.filter((check) => check.status === 'FAIL' || check.status === 'BLOCKED'),
    matrixConclusion: RUN.apiMatrix ? RUN.apiMatrix.conclusion : null,
    browserConclusions: RUN.browserRuns.map((run) => ({ browser: run.browser, conclusion: run.conclusion, failure: run.failure })),
  })
  await writeJson('environment.json', {
    runTag: RUN_TAG,
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    base: BASE,
    docHtmlUrl: DOC_HTML_URL,
    openapiUrl: OPENAPI_URL,
    swaggerConfigUrl: SWAGGER_CONFIG_URL,
    evidenceOut: OUT_DIR,
    database: `${OPT.dbHost}:${OPT.dbPort}/${OPT.dbName}`,
    browsers: OPT.browsers.map((name) => ({ name, executable: BROWSER_BY_NAME.get(name).executable, exists: existsSync(BROWSER_BY_NAME.get(name).executable) })),
    preflight: RUN.preflightReport || null,
    startedAt: RUN.startedAt,
    finishedAt: nowIso(),
    durationMs: Date.now() - runStartedMs,
  })
  const exitCode = fatalError ? 1 : computeExitCode()
  await writeText('summary.md', buildSummaryMd(fatalError, exitCode))
  await writeJson('checks-all.json', RUN.checks)
  await writeText('raw-run.log', RUN.logLines.join('\n') + '\n')
  return exitCode
}

function computeExitCode() {
  const blocking = RUN.checks.filter((check) => check.status === 'FAIL' || check.status === 'BLOCKED')
  const matrixOk = RUN.apiMatrix && RUN.apiMatrix.conclusion === 'PASS'
  const browserRequired = !OPT.skipBrowser
  const browsersOk = !browserRequired || (RUN.browserRuns.length === OPT.browsers.length && RUN.browserRuns.every((run) => run.conclusion === 'PASS'))
  return blocking.length === 0 && matrixOk && browsersOk ? 0 : 1
}

// ---------------------------------------------------------------------------
// 预检 / dry-run 计划 / 主流程
// ---------------------------------------------------------------------------
class FatalError extends Error {}

async function preflight() {
  log('==============================================================')
  log(`Phase 13.1 / TC-37 Knife4j/OpenAPI 专项验收 运行标识 ${RUN_TAG}`)
  log(`时间：${nowIso()}  Node ${process.version}  平台 ${process.platform}`)
  log(`后端：${BASE}`)
  log(`接口文档：${DOC_HTML_URL}`)
  log(`OpenAPI：${OPENAPI_URL}`)
  log(`证据目录：${OUT_DIR}`)
  log(`浏览器：${OPT.browsers.join(',')}  dryRun=${OPT.dryRun} skipBrowser=${OPT.skipBrowser} noCleanup=${OPT.noCleanup}`)
  log('==============================================================')
  const report = {
    node: process.version,
    base: BASE,
    out: OUT_DIR,
    browsers: {},
    passwordsProvided: { admin: Boolean(ADMIN_PASSWORD), merchant: Boolean(MERCHANT_PASSWORD) },
    mysqlClient: { path: OPT.mysql, exists: existsSync(OPT.mysql) },
    database: `${OPT.dbHost}:${OPT.dbPort}/${OPT.dbName}`,
    probes: {},
  }
  for (const name of OPT.browsers) {
    const definition = BROWSER_BY_NAME.get(name)
    report.browsers[name] = { executable: definition.executable, exists: existsSync(definition.executable) }
  }
  if (!/^v(2[0-9]|[3-9][0-9])\./.test(process.version)) log(`[preflight][WARN] Node 版本 ${process.version} 低于建议的 24.x`)

  const probe = await get('/api/merchants?page=1&size=1', { label: 'preflight GET /api/merchants（后端可达性）', timeoutMs: 8000 })
  report.probes.apiMerchants = { status: probe.status, transportError: probe.transportError }
  log(`[preflight] 后端可达性：${probe.transportError ? `失败（${probe.transportError}）` : `HTTP ${probe.status}`}`)

  const docProbe = await get('/doc.html', { label: 'preflight GET /doc.html', timeoutMs: 8000 })
  report.probes.docHtml = { status: docProbe.status, transportError: docProbe.transportError, bytes: docProbe.text.length, knife4jMarkers: /knife4j|webjars\/js\/app/i.test(docProbe.text) }
  log(`[preflight] /doc.html：${docProbe.transportError ? `失败（${docProbe.transportError}）` : `HTTP ${docProbe.status} / bytes=${docProbe.text.length} / Knife4j 标志=${report.probes.docHtml.knife4jMarkers}`}`)

  const openapiProbe = await get('/v3/api-docs', { label: 'preflight GET /v3/api-docs', timeoutMs: 8000 })
  const openapiPathCount = openapiProbe.json && openapiProbe.json.paths ? Object.keys(openapiProbe.json.paths).length : null
  report.probes.apiDocs = { status: openapiProbe.status, transportError: openapiProbe.transportError, pathCount: openapiPathCount }
  log(`[preflight] /v3/api-docs：${openapiProbe.transportError ? `失败（${openapiProbe.transportError}）` : `HTTP ${openapiProbe.status} / paths=${openapiPathCount ?? '-'}`}`)

  const swaggerConfigProbe = await get('/v3/api-docs/swagger-config', { label: 'preflight GET /v3/api-docs/swagger-config', timeoutMs: 8000 })
  report.probes.swaggerConfig = { status: swaggerConfigProbe.status, transportError: swaggerConfigProbe.transportError }
  log(`[preflight] /v3/api-docs/swagger-config：${swaggerConfigProbe.transportError ? `失败（${swaggerConfigProbe.transportError}）` : `HTTP ${swaggerConfigProbe.status}`}`)

  for (const [name, info] of Object.entries(report.browsers)) log(`[preflight] 浏览器 ${name}：${info.exists ? '存在' : '缺失'}（${info.executable}）`)
  log(`[preflight] 隔离库客户端：${report.mysqlClient.exists ? '存在' : '缺失'}（${OPT.mysql}）；库=${report.database}`)
  log(`[preflight] 密码环境变量：CAKE_ADMIN_PASSWORD=${report.passwordsProvided.admin ? '已提供（不打印）' : '缺失'}；CAKE_MERCHANT_PASSWORD=${report.passwordsProvided.merchant ? '已提供（不打印）' : '缺失'}`)
  RUN.preflightReport = report

  if (!OPT.dryRun) {
    if (probe.transportError) throw new FatalError(`后端不可达：${BASE}（${probe.transportError}），无法执行 TC-37 验收`)
    for (const [name, info] of Object.entries(report.browsers)) if (!info.exists) throw new FatalError(`浏览器可执行文件缺失：${name}（${info.executable}）`)
    if (!ADMIN_PASSWORD) throw new FatalError('缺少环境变量 CAKE_ADMIN_PASSWORD（共享 ADMIN 隔离测试密码）')
    if (!MERCHANT_PASSWORD) throw new FatalError('缺少环境变量 CAKE_MERCHANT_PASSWORD（共享 MERCHANT 隔离测试密码）')
    if (!report.mysqlClient.exists) log('[preflight][WARN] 未找到 mysql.exe，CUSTOMER 夹具清理将失败（运行结束会如实记录）')
    await fs.mkdir(OUT_DIR, { recursive: true })
  }
  return report
}

function printPlan() {
  log('\n[plan] 计划执行的验收步骤：')
  log('  1) 真实 HTTP：GET /doc.html（200 + Knife4j UI 标志）、GET /v3/api-docs（200 JSON 并保存原始响应）、GET /v3/api-docs/swagger-config（200）')
  log('  2) 45 API 矩阵：期望清单（method/path/operationId/鉴权/10 模块）↔ OpenAPI 实际 ↔ 后端控制器源码真实路由')
  log('  3) 真实 HTTP 权限：匿名公开接口 200；三角色 POST /api/auth/login 取得 JWT；未认证 401（40102）；CUSTOMER→商家 403（40302）；MERCHANT→平台 403；ADMIN→履约 403；三角色列表 200')
  log('  4) CUSTOMER 夹具：真实 POST /api/auth/register 注册（1396000xxxx），结束后按记录 ID 在隔离库精确删除')
  for (const name of OPT.browsers) {
    log(`  5) ${BROWSER_BY_NAME.get(name).label} 真实浏览器（headless=new + CDP）：`)
    log('     - 打开 /doc.html，截图首页')
    log('     - 展开菜单，核对 10 个模块 / 45 个接口并截图接口清单')
    log('     - 页面 UI 在线执行 API-01 POST /api/auth/login（填 JSON → 调试 → 发送），捕获真实状态码/响应正文，CDP Network 证明请求由页面发起')
    log('     - 通过 Knife4j Authorize 或 全局参数设置 Authorization: Bearer <JWT>')
    log('     - 页面 UI 调试：ADMIN GET /api/admin/orders → 200；清除 Authorization 后 GET /api/users/me → 401；')
    log('       MERCHANT GET /api/merchant/orders → 200；CUSTOMER GET /api/orders → 200；CUSTOMER GET /api/merchant/products → 403')
  }
  log('\n[plan] 预计证据文件（证据目录下）：')
  for (const file of ['openapi.json', 'openapi-swagger-config.json', 'openapi-info.json', 'api-matrix.json', 'api-matrix.md', 'http-checks.json', 'http-log.jsonl', 'permission-records.md', 'summary.md', 'browser/<chrome|edge>/01-doc-home.png', 'browser/<chrome|edge>/02-api-menu-10-groups-45-apis.png', 'browser/<chrome|edge>/03-api-01-detail.png', 'browser/<chrome|edge>/04-api-01-debug-panel.png', 'browser/<chrome|edge>/05-api-01-login-response-200.png', 'browser/<chrome|edge>/06-auth-config.png', 'browser/<chrome|edge>/07-admin-admin-orders-200.png', 'browser/<chrome|edge>/08-anon-users-me-401.png', 'browser/<chrome|edge>/09-merchant-merchant-orders-200.png', 'browser/<chrome|edge>/10-customer-orders-200.png', 'browser/<chrome|edge>/11-customer-merchant-stats-403.png'])
    log(`  - ${file}`)
  log(`\n[plan] CUSTOMER 夹具手机号段：${CUSTOMER_PHONE_PREFIX}xxxx（随机后缀；密码随机生成且不落盘）；共享 ADMIN/MERCHANT 账号只做成功登录，不做失败重试。`)
  log('[plan] 本脚本不修改产品源码、不执行 Git 写操作、不启动/停止 8080/5173/3319、不连接 3306。')
}

async function main() {
  let fatalError = null
  try {
    await preflight()
    if (OPT.dryRun) {
      printPlan()
      log('[dry-run] 完成：仅检查环境并打印计划，未注册夹具、未执行验收请求、未生成证据文件。')
      return 0
    }
    await runHttpAcceptance()
    if (OPT.skipBrowser) {
      addCheck({ id: 'BROWSER-SKIPPED', group: 'browser', label: '真实浏览器在线调试（Chrome/Edge）', expected: '两个浏览器全部 PASS', actual: '--skip-browser 已跳过（排障用）', status: 'BLOCKED' })
    } else {
      for (const definition of BROWSER_DEFINITIONS.filter((item) => OPT.browsers.includes(item.name))) {
        const browserRun = await runBrowserAcceptance(definition)
        RUN.browserRuns.push(browserRun)
        addCheck({
          id: `BROWSER-${browserRun.browser.toUpperCase()}`,
          group: 'browser',
          label: `${browserRun.label}：真实浏览器在线调试全流程（doc.html/接口清单/登录/JWT/三角色/401/403）`,
          expected: 'PASS',
          actual: `结论=${browserRun.conclusion}；截图=${browserRun.screenshots.length} 张；检查=${browserRun.checks.length} 项；失败原因=${browserRun.failure || '无'}`,
          status: browserRun.conclusion === 'PASS' ? 'PASS' : (browserRun.conclusion === 'BLOCKED' ? 'BLOCKED' : 'FAIL'),
        })
        log(`[浏览器] ${browserRun.label} 结论：${browserRun.conclusion}（截图 ${browserRun.screenshots.length} 张，检查 ${browserRun.checks.length} 项）`)
      }
    }
  } catch (error) {
    fatalError = error
    log(`\n[FATAL] 执行中断：${error && error.stack ? truncate(error.stack, 2000) : String(error)}`)
    addDefect('BLOCKED', '验收执行中断', error && error.message ? error.message : String(error))
  } finally {
    if (OPT.dryRun) {
      log('\n[dry-run] 未执行夹具清理与证据写盘。')
    } else {
      try {
        if (!OPT.noCleanup) {
          await cleanupCustomerFixture()
        } else {
          RUN.cleanup.performed = false
          RUN.cleanup.note = '--no-cleanup：CUSTOMER 夹具保留在隔离库中，需人工清理'
          addCheck({ id: 'CLEANUP-CUSTOMER', group: 'cleanup', label: 'CUSTOMER 夹具清理', expected: '按记录 ID 精确删除', actual: '--no-cleanup 已跳过（调试用，夹具保留）', status: 'WARN' })
        }
      } catch (error) {
        log(`[CLEANUP] 失败：${firstLine(error.message)}`)
        addDefect('CLEANUP-FAILED', 'CUSTOMER 夹具清理失败', error.message)
      }
      try {
        await writeEvidence(fatalError)
      } catch (error) {
        log(`[EVIDENCE] 证据写盘失败：${firstLine(error.message)}`)
      }
    }
  }
  const exitCode = fatalError ? 1 : computeExitCode()
  const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, WARN: 0 }
  for (const check of RUN.checks) counts[check.status] = (counts[check.status] || 0) + 1
  log('\n================ TC-37 验收结果总览 ================')
  log(`检查：PASS=${counts.PASS || 0} FAIL=${counts.FAIL || 0} BLOCKED=${counts.BLOCKED || 0} WARN=${counts.WARN || 0}`)
  if (RUN.apiMatrix) log(`45 API 矩阵：${RUN.apiMatrix.counts.pass}/${RUN.apiMatrix.counts.total} PASS（结论 ${RUN.apiMatrix.conclusion}）；OpenAPI 业务 path=${RUN.apiMatrix.openapiOverview.businessPathCount}、operation=${RUN.apiMatrix.openapiOverview.businessOperationCount}`)
  for (const run of RUN.browserRuns) log(`浏览器 ${run.label}：${run.conclusion}（截图 ${run.screenshots.length} 张）`)
  log(`CUSTOMER 夹具清理：${RUN.cleanup.performed ? `已执行（前=${RUN.cleanup.counts.before ?? '-'}，后=${RUN.cleanup.counts.after ?? '-'}）` : '无需清理'}`)
  log(`证据目录：${OUT_DIR}`)
  log(`退出码：${exitCode}`)
  return exitCode
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error('脚本致命错误：', error)
    process.exit(1)
  })
