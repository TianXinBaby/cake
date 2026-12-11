#!/usr/bin/env node
/**
 * Phase 13.1 NFR-01 性能测试数据生成器（1 万订单 / 隔离 perf 库）
 *
 * 用途：为 cake_order_system_phase13_1_perf（127.0.0.1:3319）生成可复现的批量 INSERT SQL，
 *       不通过 HTTP，不修改后端/DDL，不连接 3306。
 *
 * 数据规模：
 *   sys_user        6（1 ADMIN + 2 MERCHANT + 3 CUSTOMER）
 *   cake_merchant   2（A/B，名称含批次前缀 P13B1-）
 *   cake_category   8（每商家 4）
 *   cake_product    32（每商家 16）
 *   cake_order      10000（A=6000，B=4000；状态 0/1/2/3/4/5/6/7 全含）
 *   cake_order_item 25000（每单 1~4 条，1+2+3+4 均分，恰好 25000）
 *
 * 所有主键显式指定，ID 段固定；订单号前缀 P13B1 用于清理定位。
 * 时间范围 2025-12-15 ~ 2026-12-10（≤366 天），包含日/月统计半开区间边界样本。
 *
 * 用法：node generate-perf-data.mjs
 * 输出：../data/manifest.json, ../data/order-ids.csv, ../data/item-ids.csv,
 *       ../data/static-data.sql, ../data/orders/orders-XXX.sql
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PERF_DIR = join(SCRIPT_DIR, '..');
const DATA_DIR = join(PERF_DIR, 'data');
const ORDERS_DIR = join(DATA_DIR, 'orders');

const BATCH = 'P13B1';
const GEN_AT = new Date();
const GEN_AT_MS = GEN_AT.getTime();
const SHANGHAI_OFFSET_MS = 8 * 3600 * 1000;
const BASE_MS = Date.parse('2025-12-15T00:00:00+08:00'); // 第 1 个统计日
const MAX_COMPLETE_MS = Date.parse('2026-12-10T23:59:59.999+08:00'); // 不产生未来完成时间
const ORDER_TOTAL = 10000;
const ORDER_BATCH_SIZE = 500;

// 固定 ID 段（隔离库为空库，显式主键保证可复现与可清理）
const ID = {
  userBase: 910000001n,
  merchantBase: 920000001n,
  categoryBase: 930000001n,
  productBase: 940000001n,
  orderBase: 950000001n,
  itemBase: 960000001n,
};
const USER = {
  admin: 910000001n,
  merchantA: 910000002n,
  merchantB: 910000003n,
  customer1: 910000004n,
  customer2: 910000005n,
  customer3: 910000006n,
};
const MERCHANT = { a: 920000001n, b: 920000002n };
const PHONE_USER = {
  admin: '13950000001',
  merchantA: '13950000002',
  merchantB: '13950000003',
  customer1: '13950000004',
  customer2: '13950000005',
  customer3: '13950000006',
};
// Phase 13.1: HASH_ADMIN/HASH_MERCHANT replaced with this round's isolated-DB login hashes (see scripts/ADAPTATION.md).
// Plaintext passwords are never written to deliverables; measurement passes them only via PERF_*_PASS process env.
const HASH_MERCHANT = '$2a$10$6EhCtLSraG1lrqTm2CrvE..DW940lWSkEoE05FRzP4OVurri9BNYu';
const HASH_ADMIN = '$2a$10$.9LmkQn/UProiAHWnoa56O3nz/8Z/LBSfbBRmBylsjs4oM7CL36F2';

const STATUS_COUNTS = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
const TYPE_COUNTS = { 1: 0, 2: 0 };
const MERCHANT_COUNTS = { a: 0, b: 0 };
const CUSTOMER_COUNTS = { customer1: 0, customer2: 0, customer3: 0 };

// ---------- 时间/金额格式化（数据库会话 +08:00，DATETIME(3) 北京时间墙钟） ----------
function fmtMy(ms) {
  const d = new Date(ms + SHANGHAI_OFFSET_MS);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} `
    + `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`;
}
function money(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}
function hashHex(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

// ---------- 固定维表 ----------
const MERCHANTS = [
  { key: 'a', id: MERCHANT.a, userId: USER.merchantA, name: `${BATCH}-甜心蛋糕店A`, phone: '13950001001', address: '北京市朝阳区测试路1号' },
  { key: 'b', id: MERCHANT.b, userId: USER.merchantB, name: `${BATCH}-奶油工坊B`, phone: '13950001002', address: '上海市徐汇区测试路2号' },
];
const CATEGORY_NAMES = [`${BATCH}-蛋糕`, `${BATCH}-西点`, `${BATCH}-饮品`, `${BATCH}-礼盒`];
const PRODUCT_SPECS = ['6寸', '8寸', '10寸', '标准份', '12枚', '迷你装'];
const RECEIVERS = ['测试顾客甲', '测试顾客乙', '测试顾客丙', '测试顾客丁', '测试顾客戊', '测试顾客己'];

function productId(merchantIndex, productIndex) {
  return ID.productBase + BigInt(merchantIndex * 16 + productIndex);
}
function categoryId(merchantIndex, categoryIndex) {
  return ID.categoryBase + BigInt(merchantIndex * 4 + categoryIndex);
}
function productRow(merchantIndex, productIndex) {
  const priceCents = 2850 + ((productIndex * 13 + merchantIndex * 17) % 30) * 315;
  return {
    id: productId(merchantIndex, productIndex),
    merchantId: MERCHANTS[merchantIndex].id,
    categoryId: categoryId(merchantIndex, productIndex % 4),
    name: `${BATCH}-商品${merchantIndex + 1}${String(productIndex + 1).padStart(2, '0')}`,
    spec: PRODUCT_SPECS[productIndex % PRODUCT_SPECS.length],
    priceCents,
  };
}
const PRODUCTS = [
  Array.from({ length: 16 }, (_, j) => productRow(0, j)),
  Array.from({ length: 16 }, (_, j) => productRow(1, j)),
];

// ---------- 完成时间边界样本（覆盖日/月统计半开区间） ----------
const BOUNDARY_COMPLETE = [
  '2026-01-01T00:00:00.000', // 月/年区间起点（含）
  '2026-01-01T00:00:00.001',
  '2026-01-31T23:59:59.999', // 1 月最后 1ms
  '2026-02-01T00:00:00.000', // 2 月月初（计入 2 月）
  '2026-12-01T00:00:00.000', // 12 月月初
  '2026-11-01T00:00:00.000', // 日边界 0 点
  '2026-11-30T23:59:59.999', // 日边界末端
  '2026-12-10T23:59:59.999', // 数据中最晚完成时间（不进入未来）
].map((s) => Date.parse(`${s}+08:00`));

// ---------- 订单生成 ----------
function statusAndType(i) {
  const r = i % 20;
  if (r <= 11) return { status: 3, type: i % 3 === 0 ? 2 : 1 };
  if (r <= 13) return { status: 0, type: i % 3 === 0 ? 2 : 1 };
  if (r <= 15) return { status: 4, type: i % 3 === 1 ? 2 : 1 };
  if (r === 16) return { status: 7, type: i % 3 === 2 ? 2 : 1 };
  if (r === 17) return { status: 5, type: i % 3 === 0 ? 2 : 1 };
  if (r === 18) return { status: 1, type: i % 3 === 1 ? 2 : 1 };
  // r === 19：i%40==19 配送中(2)，i%40==39 待自提(6)
  return (i % 40 === 19) ? { status: 2, type: 1 } : { status: 6, type: 2 };
}

function buildOrder(i) {
  const createdAt = [];
  const { status, type } = statusAndType(i);
  // 商家分布：i%5 ∈ {0,1,2} → A（6000），否则 B（4000）
  const merchantIndex = i % 5 < 3 ? 0 : 1;
  const merchant = MERCHANTS[merchantIndex];
  // 顾客分布：5000 / 3000 / 2000
  const customerKey = ['customer1', 'customer1', 'customer1', 'customer1', 'customer1',
    'customer2', 'customer2', 'customer2', 'customer3', 'customer3'][i % 10];
  // 创建时间
  let createMs;
  if (status === 0) {
    // 待付款订单使用生成时刻前 20 分钟内的真实新订单时间（与 30 分钟支付截止口径一致）
    createMs = GEN_AT_MS - ((i * 37) % 20) * 60000 - 30000;
  } else if (i < BOUNDARY_COMPLETE.length) {
    createMs = BOUNDARY_COMPLETE[i] - 2 * 3600 * 1000;
  } else {
    const dayOffset = i % 361; // 2025-12-15 + 0..360 天 = 2026-12-10
    let sodMs;
    if (dayOffset === 0) sodMs = 0; // 00:00:00.000 创建边界样本
    else if (dayOffset === 360) sodMs = 86399999; // 23:59:59.999 创建边界样本
    else sodMs = ((i * 7919 + 13) % 86400) * 1000;
    createMs = BASE_MS + dayOffset * 86400000 + sodMs;
  }
  // 完成时间（仅 status=3）
  let completeMs = null;
  if (status === 3) {
    if (i < BOUNDARY_COMPLETE.length) {
      completeMs = BOUNDARY_COMPLETE[i];
      createMs = completeMs - 2 * 3600 * 1000;
    } else {
      completeMs = Math.min(createMs + 3600 * 1000 + (i % 48) * 1800 * 1000, MAX_COMPLETE_MS);
      // 保证 complete >= delivery/ready（= create + 15 分钟），不足时将创建时间前移
      if (completeMs < createMs + 900 * 1000 + 1000) {
        createMs = completeMs - 900 * 1000 - 60000;
      }
    }
  }
  const expireMs = createMs + 30 * 60 * 1000;
  const MIN = 60 * 1000;
  const payMs = status === 0 || status === 4 ? null : createMs + 2 * MIN;
  const acceptMs = [1, 2, 3, 5, 6, 7].includes(status) && status !== 7 ? createMs + 5 * MIN : null;
  // 注意：状态 7 只到支付，尚未接单
  const acceptFinal = status === 7 ? null : acceptMs;
  // 注意：状态 1 已接单但未开始制作，start_time 必须为 NULL；只有 2/3/5/6 含 start_time
  const startMs = [2, 3, 5, 6].includes(status) ? createMs + 10 * MIN : null;
  const eventMs = [2, 3, 6].includes(status)
    ? createMs + 15 * MIN
    : null;
  const deliveryMs = (status === 2 || status === 3) && type === 1 ? eventMs : null;
  const readyMs = (status === 6 || status === 3) && type === 2 ? eventMs : null;
  const cancelMs = status === 4 ? createMs + MIN : null;
  const lastEvent = [payMs, acceptFinal, startMs, deliveryMs, readyMs, completeMs, cancelMs]
    .filter((v) => v !== null).reduce((max, v) => Math.max(max, v), createMs);

  // 明细（每单 1~4 条，不同商品；金额用整数分计算）
  const itemCount = 1 + (i % 4);
  const pool = PRODUCTS[merchantIndex];
  const items = [];
  let totalCents = 0;
  for (let k = 0; k < itemCount; k++) {
    const p = pool[(i * 3 + k * 5) % pool.length];
    const quantity = 1 + ((i + k * 2) % 3);
    const subtotalCents = p.priceCents * quantity;
    totalCents += subtotalCents;
    items.push({ product: p, quantity, subtotalCents });
  }

  const orderId = ID.orderBase + BigInt(i);
  const order = {
    seq: i,
    id: orderId,
    merchantId: merchant.id,
    merchantName: merchant.name,
    orderNo: `${BATCH}${String(i).padStart(6, '0')}`,
    userId: USER[customerKey],
    customerKey,
    requestId: `13b10000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    requestHash: hashHex(`${BATCH}:request:${i}`),
    totalCents,
    status,
    type,
    receiver: RECEIVERS[i % RECEIVERS.length],
    phone: `137${String(10000000 + i).padStart(8, '0')}`.slice(0, 11),
    address: type === 1 ? `北京市朝阳区${BATCH}路${(i % 300) + 1}号` : null,
    remark: i % 7 === 0 ? `${BATCH}-性能测试备注` : null,
    createMs, expireMs, payMs, acceptMs: acceptFinal, startMs, deliveryMs, readyMs, completeMs,
    cancelMs, updateMs: lastEvent,
    cancelReason: status === 4 ? `${BATCH}-测试取消` : null,
    items,
    itemIdStart: null,
  };
  return order;
}

// 按 database/constraints/03_data_constraints.sql 的 ck_order_state_events / ck_order_event_times
// 在写入前逐单模拟校验，避免 10000 行批量 INSERT 因单行违规整体失败。
function constraintViolations(o) {
  const has = (x) => x !== null;
  const pay = has(o.payMs), accept = has(o.acceptMs), start = has(o.startMs);
  const del = has(o.deliveryMs), ready = has(o.readyMs), comp = has(o.completeMs);
  const cancel = has(o.cancelMs), reason = o.cancelReason !== null;
  const none = (...values) => values.every((value) => !value);
  const all = (...values) => values.every((value) => value);
  let stateOk = false;
  switch (o.status) {
    case 0: stateOk = none(pay, accept, start, del, ready, comp, cancel, reason); break;
    case 7: stateOk = all(pay) && none(accept, start, del, ready, comp, cancel, reason); break;
    case 1: stateOk = all(pay, accept) && none(start, del, ready, comp, cancel, reason); break;
    case 5: stateOk = all(pay, accept, start) && none(del, ready, comp, cancel, reason); break;
    case 2: stateOk = o.type === 1 && all(pay, accept, start, del) && none(ready, comp, cancel, reason); break;
    case 6: stateOk = o.type === 2 && all(pay, accept, start, ready) && none(del, comp, cancel, reason); break;
    case 3: stateOk = all(pay, accept, start, comp) && none(cancel, reason) && (
      (o.type === 1 && del && !ready) || (o.type === 2 && ready && !del)); break;
    case 4: stateOk = cancel && reason && none(start, del, ready, comp) && (!accept || pay); break;
  }
  const problems = [];
  if (!stateOk) problems.push('ck_order_state_events');
  if (o.expireMs !== o.createMs + 1800000) problems.push('expire_time != create_time + 30min');
  const badEvents = [];
  if (pay && !(o.payMs >= o.createMs && o.payMs < o.expireMs)) badEvents.push('pay');
  if (accept && !(pay && o.acceptMs >= o.payMs)) badEvents.push('accept');
  if (start && !(accept && o.startMs >= o.acceptMs)) badEvents.push('start');
  if (del && !(start && o.deliveryMs >= o.startMs)) badEvents.push('delivery');
  if (ready && !(start && o.readyMs >= o.startMs)) badEvents.push('ready');
  if (comp && !((o.type === 1 && del && o.completeMs >= o.deliveryMs)
    || (o.type === 2 && ready && o.completeMs >= o.readyMs))) badEvents.push('complete');
  if (cancel && !(o.cancelMs >= o.createMs && (!pay || o.cancelMs >= o.payMs)
    && (!accept || o.cancelMs >= o.acceptMs))) badEvents.push('cancel');
  if (badEvents.length > 0) problems.push(`ck_order_event_times(${badEvents.join(',')})`);
  return problems;
}

function generateOrders() {
  const orders = [];
  for (let i = 0; i < ORDER_TOTAL; i++) {
    const order = buildOrder(i);
    const violations = constraintViolations(order);
    if (violations.length > 0) {
      throw new Error(`order i=${i} id=${order.id} violates CHECK: ${violations.join('; ')} :: `
        + JSON.stringify({ status: order.status, type: order.type, create: fmtMy(order.createMs),
          expire: fmtMy(order.expireMs), pay: order.payMs === null ? null : fmtMy(order.payMs),
          accept: order.acceptMs === null ? null : fmtMy(order.acceptMs),
          start: order.startMs === null ? null : fmtMy(order.startMs),
          delivery: order.deliveryMs === null ? null : fmtMy(order.deliveryMs),
          ready: order.readyMs === null ? null : fmtMy(order.readyMs),
          complete: order.completeMs === null ? null : fmtMy(order.completeMs),
          cancel: order.cancelMs === null ? null : fmtMy(order.cancelMs) }));
    }
    STATUS_COUNTS[order.status] += 1;
    TYPE_COUNTS[order.type] += 1;
    MERCHANT_COUNTS[order.merchantId === MERCHANT.a ? 'a' : 'b'] += 1;
    CUSTOMER_COUNTS[order.customerKey] += 1;
    orders.push(order);
  }
  // 明细 ID 连续分配
  let nextItemId = ID.itemBase;
  for (const order of orders) {
    order.itemIdStart = nextItemId;
    for (let k = 0; k < order.items.length; k++) {
      order.items[k].id = nextItemId;
      nextItemId += 1n;
    }
  }
  return { orders, nextItemId };
}

// ---------- SQL 输出 ----------
function orderColumns() {
  return '(id,merchant_id,merchant_name,order_no,user_id,request_id,request_hash,total_amount,status,order_type,'
    + 'receiver,phone,address,remark,create_time,expire_time,pay_time,accept_time,start_time,delivery_time,'
    + 'ready_time,complete_time,cancel_time,cancel_reason,update_time)';
}
function orderValues(o) {
  const t = (ms) => sqlStr(fmtMy(ms));
  return `(${o.id},${o.merchantId},${sqlStr(o.merchantName)},${sqlStr(o.orderNo)},${o.userId},`
    + `${sqlStr(o.requestId)},${sqlStr(o.requestHash)},${sqlStr(money(o.totalCents))},${o.status},${o.type},`
    + `${sqlStr(o.receiver)},${sqlStr(o.phone)},${sqlStr(o.address)},${sqlStr(o.remark)},`
    + `${t(o.createMs)},${t(o.expireMs)},${o.payMs === null ? 'NULL' : t(o.payMs)},`
    + `${o.acceptMs === null ? 'NULL' : t(o.acceptMs)},${o.startMs === null ? 'NULL' : t(o.startMs)},`
    + `${o.deliveryMs === null ? 'NULL' : t(o.deliveryMs)},${o.readyMs === null ? 'NULL' : t(o.readyMs)},`
    + `${o.completeMs === null ? 'NULL' : t(o.completeMs)},${o.cancelMs === null ? 'NULL' : t(o.cancelMs)},`
    + `${sqlStr(o.cancelReason)},${t(o.updateMs)})`;
}
function itemValues(order) {
  return order.items.map((it) => `(${it.id},${order.id},${it.product.id},${sqlStr(it.product.name)},`
    + `${sqlStr(it.product.spec)},${sqlStr(money(it.product.priceCents))},${it.quantity},`
    + `${sqlStr(money(it.subtotalCents))},${sqlStr(fmtMy(order.createMs))})`).join(',\n');
}

function writeStaticSql(orders) {
  const lines = [];
  lines.push(`-- ${BATCH} Phase 13.1 性能测试固定维表：1 ADMIN + 2 MERCHANT + 3 CUSTOMER，2 商家，8 分类，32 商品`);
  lines.push(`-- 批次前缀 ${BATCH}-；清理脚本按固定 ID 段 + 前缀双重定位`);
  lines.push('SET NAMES utf8mb4;');
  lines.push('START TRANSACTION;');
  const users = [
    [USER.admin, PHONE_USER.admin, HASH_ADMIN, `${BATCH}平台管理员`, 'ADMIN'],
    [USER.merchantA, PHONE_USER.merchantA, HASH_MERCHANT, `${BATCH}商家A账号`, 'MERCHANT'],
    [USER.merchantB, PHONE_USER.merchantB, HASH_MERCHANT, `${BATCH}商家B账号`, 'MERCHANT'],
    [USER.customer1, PHONE_USER.customer1, HASH_MERCHANT, `${BATCH}顾客甲账号`, 'CUSTOMER'],
    [USER.customer2, PHONE_USER.customer2, HASH_MERCHANT, `${BATCH}顾客乙账号`, 'CUSTOMER'],
    [USER.customer3, PHONE_USER.customer3, HASH_MERCHANT, `${BATCH}顾客丙账号`, 'CUSTOMER'],
  ];
  lines.push('-- 本地临时隔离库测试账号；密码散列由任务提供，明文密码不写入交付物');
  lines.push('INSERT INTO sys_user(id,username,password,nickname,phone,role,status,token_version,login_fail_count,locked_until,create_time,update_time) VALUES');
  lines.push(users.map(([id, phone, hash, nickname, role]) => `(${id},${sqlStr(phone)},${sqlStr(hash)},${sqlStr(nickname)},${sqlStr(phone)},${sqlStr(role)},1,0,0,NULL,'2025-12-10 10:00:00.000','2025-12-10 10:00:00.000')`).join(',\n') + ';');
  lines.push('INSERT INTO cake_merchant(id,user_id,name,phone,address,description,status,create_time,update_time) VALUES');
  lines.push(MERCHANTS.map((m) => `(${m.id},${m.userId},${sqlStr(m.name)},${sqlStr(m.phone)},${sqlStr(m.address)},${sqlStr(`${BATCH}-隔离性能测试商家`)},1,'2025-12-10 10:00:00.000','2025-12-10 10:00:00.000')`).join(',\n') + ';');
  const cats = [];
  MERCHANTS.forEach((m, mi) => CATEGORY_NAMES.forEach((name, ci) => {
    cats.push(`(${categoryId(mi, ci)},${m.id},${sqlStr(name)},${ci},1,'2025-12-10 10:00:00.000','2025-12-10 10:00:00.000')`);
  }));
  lines.push('INSERT INTO cake_category(id,merchant_id,name,sort,status,create_time,update_time) VALUES');
  lines.push(cats.join(',\n') + ';');
  const prods = [];
  PRODUCTS.forEach((list) => list.forEach((p) => {
    prods.push(`(${p.id},${p.merchantId},${p.categoryId},${sqlStr(p.name)},${sqlStr(p.spec)},${sqlStr(money(p.priceCents))},999,NULL,${sqlStr(`${BATCH}-隔离性能测试商品`)},1,'2025-12-10 10:00:00.000','2025-12-10 10:00:00.000')`);
  }));
  lines.push('INSERT INTO cake_product(id,merchant_id,category_id,name,spec,price,stock,image,description,status,create_time,update_time) VALUES');
  lines.push(prods.join(',\n') + ';');
  lines.push('COMMIT;');
  writeFileSync(join(DATA_DIR, 'static-data.sql'), lines.join('\n') + '\n', 'utf8');
}

function writeOrderBatches(orders) {
  const batchFiles = [];
  for (let start = 0; start < orders.length; start += ORDER_BATCH_SIZE) {
    const chunk = orders.slice(start, start + ORDER_BATCH_SIZE);
    const file = `orders-${String(start / ORDER_BATCH_SIZE).padStart(3, '0')}.sql`;
    const lines = [];
    lines.push(`-- ${BATCH} 订单批次 ${start}..${start + chunk.length - 1}（共 ${chunk.length} 单）`);
    lines.push('SET NAMES utf8mb4;');
    lines.push('START TRANSACTION;');
    lines.push(`INSERT INTO cake_order${orderColumns()} VALUES`);
    lines.push(chunk.map(orderValues).join(',\n') + ';');
    lines.push('INSERT INTO cake_order_item(id,order_id,product_id,product_name,product_spec,price,quantity,subtotal,create_time) VALUES');
    lines.push(chunk.map(itemValues).join(',\n') + ';');
    lines.push('COMMIT;');
    writeFileSync(join(ORDERS_DIR, file), lines.join('\n') + '\n', 'utf8');
    batchFiles.push(`data/orders/${file}`);
  }
  return batchFiles;
}

function writeCsv(orders) {
  const orderLines = ['order_id,order_no,merchant_id,user_id,status,order_type,create_time,complete_time'];
  const itemLines = ['item_id,order_id,product_id,product_name,product_spec,price,quantity,subtotal'];
  for (const o of orders) {
    orderLines.push([o.id, o.orderNo, o.merchantId, o.userId, o.status, o.type,
      fmtMy(o.createMs), o.completeMs === null ? '' : fmtMy(o.completeMs)].join(','));
    for (const it of o.items) {
      itemLines.push([it.id, o.id, it.product.id, it.product.name, it.product.spec,
        money(it.product.priceCents), it.quantity, money(it.subtotalCents)].join(','));
    }
  }
  writeFileSync(join(DATA_DIR, 'order-ids.csv'), orderLines.join('\r\n') + '\r\n', 'utf8');
  writeFileSync(join(DATA_DIR, 'item-ids.csv'), itemLines.join('\r\n') + '\r\n', 'utf8');
}

function main() {
  if (existsSync(ORDERS_DIR)) {
    for (const f of readdirSync(ORDERS_DIR)) rmSync(join(ORDERS_DIR, f));
  }
  mkdirSync(ORDERS_DIR, { recursive: true });
  const { orders, nextItemId } = generateOrders();
  writeStaticSql(orders);
  const batchFiles = writeOrderBatches(orders);
  writeCsv(orders);
  const boundary = orders.slice(0, BOUNDARY_COMPLETE.length).map((o) => ({
    orderId: o.id.toString(),
    orderNo: o.orderNo,
    merchantId: o.merchantId.toString(),
    createTime: fmtMy(o.createMs),
    completeTime: fmtMy(o.completeMs),
    note: '日/月统计半开区间边界样本',
  }));
  const manifest = {
    batch: BATCH,
    generatedAt: GEN_AT.toISOString(),
    generatedAtShanghai: fmtMy(GEN_AT_MS),
    targetDatabase: 'cake_order_system_phase13_1_perf',
    mysqlEndpoint: '127.0.0.1:3319',
    generator: 'scripts/generate-perf-data.mjs',
    design: {
      orders: ORDER_TOTAL,
      orderBatchSize: ORDER_BATCH_SIZE,
      dateRangeShanghai: { firstCreateDay: '2025-12-15', lastCreateDay: '2026-12-10', maxCompleteTime: '2026-12-10 23:59:59.999', spanDays: 361 },
      statusPolicy: 'i%20: 0..11→3完成; 12..13→0待付款; 14..15→4已取消; 16→7待接单; 17→5制作中; 18→1已接单; 19→i%40==19→2配送中(仅配送), 否则→6待自提(仅自提)',
      typePolicy: 'i%3==0→2自提 否则→1配送；状态2/6按状态强制',
      customerPolicy: 'i%10: 0..4→顾客1; 5..7→顾客2; 8..9→顾客3',
      merchantPolicy: 'i%5: 0..2→商家A(6000); 3..4→商家B(4000)',
      itemsPolicy: '每单 1+(i%4) 条不同商品，数量 1..3，金额整数分精确计算',
      status0TimePolicy: '待付款订单创建时间取生成时刻前 30 秒~20 分钟，避免与 30 分钟支付截止口径冲突',
    },
    idRanges: {
      sys_user: { start: ID.userBase.toString(), end: (ID.userBase + 5n).toString(), count: 6 },
      cake_merchant: { start: ID.merchantBase.toString(), end: (ID.merchantBase + 1n).toString(), count: 2 },
      cake_category: { start: ID.categoryBase.toString(), end: (ID.categoryBase + 7n).toString(), count: 8 },
      cake_product: { start: ID.productBase.toString(), end: (ID.productBase + 31n).toString(), count: 32 },
      cake_order: { start: ID.orderBase.toString(), end: (ID.orderBase + BigInt(ORDER_TOTAL - 1)).toString(), count: ORDER_TOTAL },
      cake_order_item: { start: ID.itemBase.toString(), end: (nextItemId - 1n).toString(), count: Number(nextItemId - ID.itemBase) },
    },
    accounts: {
      admin: { userId: USER.admin.toString(), phone: PHONE_USER.admin, role: 'ADMIN', passwordHashPolicy: '任务提供的 ADMIN BCrypt 散列' },
      merchantA: { userId: USER.merchantA.toString(), phone: PHONE_USER.merchantA, role: 'MERCHANT', merchantId: MERCHANT.a.toString() },
      merchantB: { userId: USER.merchantB.toString(), phone: PHONE_USER.merchantB, role: 'MERCHANT', merchantId: MERCHANT.b.toString() },
      customer1: { userId: USER.customer1.toString(), phone: PHONE_USER.customer1, role: 'CUSTOMER' },
      customer2: { userId: USER.customer2.toString(), phone: PHONE_USER.customer2, role: 'CUSTOMER' },
      customer3: { userId: USER.customer3.toString(), phone: PHONE_USER.customer3, role: 'CUSTOMER' },
    },
    expectedTableCounts: {
      sys_user: 6, cake_merchant: 2, cake_category: 8, cake_product: 32,
      cake_order: orders.length, cake_order_item: Number(nextItemId - ID.itemBase),
    },
    expectedDistribution: {
      byStatus: STATUS_COUNTS,
      byOrderType: TYPE_COUNTS,
      byMerchant: MERCHANT_COUNTS,
      byCustomer: CUSTOMER_COUNTS,
    },
    boundaryCompletionOrders: boundary,
    batchFiles,
    generatedFiles: ['static-data.sql', 'orders/*.sql', 'order-ids.csv', 'item-ids.csv'],
  };
  writeFileSync(join(DATA_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    ok: true,
    generatedAtShanghai: manifest.generatedAtShanghai,
    counts: manifest.expectedTableCounts,
    distribution: manifest.expectedDistribution,
    batchFiles: batchFiles.length,
    boundary: boundary.length,
  }, null, 2));
}

main();
