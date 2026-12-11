#!/usr/bin/env node
/**
 * Phase 13 NFR-01 HTTP measurement runner (client-side wall clock, sequential single client).
 *
 * - Fixed scenarios defined in SCENARIO factory below; raw per-round timing is kept, never only averages.
 * - Every measured response is validated (HTTP status, api code, totals/series/items/order fields) so a
 *   timing row can never silently be an error response.
 * - Latency definition: performance.now() at fetch start -> after response body fully read
 *   (client-perceived totalMs). ttfbMs is also recorded for reference.
 * - Threshold: max(totalMs) <= 2000 ms per scenario for the original requirement NFR-01/TC-34.
 *
 * Inputs : data/expectations.json (fixed expected values exported from the same DB), data/verification.json
 * Outputs: raw-results.json, raw-results.md (in reports/final-acceptance-evidence/performance/)
 * Secrets: account passwords come from environment variables only, never written to output.
 *
 * Usage: node measure-api.mjs  (env: PERF_ADMIN_PASS, PERF_MERCHANT_PASS, PERF_CUSTOMER_PASS,
 *                              optional PERF_BASE_URL, PERF_ROUNDS, PERF_WARMUPS)
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, totalmem, freemem, platform, release, arch } from 'node:os';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PERF_DIR = join(SCRIPT_DIR, '..');
const DATA_DIR = join(PERF_DIR, 'data');
const LOGS_DIR = join(PERF_DIR, 'logs');
const BASE_URL = process.env.PERF_BASE_URL || 'http://127.0.0.1:8082';
const ROUNDS = Number.parseInt(process.env.PERF_ROUNDS || '5', 10);
const WARMUP_ROUNDS = Number.parseInt(process.env.PERF_WARMUPS || '2', 10);
const THRESHOLD_MS = 2000;
const SHANGHAI_OFFSET_MS = 8 * 3600 * 1000;

const ACCOUNTS = {
  admin: { username: '13950000001', password: process.env.PERF_ADMIN_PASS, role: 'ADMIN' },
  merchant: { username: '13950000002', password: process.env.PERF_MERCHANT_PASS, role: 'MERCHANT' },
  customer: { username: '13950000004', password: process.env.PERF_CUSTOMER_PASS, role: 'CUSTOMER' },
};

function isoShanghai(date = new Date()) {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  return shifted.toISOString().replace('Z', '+08:00');
}
function r3(value) { return Math.round(value * 1000) / 1000; }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
function listBackendStartInfo() {
  const path = join(LOGS_DIR, '8082-start-info.txt');
  if (!existsSync(path)) return null;
  const info = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const index = line.indexOf('=');
    if (index > 0) info[line.slice(0, index)] = line.slice(index + 1);
  }
  return info;
}

// ---------------- assertions ----------------
function envelopeFailure(body) {
  if (!body || typeof body !== 'object') return 'response is not a JSON object';
  if (body.code !== 200) return `api code=${body.code} msg=${body.msg}`;
  if (!body.data || typeof body.data !== 'object') return 'data is missing';
  return null;
}
function pageChecker({ total, records, page, size, everyStatus, descendingCreate, requireFields }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (total !== undefined && data.total !== total) failures.push(`total=${data.total} expected ${total}`);
    if (records !== undefined && (!Array.isArray(data.records) || data.records.length !== records)) {
      failures.push(`records=${data.records ? data.records.length : 'n/a'} expected ${records}`);
    }
    if (page !== undefined && data.page !== page) failures.push(`page=${data.page} expected ${page}`);
    if (size !== undefined && data.size !== size) failures.push(`size=${data.size} expected ${size}`);
    if (everyStatus !== undefined && !data.records.every((row) => row.status === everyStatus)) {
      failures.push(`not every record has status=${everyStatus}`);
    }
    if (descendingCreate) {
      for (let i = 1; i < data.records.length; i += 1) {
        if (String(data.records[i - 1].createTime) < String(data.records[i].createTime)) {
          failures.push(`createTime order broken at index ${i}`); break;
        }
      }
    }
    if (requireFields) {
      for (const field of requireFields) {
        if (!(field in data.records[0])) failures.push(`record field missing: ${field}`);
      }
    }
    return {
      ok: failures.length === 0, failures,
      observed: { total: data.total, records: data.records.length, page: data.page, size: data.size },
    };
  };
}
function statsChecker({ granularity, expectedSeries, expectedOrderCount, expectedMerchantId, startDate, endDate }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (data.granularity !== granularity) failures.push(`granularity=${data.granularity} expected ${granularity}`);
    if (data.startDate !== startDate) failures.push(`startDate=${data.startDate} expected ${startDate}`);
    if (data.endDate !== endDate) failures.push(`endDate=${data.endDate} expected ${endDate}`);
    if (!Array.isArray(data.series) || data.series.length !== expectedSeries) {
      failures.push(`series=${data.series ? data.series.length : 'n/a'} expected ${expectedSeries}`);
    }
    if (data.totals.orderCount !== expectedOrderCount) failures.push(`totals.orderCount=${data.totals.orderCount} expected ${expectedOrderCount}`);
    if (!/^\d+\.\d{2}$/.test(String(data.totals.salesAmount))) failures.push(`totals.salesAmount format=${data.totals.salesAmount}`);
    const seriesSum = data.series.reduce((sum, row) => sum + row.orderCount, 0);
    if (seriesSum !== data.totals.orderCount) failures.push(`series orderCount sum=${seriesSum} != totals.orderCount=${data.totals.orderCount}`);
    if (expectedMerchantId === null && data.merchantId !== null) failures.push(`merchantId=${data.merchantId} expected null`);
    if (expectedMerchantId !== null && expectedMerchantId !== undefined && data.merchantId !== expectedMerchantId) {
      failures.push(`merchantId=${data.merchantId} expected ${expectedMerchantId}`);
    }
    const periodShape = granularity === 'month' ? /^\d{4}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
    if (!data.series.every((row) => periodShape.test(row.period))) failures.push('series period format invalid');
    return {
      ok: failures.length === 0, failures,
      observed: {
        merchantId: data.merchantId, granularity: data.granularity, series: data.series.length,
        orderCount: data.totals.orderCount, salesAmount: data.totals.salesAmount,
      },
    };
  };
}
function hotChecker({ expectedItems, expectedMerchantId }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (!Array.isArray(data.items) || data.items.length !== expectedItems) {
      failures.push(`items=${data.items ? data.items.length : 'n/a'} expected ${expectedItems}`);
    }
    data.items.forEach((item, index) => {
      if (item.rank !== index + 1) failures.push(`rank[${index}]=${item.rank}`);
      if (!/^\d+$/.test(String(item.productId))) failures.push(`productId[${index}] not numeric string`);
      if (!/^\d+\.\d{2}$/.test(String(item.salesAmount))) failures.push(`salesAmount[${index}] format`);
      if (!(item.quantity > 0)) failures.push(`quantity[${index}]<=0`);
    });
    if (expectedMerchantId === null && data.merchantId !== null) failures.push(`merchantId=${data.merchantId} expected null`);
    if (expectedMerchantId) {
      if (data.merchantId !== expectedMerchantId) failures.push(`merchantId=${data.merchantId} expected ${expectedMerchantId}`);
      if (!data.items.every((item) => item.merchantId === expectedMerchantId)) failures.push('item merchantId mismatch');
    }
    return {
      ok: failures.length === 0, failures,
      observed: { merchantId: data.merchantId, items: data.items.length, top1: data.items[0] || null },
    };
  };
}
function detailChecker({ orderNo, status, items, totalAmount }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (data.orderNo !== orderNo) failures.push(`orderNo=${data.orderNo}`);
    if (data.status !== status) failures.push(`status=${data.status}`);
    if (!Array.isArray(data.items) || data.items.length !== items) failures.push(`items=${data.items ? data.items.length : 'n/a'} expected ${items}`);
    if (String(data.totalAmount) !== String(totalAmount)) failures.push(`totalAmount=${data.totalAmount}`);
    return {
      ok: failures.length === 0, failures,
      observed: { orderNo: data.orderNo, status: data.status, items: data.items ? data.items.length : null, totalAmount: data.totalAmount },
    };
  };
}
function productsChecker({ total, records, merchantId }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (data.total !== total) failures.push(`total=${data.total} expected ${total}`);
    if (data.records.length !== records) failures.push(`records=${data.records.length} expected ${records}`);
    if (merchantId && !data.records.every((row) => row.merchantId === merchantId)) failures.push('product merchantId mismatch');
    return { ok: failures.length === 0, failures, observed: { total: data.total, records: data.records.length } };
  };
}
function merchantsChecker({ total, records }) {
  return (body) => {
    const failure = envelopeFailure(body);
    if (failure) return { ok: false, failures: [failure], observed: null };
    const data = body.data;
    const failures = [];
    if (data.total !== total) failures.push(`total=${data.total} expected ${total}`);
    if (data.records.length !== records) failures.push(`records=${data.records.length} expected ${records}`);
    return { ok: failures.length === 0, failures, observed: { total: data.total, records: data.records.length } };
  };
}

// ---------------- fixed scenarios ----------------
function buildScenarios(expectations) {
  const tz = (value) => encodeURIComponent(`${value}+08:00`);
  const createRange = `startTime=${tz('2026-01-01T00:00:00')}&endTime=${tz('2026-12-11T00:00:00')}`;
  const merchantId = '920000001';
  const anonymous = 'anonymous';
  const detailOrderId = '950000001';
  return [
    { id: '07-page1-default', api: 'API-07', role: 'merchant', path: '/api/merchant/orders?page=1&size=20',
      conditions: 'page=1,size=20；无其它筛选（商家A 全店 6000 单）',
      assert: pageChecker({ total: expectations['07_default_total'], records: 20, page: 1, size: 20, descendingCreate: true, requireFields: ['id', 'orderNo', 'status', 'createTime', 'totalAmount'] }) },
    { id: '07-status3-filtered', api: 'API-07', role: 'merchant', path: '/api/merchant/orders?page=1&size=20&status=3',
      conditions: 'page=1,size=20,status=3；商家A 已完成订单',
      assert: pageChecker({ total: expectations['07_status3_total'], records: 20, page: 1, size: 20, everyStatus: 3, descendingCreate: true }) },
    { id: '07-create-range-status3', api: 'API-07', role: 'merchant', path: `/api/merchant/orders?page=1&size=50&status=3&${createRange}`,
      conditions: 'page=1,size=50,status=3,startTime=2026-01-01T00:00:00+08:00,endTime=2026-12-11T00:00:00+08:00（创建时间半开区间）',
      assert: pageChecker({ total: expectations['07_range_status3_total'], records: 50, page: 1, size: 50, everyStatus: 3 }) },
    { id: '07-page-deep', api: 'API-07', role: 'merchant', path: '/api/merchant/orders?page=100&size=20',
      conditions: 'page=100,size=20（offset 1980）；无筛选',
      assert: pageChecker({ total: expectations['07_default_total'], records: 20, page: 100, size: 20 }) },

    { id: '42-page1-default', api: 'API-42', role: 'admin', path: '/api/admin/orders?page=1&size=20',
      conditions: 'page=1,size=20；全平台 10000 单',
      assert: pageChecker({ total: expectations['42_default_total'], records: 20, page: 1, size: 20, descendingCreate: true, requireFields: ['id', 'orderNo', 'merchantId', 'userId', 'status', 'createTime'] }) },
    { id: '42-merchant-filtered', api: 'API-42', role: 'admin', path: `/api/admin/orders?page=1&size=20&merchantId=${merchantId}`,
      conditions: `page=1,size=20,merchantId=${merchantId}；指定商家A`,
      assert: pageChecker({ total: expectations['42_merchant_total'], records: 20, page: 1, size: 20, descendingCreate: true }) },
    { id: '42-create-range-status3', api: 'API-42', role: 'admin', path: `/api/admin/orders?page=1&size=50&status=3&${createRange}`,
      conditions: 'page=1,size=50,status=3,startTime/endTime 同 API-07 创建时间半开区间；全平台',
      assert: pageChecker({ total: expectations['42_range_status3_total'], records: 50, page: 1, size: 50, everyStatus: 3 }) },
    { id: '42-page-deep', api: 'API-42', role: 'admin', path: '/api/admin/orders?page=100&size=20',
      conditions: 'page=100,size=20（offset 1980）；全平台无筛选',
      assert: pageChecker({ total: expectations['42_default_total'], records: 20, page: 100, size: 20 }) },

    { id: '23-page1-default', api: 'API-23', role: 'customer', path: '/api/orders?page=1&size=20',
      conditions: 'page=1,size=20；顾客1（13950000004）本人 5000 单',
      assert: pageChecker({ total: expectations['23_default_total'], records: 20, page: 1, size: 20, descendingCreate: true, requireFields: ['id', 'orderNo', 'merchantId', 'status', 'createTime'] }) },
    { id: '23-status3-filtered', api: 'API-23', role: 'customer', path: '/api/orders?page=1&size=20&status=3',
      conditions: 'page=1,size=20,status=3；顾客1 本人已完成订单',
      assert: pageChecker({ total: expectations['23_status3_total'], records: 20, page: 1, size: 20, everyStatus: 3, descendingCreate: true }) },
    { id: '23-page-deep', api: 'API-23', role: 'customer', path: '/api/orders?page=100&size=20',
      conditions: 'page=100,size=20（offset 1980）；顾客1 无筛选',
      assert: pageChecker({ total: expectations['23_default_total'], records: 20, page: 100, size: 20 }) },

    { id: '09-sales-day-361', api: 'API-09', role: 'merchant', path: '/api/merchant/stats/sales?granularity=day&startDate=2025-12-15&endDate=2026-12-11',
      conditions: 'granularity=day,startDate=2025-12-15,endDate=2026-12-11（361 个日桶，北京日期半开区间）；商家A',
      assert: statsChecker({ granularity: 'day', expectedSeries: 361, expectedOrderCount: expectations['09_day_order_count'], expectedMerchantId: merchantId, startDate: '2025-12-15', endDate: '2026-12-11' }) },
    { id: '09-sales-month-12', api: 'API-09', role: 'merchant', path: '/api/merchant/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01',
      conditions: 'granularity=month,startDate=2026-01-01,endDate=2027-01-01（12 个月桶）；商家A',
      assert: statsChecker({ granularity: 'month', expectedSeries: 12, expectedOrderCount: expectations['09_month_order_count'], expectedMerchantId: merchantId, startDate: '2026-01-01', endDate: '2027-01-01' }) },

    { id: '44-sales-all-day-361', api: 'API-44', role: 'admin', path: '/api/admin/stats/sales?granularity=day&startDate=2025-12-15&endDate=2026-12-11',
      conditions: 'granularity=day,startDate=2025-12-15,endDate=2026-12-11；全平台（不传 merchantId）',
      assert: statsChecker({ granularity: 'day', expectedSeries: 361, expectedOrderCount: expectations['44_day_order_count'], expectedMerchantId: null, startDate: '2025-12-15', endDate: '2026-12-11' }) },
    { id: '44-sales-all-month-12', api: 'API-44', role: 'admin', path: '/api/admin/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01',
      conditions: 'granularity=month,startDate=2026-01-01,endDate=2027-01-01；全平台',
      assert: statsChecker({ granularity: 'month', expectedSeries: 12, expectedOrderCount: expectations['44_month_order_count'], expectedMerchantId: null, startDate: '2026-01-01', endDate: '2027-01-01' }) },
    { id: '44-sales-merchant-month-12', api: 'API-44', role: 'admin', path: `/api/admin/stats/sales?granularity=month&startDate=2026-01-01&endDate=2027-01-01&merchantId=${merchantId}`,
      conditions: 'granularity=month,startDate=2026-01-01,endDate=2027-01-01,merchantId=920000001；指定商家A',
      assert: statsChecker({ granularity: 'month', expectedSeries: 12, expectedOrderCount: expectations['44_merchant_month_order_count'], expectedMerchantId: merchantId, startDate: '2026-01-01', endDate: '2027-01-01' }) },

    { id: '32-hot-full-361', api: 'API-32', role: 'merchant', path: '/api/merchant/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11',
      conditions: 'startDate=2025-12-15,endDate=2026-12-11；商家A 完成明细热销前十',
      assert: hotChecker({ expectedItems: expectations['32_hot_full_items'], expectedMerchantId: merchantId }) },
    { id: '32-hot-recent', api: 'API-32', role: 'merchant', path: '/api/merchant/stats/hot-products?startDate=2026-11-01&endDate=2027-01-01',
      conditions: 'startDate=2026-11-01,endDate=2027-01-01（近两月）；商家A',
      assert: hotChecker({ expectedItems: expectations['32_hot_recent_items'], expectedMerchantId: merchantId }) },
    { id: '45-hot-all-full-361', api: 'API-45', role: 'admin', path: '/api/admin/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11',
      conditions: 'startDate=2025-12-15,endDate=2026-12-11；全平台（不传 merchantId）',
      assert: hotChecker({ expectedItems: expectations['45_hot_full_items'], expectedMerchantId: null }) },
    { id: '45-hot-merchant-full-361', api: 'API-45', role: 'admin', path: `/api/admin/stats/hot-products?startDate=2025-12-15&endDate=2026-12-11&merchantId=${merchantId}`,
      conditions: 'startDate=2025-12-15,endDate=2026-12-11,merchantId=920000001；指定商家A',
      assert: hotChecker({ expectedItems: expectations['45_hot_merchant_full_items'], expectedMerchantId: merchantId }) },

    { id: '27-merchant-detail', api: 'API-27', role: 'merchant', path: `/api/merchant/orders/${detailOrderId}`,
      conditions: `订单 ID=${detailOrderId}（商家A，status=3，1 条明细）`,
      assert: detailChecker({ orderNo: expectations['27_detail_order_no'], status: expectations['27_detail_status'], items: expectations['27_detail_items'], totalAmount: expectations['27_detail_total_amount'] }) },
    { id: '43-admin-detail', api: 'API-43', role: 'admin', path: `/api/admin/orders/${detailOrderId}`,
      conditions: `订单 ID=${detailOrderId}（平台只读详情）`,
      assert: detailChecker({ orderNo: expectations['27_detail_order_no'], status: expectations['27_detail_status'], items: expectations['27_detail_items'], totalAmount: expectations['27_detail_total_amount'] }) },
    { id: '24-customer-detail', api: 'API-24', role: 'customer', path: `/api/orders/${detailOrderId}`,
      conditions: `订单 ID=${detailOrderId}（顾客1 本人订单详情）`,
      assert: (body) => detailChecker({ orderNo: expectations['27_detail_order_no'], status: expectations['27_detail_status'], items: expectations['27_detail_items'], totalAmount: expectations['27_detail_total_amount'] })(body) },

    { id: '04-merchant-products', api: 'API-04', role: 'merchant', path: '/api/merchant/products?page=1&size=20',
      conditions: 'page=1,size=20；商家A 16 个商品',
      assert: productsChecker({ total: expectations['04_merchant_products_total'], records: expectations['04_merchant_products_total'], merchantId }) },
    { id: '02-public-products', api: 'API-02', role: anonymous, path: `/api/products?merchantId=${merchantId}&page=1&size=20`,
      conditions: 'merchantId=920000001,page=1,size=20；匿名公开商品列表',
      assert: productsChecker({ total: expectations['02_public_products_total'], records: expectations['02_public_products_total'], merchantId }) },
    { id: '16-public-merchants', api: 'API-16', role: anonymous, path: '/api/merchants?page=1&size=20',
      conditions: 'page=1,size=20；匿名公开商家列表（2 家）',
      assert: merchantsChecker({ total: expectations['16_public_merchants_total'], records: expectations['16_public_merchants_total'] }) },
  ];
}

// ---------------- HTTP helpers ----------------
async function login(baseUrl, account) {
  const startedAt = isoShanghai();
  const t0 = performance.now();
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: account.username, password: account.password }),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  const totalMs = r3(performance.now() - t0);
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || body.code !== 200 || !body.data || !body.data.token) {
    throw new Error(`login failed for ${account.username}: http=${response.status} code=${body && body.code} msg=${body && body.msg}`);
  }
  return { token: body.data.token, httpStatus: response.status, totalMs, startedAt, tokenType: body.data.tokenType, expiresAt: body.data.expiresAt, userRole: body.data.user && body.data.user.role };
}

async function callScenario(baseUrl, scenario, token) {
  const url = baseUrl + scenario.path;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const startedAt = isoShanghai();
  const t0 = performance.now();
  const response = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(20000) });
  const ttfbMs = r3(performance.now() - t0);
  const text = await response.text();
  const totalMs = r3(performance.now() - t0);
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  let assertion;
  try {
    assertion = scenario.assert(body, response);
  } catch (error) {
    assertion = { ok: false, failures: [`assertion threw: ${error.message}`], observed: null };
  }
  if (response.status !== 200) {
    assertion = { ok: false, failures: [...(assertion.failures || []), `httpStatus=${response.status}`], observed: assertion.observed || null };
  }
  return {
    url, startedAt, ttfbMs, totalMs, responseBytes: Buffer.byteLength(text, 'utf8'),
    httpStatus: response.status, apiCode: body && body.code,
    assertions: assertion,
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

// ---------------- main ----------------
async function main() {
  for (const [key, account] of Object.entries(ACCOUNTS)) {
    if (!account.password) {
      throw new Error(`missing password env for ${key} (expected PERF_${key.toUpperCase()}_PASS)`);
    }
  }
  const expectations = readJson(join(DATA_DIR, 'expectations.json'));
  const verification = readJson(join(DATA_DIR, 'verification.json'));
  const scenarios = buildScenarios(expectations);
  const startedAt = isoShanghai();
  const t0 = Date.now();

  const logins = {};
  for (const [key, account] of Object.entries(ACCOUNTS)) {
    logins[key] = await login(BASE_URL, account);
    logins[key].username = account.username;
    logins[key].role = account.role;
    delete logins[key].token;
  }
  const tokens = {};
  for (const [key, account] of Object.entries(ACCOUNTS)) {
    tokens[key] = (await login(BASE_URL, account)).token;
  }
  // Login twice: first call warms BCrypt/DB path, second call's token is used for measurement.
  const tokenByRole = { merchant: tokens.merchant, admin: tokens.admin, customer: tokens.customer };
  const loginInfo = {};
  for (const key of Object.keys(ACCOUNTS)) {
    loginInfo[key] = { httpStatus: logins[key].httpStatus, totalMs: logins[key].totalMs, role: ACCOUNTS[key].role, username: ACCOUNTS[key].username };
  }

  const warmups = [];
  for (let round = 1; round <= WARMUP_ROUNDS; round += 1) {
    for (const scenario of scenarios) {
      const token = scenario.role === 'anonymous' ? null : tokenByRole[scenario.role];
      const result = await callScenario(BASE_URL, scenario, token);
      warmups.push({ round, scenarioId: scenario.id, api: scenario.api, ...result });
      await sleep(20);
    }
  }

  const measured = [];
  for (let round = 1; round <= ROUNDS; round += 1) {
    for (const scenario of scenarios) {
      const token = scenario.role === 'anonymous' ? null : tokenByRole[scenario.role];
      const result = await callScenario(BASE_URL, scenario, token);
      measured.push({ round, scenarioId: scenario.id, api: scenario.api, ...result });
      await sleep(25);
    }
    await sleep(250);
  }
  const finishedAt = isoShanghai();
  const durationMs = Date.now() - t0;

  const scenarioResults = scenarios.map((scenario) => {
    const runs = measured.filter((run) => run.scenarioId === scenario.id)
      .map((run) => ({
        round: run.round, startedAt: run.startedAt, ttfbMs: run.ttfbMs, totalMs: run.totalMs,
        httpStatus: run.httpStatus, apiCode: run.apiCode, responseBytes: run.responseBytes,
        assertionsPassed: run.assertions.ok, assertionFailures: run.assertions.failures,
        observed: run.assertions.observed,
      }));
    const values = runs.map((run) => run.totalMs);
    const stats = {
      minMs: Math.min(...values),
      medianMs: r3(median(values)),
      maxMs: Math.max(...values),
      meanMs: r3(values.reduce((sum, value) => sum + value, 0) / values.length),
      rounds: values.length,
      allRoundsHttp200: runs.every((run) => run.httpStatus === 200),
      allAssertionsPassed: runs.every((run) => run.assertionsPassed),
      meets2000msEveryRound: values.length > 0 && values.every((value) => value <= THRESHOLD_MS) && runs.every((run) => run.assertionsPassed),
    };
    return {
      id: scenario.id, api: scenario.api, role: scenario.role, method: 'GET', path: scenario.path,
      conditions: scenario.conditions, runs, stats,
    };
  });

  const scenarioRanking = [...scenarioResults].sort((a, b) => b.stats.maxMs - a.stats.maxMs)
    .map((item) => ({ id: item.id, api: item.api, minMs: item.stats.minMs, medianMs: item.stats.medianMs, maxMs: item.stats.maxMs, meets2000ms: item.stats.meets2000msEveryRound }));
  const allMeet = scenarioResults.every((item) => item.stats.meets2000msEveryRound);
  const scenarioIds = scenarioResults.map((item) => `${item.api}:${item.id}`);
  const warmupByScenario = {};
  for (const run of warmups) {
    if (!warmupByScenario[run.scenarioId]) warmupByScenario[run.scenarioId] = [];
    warmupByScenario[run.scenarioId].push({ round: run.round, startedAt: run.startedAt, ttfbMs: run.ttfbMs, totalMs: run.totalMs, httpStatus: run.httpStatus, assertionsPassed: run.assertions.ok });
  }

  const result = {
    meta: {
      task: 'task-5 / Phase 13 NFR-01 万单性能测试',
      generatedAt: isoShanghai(),
      baseUrl: BASE_URL,
      rounds: ROUNDS,
      warmupRounds: WARMUP_ROUNDS,
      thresholdMs: THRESHOLD_MS,
      latencyDefinition: '客户端 wall clock：fetch 发起 -> 响应体全部读取完成（totalMs）；ttfbMs 为 fetch 返回响应头时刻。单客户端串行，无并发请求。',
      measuredAtStart: startedAt,
      measuredAtEnd: finishedAt,
      totalDurationMs: durationMs,
      totalMeasuredRequests: measured.length,
      totalWarmupRequests: warmups.length,
      clientEnvironment: {
        node: process.version,
        platform: `${platform()} ${release()} ${arch()}`,
        cpuModel: (cpus()[0] || {}).model,
        cpuLogicalCount: cpus().length,
        totalMemoryBytes: totalmem(),
        freeMemoryBytes: freemem(),
        processUptimeSeconds: Math.round(process.uptime()),
      },
      backendStartInfo: listBackendStartInfo(),
      dataset: {
        database: verification.database,
        mysqlEndpoint: verification.mysqlEndpoint,
        verifiedAt: verification.verifiedAt,
        sixTableCounts: verification.sixTableCounts,
        distribution: verification.distribution,
        timeRanges: verification.timeRanges,
        batch: verification.manifest.batch,
        idRanges: verification.manifest.idRanges,
      },
      accounts: loginInfo,
      fixedScenarios: scenarioIds,
      notes: [
        '测量前先执行 2 轮 warmup（同场景同 URL），warmup 不计入判定。',
        '每个测量轮次都校验响应 HTTP 200 / api code 200 / total、series、items、订单号、金额等断言，失败即不能算达标。',
        '后端 8082 使用 dev profile，Hikari maximum-pool-size=5，JVM 为 JDK 18.0.2.1 默认参数。',
        '同机 8080/5173/3319 上存在其他验收任务；测量期间在 environment.md 记录并行负载。',
      ],
    },
    warmups,
    warmupByScenario,
    scenarios: scenarioResults,
    summary: {
      scenarioCount: scenarioResults.length,
      scenarioRanking,
      allScenariosMeet2000msEveryRound: allMeet,
      maxObservedMs: Math.max(...scenarioResults.map((item) => item.stats.maxMs)),
      slowestScenario: scenarioRanking[0] ? scenarioRanking[0].id : null,
      failedScenarios: scenarioResults.filter((item) => !item.stats.meets2000msEveryRound).map((item) => item.id),
    },
  };

  writeFileSync(join(PERF_DIR, 'raw-results.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');

  const md = [];
  md.push('<!-- 本文件由 scripts/measure-api.mjs 从 raw-results.json 生成，勿手工编辑原始计时 -->');
  md.push('# Phase 13 NFR-01 万单性能测试原始结果');
  md.push('');
  md.push(`- 生成时间：${result.meta.generatedAt}`);
  md.push(`- 目标后端：${BASE_URL}（JAR 独立实例，dev profile，JDK 18.0.2.1）`);
  md.push(`- 数据库：MySQL 8.0.19 @ 127.0.0.1:3319 / ${verification.database}（隔离实例，六表 ${Object.values(verification.sixTableCounts).join('/')}）`);
  md.push(`- 测量方式：单客户端串行；每场景先 ${WARMUP_ROUNDS} 轮 warmup，再 ${ROUNDS} 轮计时；原始值逐轮列出，不只看平均。`);
  md.push(`- 计时口径：${result.meta.latencyDefinition}`);
  md.push(`- 判定阈值：每场景每一轮客户端总耗时 ≤ ${THRESHOLD_MS} ms 且响应断言全部通过，才记“达标”。`);
  md.push('');
  md.push('## 1. 固定查询条件');
  md.push('');
  md.push('| 场景 | API | 角色 | 固定请求（GET，127.0.0.1:8082） |');
  md.push('| --- | --- | --- | --- |');
  for (const scenario of scenarioResults) {
    md.push(`| ${scenario.id} | ${scenario.api} | ${scenario.role} | \`${scenario.path}\` |`);
  }
  md.push('');
  md.push('## 2. 每场景原始计时（客户端总耗时 ms）');
  md.push('');
  md.push(`| 场景 | API | ${Array.from({ length: ROUNDS }, (_, i) => `R${i + 1}`).join(' | ')} | 最小 | 中位 | 最大 | 每轮≤${THRESHOLD_MS}ms 且断言通过 |`);
  md.push(`| --- | --- | ${Array.from({ length: ROUNDS }, () => '---').join(' | ')} | --- | --- | --- | --- |`);
  for (const scenario of scenarioResults) {
    const raw = scenario.runs.map((run) => run.totalMs.toFixed(3)).join(' | ');
    const pass = scenario.stats.meets2000msEveryRound ? 'PASS' : 'FAIL';
    md.push(`| ${scenario.id} | ${scenario.api} | ${raw} | ${scenario.stats.minMs.toFixed(3)} | ${scenario.stats.medianMs.toFixed(3)} | ${scenario.stats.maxMs.toFixed(3)} | ${pass} |`);
  }
  md.push('');
  md.push('## 3. 每轮 TTFB（首字节/响应头，ms）与响应大小');
  md.push('');
  md.push(`| 场景 | ${Array.from({ length: ROUNDS }, (_, i) => `R${i + 1} ttfb`).join(' | ')} | 响应字节 | 响应校验 |`);
  md.push(`| --- | ${Array.from({ length: ROUNDS }, () => '---').join(' | ')} | --- | --- |`);
  for (const scenario of scenarioResults) {
    const ttfb = scenario.runs.map((run) => run.ttfbMs.toFixed(3)).join(' | ');
    const bytes = scenario.runs[0] ? scenario.runs[0].responseBytes : 0;
    const checks = scenario.stats.allAssertionsPassed ? '全部通过' : '失败';
    md.push(`| ${scenario.id} | ${ttfb} | ${bytes} | ${checks} |`);
  }
  md.push('');
  md.push('## 4. 原始观测值（用于复核断言）');
  md.push('');
  md.push('| 场景 | 每轮观测（R1..Rn） | 断言失败轮次 |');
  md.push('| --- | --- | --- |');
  for (const scenario of scenarioResults) {
    const observed = scenario.runs.map((run) => JSON.stringify(run.observed)).join('<br>');
    const failed = scenario.runs.filter((run) => !run.assertionsPassed).map((run) => `R${run.round}`).join(',') || '无';
    md.push(`| ${scenario.id} | ${observed} | ${failed} |`);
  }
  md.push('');
  md.push('## 5. Warmup 轮（不计入判定）');
  md.push('');
  md.push('| 场景 | Warmup 原始总耗时 ms（按轮） | Warmup TTFB ms |');
  md.push('| --- | --- | --- |');
  for (const scenario of scenarioResults) {
    const runs = warmupByScenario[scenario.id] || [];
    md.push(`| ${scenario.id} | ${runs.map((run) => run.totalMs.toFixed(3)).join(' | ')} | ${runs.map((run) => run.ttfbMs.toFixed(3)).join(' | ')} |`);
  }
  md.push('');
  md.push('## 6. 结论数据');
  md.push('');
  md.push(`- 场景数：${result.summary.scenarioCount}；测量请求数：${result.summary.scenarioCount} × ${ROUNDS} = ${result.meta.totalMeasuredRequests}（另有 warmup ${result.meta.totalWarmupRequests} 次）`);
  md.push(`- 全部场景每轮 ≤${THRESHOLD_MS}ms 且断言通过：**${allMeet ? '是' : '否'}**`);
  md.push(`- 观测到的最大客户端总耗时：${result.summary.maxObservedMs.toFixed(3)} ms（${result.summary.slowestScenario}）`);
  md.push(`- 未达标场景：${result.summary.failedScenarios.length === 0 ? '无' : result.summary.failedScenarios.join(', ')}`);
  md.push('');
  md.push('## 7. 耗时排序（按最大轮次）');
  md.push('');
  md.push('| 排名 | 场景 | API | 最小 | 中位 | 最大 | 每轮≤2000ms |');
  md.push('| --- | --- | --- | --- | --- | --- | --- |');
  scenarioRanking.forEach((item, index) => {
    md.push(`| ${index + 1} | ${item.id} | ${item.api} | ${item.minMs.toFixed(3)} | ${item.medianMs.toFixed(3)} | ${item.maxMs.toFixed(3)} | ${item.meets2000ms ? 'PASS' : 'FAIL'} |`);
  });
  md.push('');
  writeFileSync(join(PERF_DIR, 'raw-results.md'), md.join('\n') + '\n', 'utf8');

  console.log('scenario                     api    min      median   max      2000ms  assertions');
  for (const scenario of scenarioResults) {
    console.log(
      `${scenario.id.padEnd(28)} ${scenario.api.padEnd(6)} `
      + `${scenario.stats.minMs.toFixed(3).padStart(8)} ${scenario.stats.medianMs.toFixed(3).padStart(8)} `
      + `${scenario.stats.maxMs.toFixed(3).padStart(8)} ${String(scenario.stats.meets2000msEveryRound).padEnd(6)} `
      + `${scenario.stats.allAssertionsPassed ? 'PASS' : 'FAIL'}`);
  }
  console.log('');
  console.log(`ALL_SCENARIOS_MEET_2000MS=${allMeet}`);
  console.log(`MAX_OBSERVED_MS=${result.summary.maxObservedMs.toFixed(3)} (${result.summary.slowestScenario})`);
  console.log(`MEASURED_REQUESTS=${result.meta.totalMeasuredRequests} WARMUP=${result.meta.totalWarmupRequests} DURATION_MS=${durationMs}`);
  if (!allMeet) process.exitCode = 4;
}

main().catch((error) => {
  console.error(`MEASUREMENT_FAILED: ${error && error.stack ? error.stack : error}`);
  process.exitCode = 3;
});
