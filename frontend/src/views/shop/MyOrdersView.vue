<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { cancelMyOrder, getMyOrder, listMyOrders, payMyOrder } from '../../api/orders.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import OrderTimeline from '../../components/business/OrderTimeline.vue'
import OrderStatus from '../../components/business/OrderStatus.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { formatBeijingTime as formatTime, shiftDate } from '../../utils/presentation.js'
import { useAuthStore } from '../../stores/auth.js'
import { createOrderMonitor } from '../../composables/orderMonitor.js'
import { createOrderStatusObserver, mergeOrderObservations } from '../../shop/orderRefresh.js'

const route = useRoute()
const auth = useAuthStore()
const records = ref([])
const total = ref(0)
const loading = ref(false)
const error = ref('')
const fieldErrors = ref({})
const detail = ref(null)
const detailLoading = ref(false)
const actionId = ref(null)
const confirmation = ref(null)
const paymentResult = ref('success')
const cancelReason = ref('')
const actionError = ref('')
const actionErrors = ref({})
const summaries = ref({})
const createdOrder = ref(null)
const now = ref(Date.now())
const refreshState = reactive({ paused: false, refreshing: false, error: '' })
const lastUpdated = ref(null)
const notices = ref([])
const observer = createOrderStatusObserver()
const sessionToken = auth.token
let listVersion = 0, detailVersion = 0, timer, active = true, createdVersion = 0, firstCycle = true
let appliedParams = { page: 1, size: 10 }
const orderReads = new Map(), expirationRefresh = new Map(), expirationPending = new Set()
const enteredIdentity = [sessionToken, auth.user?.id, auth.user?.role, auth.user?.status]

function nextRead(id) { const version = (orderReads.get(id) || 0) + 1; orderReads.set(id, version); return version }
function sameId(left, right) { return left !== undefined && left !== null && String(left) === String(right) }
function can(order, action) {
  return Array.isArray(order?.allowedActions) && order.allowedActions.includes(action)
}

// 列表、详情与本地已知读取都经过这里；写操作进行中不允许任何读响应覆盖当前订单。
// force 仅供写操作结束后的显式 refreshOrder 使用（此时 actionId 尚未释放但必须采用服务器结果）。
function applyOrder(result, { preserveConfirmation = false, force = false } = {}) {
  if (!result || result.id === undefined || result.id === null) return
  if (!force && actionId.value !== null && sameId(actionId.value, result.id)) return
  const id = String(result.id)
  records.value = records.value.map((order) => sameId(order.id, id) ? result : order)
  summaries.value = { ...summaries.value, [id]: result }
  if (detail.value && sameId(detail.value.id, id)) detail.value = result
  if (sameId(createdId.value, id)) createdOrder.value = result
  // 自动刷新默认不关闭用户正在填写的确认弹窗；只有显式动作响应才按最新 allowedActions 关闭。
  if (!preserveConfirmation && confirmation.value && sameId(confirmation.value.order.id, id)
    && !can(result, confirmation.value.action)) confirmation.value = null
}
function applyListPage(page) {
  records.value = Array.isArray(page?.records) ? page.records : []
  total.value = page?.total ?? records.value.length
  // 保留仍在当前页的商品摘要，不清空用户已看到的历史快照。
  const present = new Set(records.value.map((order) => String(order.id)))
  summaries.value = Object.fromEntries(Object.entries(summaries.value).filter(([id]) => present.has(String(id))))
}
const query = reactive({ page: 1, size: 10, orderNo: '', status: '', orderType: '', startDate: '', endDate: '' })
const createdId = computed(() => String(route.query.created || ''))

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: '0', label: '待付款' },
  { value: '7', label: '待接单' },
  { value: '1', label: '待制作' },
  { value: '5', label: '制作中' },
  { value: '2', label: '配送中' },
  { value: '6', label: '待自提' },
  { value: '3', label: '已完成' },
  { value: '4', label: '已取消' },
]

function isoStart(date) { return `${date}T00:00:00.000+08:00` }
function isoEnd(date) { return `${shiftDate(date, 1)}T00:00:00.000+08:00` }
function deadline(order) {
  const value = order.expireTime
  return value ? Date.parse(/[Zz]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}+08:00`) : NaN
}
function expired(order) { return Number.isFinite(deadline(order)) && now.value >= deadline(order) }
function remaining(order) {
  if (expired(order)) return '已超时，等待系统确认最终状态'
  const seconds = Math.max(0, Math.ceil((deadline(order) - now.value) / 1000))
  return Number.isFinite(seconds) ? `剩余 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : '付款截止时间暂不可用'
}

function validate() {
  const errors = {}
  if ((query.startDate && !query.endDate) || (!query.startDate && query.endDate)) {
    errors.startTime = ['开始日期与结束日期必须同时选择']
  }
  if (query.orderNo.trim().length > 32) errors.orderNo = ['订单号长度不能超过32个字符']
  if (query.startDate && query.endDate) {
    const days = (Date.parse(isoEnd(query.endDate)) - Date.parse(isoStart(query.startDate))) / 86400000
    if (!Number.isFinite(days) || days <= 0) errors.endTime = ['结束日期不得早于开始日期']
    else if (days > 366) errors.endTime = ['日期范围不能超过366天']
  }
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

// 已应用的查询条件：自动刷新只使用最近一次成功查询的参数，绝不复用用户未提交的草稿，
// 也不重置页码、每页条数或筛选控件。
function currentParams() {
  return {
    page: query.page,
    size: query.size,
    orderNo: query.orderNo.trim() || undefined,
    status: query.status === '' ? undefined : query.status,
    orderType: query.orderType === '' ? undefined : query.orderType,
    startTime: query.startDate ? isoStart(query.startDate) : undefined,
    endTime: query.endDate ? isoEnd(query.endDate) : undefined,
  }
}

function observeCurrent() {
  const merged = mergeOrderObservations(records.value, detail.value, createdOrder.value)
  if (!observer.established) { observer.establish(merged); return [] }
  return observer.observe(merged)
}
function publishNotices(fresh) {
  if (!fresh.length) return
  notices.value = [...fresh.slice(0, 5), ...notices.value].slice(0, 5)
}
function dismissNotice(id) { notices.value = notices.value.filter((notice) => notice.id !== id) }

async function readSummary(order, signal, version) {
  const read = nextRead(order.id)
  try {
    const result = await getMyOrder(order.id, { signal, silentError: true })
    if (!active || auth.token !== sessionToken || version !== listVersion
      || orderReads.get(order.id) !== read || !result) return
    applyOrder(result, { preserveConfirmation: true })
  } catch {
    if (active && version === listVersion && orderReads.get(order.id) === read) {
      summaries.value = { ...summaries.value, [order.id]: null }
    }
  }
}

// 打开中的详情与本次提交结果独立读取；只替换数据，不关闭详情、不重置表单。
async function refreshDetailOrder(id, { signal, valid = () => true, version = listVersion, preserveConfirmation = true } = {}) {
  if (actionId.value !== null && sameId(actionId.value, id)) return
  const read = nextRead(id)
  try {
    const result = await getMyOrder(id, { signal, silentError: true })
    if (!active || auth.token !== sessionToken || version !== listVersion
      || orderReads.get(id) !== read || !result || !valid()) return
    applyOrder(result, { preserveConfirmation })
  } catch { /* 后台刷新失败只由轮询状态行提示，避免逐次弹窗。 */ }
}

function dueExpiredIds() {
  return [...records.value, ...(createdOrder.value ? [createdOrder.value] : [])]
    .filter((order) => Number(order.status) === 0 && expired(order))
    .map((order) => String(order.id))
}

// 单个轮询周期：列表 → 本页缺失摘要 → 打开中的详情/本次提交结果 → 到期未付款详情。
// 全部串行执行，保证任何时刻最多一个在途轮询请求；版本号与 AbortSignal 拒绝旧响应。
async function backgroundRefresh({ signal, valid }) {
  if (!active || !valid()) return
  if (firstCycle) {
    firstCycle = false
    for (const id of dueExpiredIds()) await refreshDetailOrder(id, { signal, valid })
    if (valid()) lastUpdated.value = new Date().toISOString()
    return
  }
  const token = auth.token
  const version = ++listVersion
  const expiredBefore = dueExpiredIds()
  const page = await listMyOrders({ ...appliedParams }, { signal, silentError: true })
  if (!valid() || token !== auth.token || version !== listVersion) return
  applyListPage(page)
  const missing = records.value.filter((order) => summaries.value[order.id] === undefined)
  for (const order of missing) {
    if (!valid() || version !== listVersion) return
    await readSummary(order, signal, version)
  }
  if (detail.value?.id !== undefined && detail.value?.id !== null) {
    await refreshDetailOrder(detail.value.id, { signal, valid, version })
  }
  if (createdId.value && !records.value.some((order) => sameId(order.id, createdId.value))) {
    await refreshDetailOrder(createdId.value, { signal, valid, version })
  }
  for (const id of [...new Set([...expiredBefore, ...dueExpiredIds()])]) {
    if (!valid() || version !== listVersion) return
    await refreshDetailOrder(id, { signal, valid, version })
  }
  if (!valid() || version !== listVersion) return
  publishNotices(observeCurrent())
  lastUpdated.value = new Date().toISOString()
}

const monitor = createOrderMonitor({
  available: () => active && auth.isAuthenticated && auth.token === sessionToken,
  busy: () => loading.value || actionId.value !== null,
  state: (value) => Object.assign(refreshState, value),
  refresh: backgroundRefresh,
})

async function load() {
  if (!active) return
  if (!validate()) return
  const version = ++listVersion
  const token = auth.token
  loading.value = true
  error.value = ''
  try {
    const params = currentParams()
    const page = await listMyOrders(params)
    if (!active || token !== auth.token || version !== listVersion) return
    appliedParams = { ...params }
    records.value = Array.isArray(page.records) ? page.records : []
    total.value = page.total ?? records.value.length
    summaries.value = {}
    // Summary 不含商品；只从本人详情读取历史快照，最多四个并发。
    const queue = [...records.value]
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length && version === listVersion) {
        const order = queue.shift()
        const read = nextRead(order.id)
        try {
          const result = await getMyOrder(order.id)
          if (active && token === auth.token && version === listVersion
            && orderReads.get(order.id) === read && result) {
            applyOrder(result, { preserveConfirmation: true })
          }
        } catch {
          if (active && version === listVersion && orderReads.get(order.id) === read) {
            summaries.value = { ...summaries.value, [order.id]: null }
          }
        }
      }
    }))
    if (!active || token !== auth.token || version !== listVersion) return
    observeCurrent()
    lastUpdated.value = new Date().toISOString()
  } catch (reason) {
    if (!active || token !== auth.token || version !== listVersion) return
    records.value = []
    total.value = 0
    error.value = reason.message
    fieldErrors.value = fieldErrorsFrom(reason, ['orderNo', 'status', 'orderType', 'startTime', 'endTime', 'page', 'size'])
  } finally {
    if (version === listVersion) {
      loading.value = false
      // 首次/后续查询完成后立即检查本页到期未付款订单，由轮询调度以详情读取服务器最终状态。
      refreshExpired()
    }
  }
}

function search() {
  query.page = 1
  load()
}

function reset() {
  Object.assign(query, { page: 1, size: 10, orderNo: '', status: '', orderType: '', startDate: '', endDate: '' })
  fieldErrors.value = {}
  load()
}

function changePage(page) { query.page = page; load() }
function changeSize(size) { query.size = size; query.page = 1; load() }

async function openDetail(order) {
  const version = ++detailVersion
  const token = auth.token
  if (detail.value?.id === order.id) { detail.value = null; detailLoading.value = false; return }
  detail.value = null
  const read = nextRead(order.id)
  detailLoading.value = true
  try {
    const result = await getMyOrder(order.id)
    if (active && auth.token === token && version === detailVersion
      && orderReads.get(order.id) === read && result) {
      applyOrder(result, { preserveConfirmation: true })
      detail.value = result
      observer.sync([result])
    }
  } catch (reason) {
    if (version === detailVersion) error.value = reason.message
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

function pay(order) {
  if (actionId.value || !can(order, 'pay') || expired(order)) return
  paymentResult.value = 'success'
  actionError.value = ''; actionErrors.value = {}
  confirmation.value = { order, action: 'pay' }
}

function cancel(order) {
  if (actionId.value || !can(order, 'cancel')) return
  cancelReason.value = ''; actionError.value = ''; actionErrors.value = {}
  confirmation.value = { order, action: 'cancel' }
}

async function confirmAction() {
  if (actionId.value || !confirmation.value) return
  const { order, action } = confirmation.value
  if (!can(order, action) || (action === 'pay' && expired(order))) {
    confirmation.value = null
    await refreshOrder(order.id)
    return
  }
  if (action === 'cancel' && (Array.from(cancelReason.value.trim()).length < 1 || Array.from(cancelReason.value.trim()).length > 200)) {
    actionErrors.value = { reason: ['取消原因须为1～200个字符'] }
    return
  }
  // 写操作期间中止在途轮询并递增版本，读响应不得覆盖写结果。
  monitor.cancel()
  actionId.value = order.id
  const token = auth.token
  if (order.id === createdId.value) ++createdVersion
  ++listVersion; ++detailVersion; nextRead(order.id); loading.value = false; detailLoading.value = false
  actionError.value = ''; actionErrors.value = {}
  try {
    let actionResult = null
    if (action === 'pay') actionResult = await payMyOrder(order.id, paymentResult.value)
    else actionResult = await cancelMyOrder(order.id, cancelReason.value.trim())
    if (!active || auth.token !== token) return
    // 自己的支付/取消结果静默同步，避免下一次轮询把已知状态变化再提醒一遍。
    if (actionResult) observer.sync([actionResult])
    confirmation.value = null
    ElMessage.success(action === 'pay' ? '模拟支付成功，等待商家接单' : '订单已取消，库存已回补')
    await load()
    await refreshOrder(order.id)
  } catch (reason) {
    if (!active || auth.token !== token) return
    error.value = reason.message
    actionError.value = reason.message
    actionErrors.value = fieldErrorsFrom(reason, ['reason', 'result'])
    if (reason.status === 409) confirmation.value = null
    // 40908 表示服务器已按 REQ-Q04 提交超时取消；只刷新真实状态，禁止继续或自动重试支付。
    await refreshOrder(order.id)
  } finally {
    actionId.value = null
  }
}

async function refreshOrder(id) {
  if (!active) return
  const version = listVersion
  const token = auth.token
  const read = nextRead(id)
  try {
    const result = await getMyOrder(id)
    if (!active || auth.token !== token || !result || version !== listVersion || orderReads.get(id) !== read) return
    applyOrder(result, { force: true })
    observer.sync([result])
  } catch (reason) {
    if (active && version === listVersion && orderReads.get(id) === read) error.value = reason.message
  }
}

// 客户端倒计时只负责展示与禁用超时支付；到期待付款订单通过轮询读取服务器最终状态。
function refreshExpired() {
  const due = [...records.value, ...(createdOrder.value ? [createdOrder.value] : [])]
    .filter((order) => Number(order.status) === 0 && expired(order))
  if (!due.length) return
  let trigger = false
  for (const order of due) {
    if (expirationPending.has(order.id)) continue
    if (now.value < (expirationRefresh.get(order.id) || 0)) continue
    expirationPending.add(order.id)
    expirationRefresh.set(order.id, now.value + 5000)
    trigger = true
  }
  if (!trigger) return
  monitor.request().finally(() => { for (const order of due) expirationPending.delete(order.id) })
}

async function loadCreated() {
  if (!active) return
  const id = createdId.value, version = ++createdVersion
  const token = auth.token
  createdOrder.value = null
  if (!/^\d+$/.test(id)) return
  const read = nextRead(id)
  try {
    const result = await getMyOrder(id)
    if (active && token === auth.token && version === createdVersion
      && orderReads.get(id) === read && result) {
      applyOrder(result, { preserveConfirmation: true })
      observer.sync([result])
      refreshExpired()
    }
  } catch (reason) {
    if (active && token === auth.token && version === createdVersion && orderReads.get(id) === read) error.value = reason.message
  }
}
function retry() { load(); loadCreated() }

function refreshNow() {
  if (!active) return
  monitor.request()
}

function stopReads() {
  if (!active) return
  active = false
  monitor.stop()
  timer && clearInterval(timer)
  ++listVersion; ++detailVersion; ++createdVersion
  notices.value = []
}

function tick() {
  now.value = Date.now()
  refreshExpired()
}

onMounted(async () => {
  // 首屏加载完成后再启动轮询：既避免首个周期重复读取列表，又保证历史基线来自首屏响应。
  timer = setInterval(tick, 1000)
  await load()
  await loadCreated()
  if (active) monitor.start()
})
onBeforeUnmount(stopReads)
watch(() => route.query.created, (id) => {
  if (id) {
    error.value = ''
    load()
    loadCreated()
  }
})
// 退出登录、会话失效或切换到其他账号时立即停止定时器并取消在途读取。
watch(() => [auth.token, auth.user?.id, auth.user?.role, auth.user?.status], () => {
  if (!active) return
  const sameIdentity = auth.token === enteredIdentity[0] && auth.user?.id === enteredIdentity[1]
    && auth.user?.role === enteredIdentity[2] && auth.user?.status === enteredIdentity[3]
  if (!auth.isAuthenticated || !sameIdentity) stopReads()
}, { flush: 'sync' })
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <div class="shop-header-actions">
        <RouterLink class="shop-quiet-link" to="/merchants">继续选购</RouterLink>
        <span class="shop-tag">我的订单</span>
      </div>
    </header>

    <main class="shop-main">
      <div class="checkout-heading">
        <div>
          <p class="shop-eyebrow">顾客中心</p>
          <h1>我的订单</h1>
          <p class="shop-meta">仅显示本人订单；支付、取消与截止时间均由服务器判定。</p>
        </div>
        <p v-if="createdId" class="shop-created" role="status">订单已提交，请在 30 分钟内完成模拟支付。</p>
      </div>

      <section class="order-refresh-status" aria-label="订单自动刷新状态">
        <div class="order-refresh-line" role="status">
          <strong data-refresh-status>{{ refreshState.paused ? '自动刷新已暂停（页面不可见时暂停，返回后立即刷新）' : refreshState.refreshing ? '正在自动刷新…' : '自动刷新中（每 3 秒）' }}</strong>
          <span data-last-updated>最近刷新：{{ lastUpdated ? formatTime(lastUpdated) : '尚未完成刷新' }}</span>
          <button type="button" data-refresh-orders :disabled="refreshState.refreshing || loading || Boolean(actionId)" @click="refreshNow">
            {{ refreshState.refreshing ? '刷新中…' : '立即刷新' }}
          </button>
        </div>
        <p v-if="refreshState.error" class="order-refresh-error" role="status" data-refresh-error>
          自动刷新失败：{{ refreshState.error }}；将每 3 秒自动重试，当前数据可能较旧。
        </p>
      </section>

      <section v-if="notices.length" class="order-notices" aria-label="订单状态更新提醒" aria-live="polite">
        <h2>订单状态更新</h2>
        <article v-for="notice in notices" :key="notice.id" :data-order-notice="notice.orderId" :data-order-notice-status="notice.to">
          <p>{{ notice.message }}</p>
          <button type="button" @click="dismissNotice(notice.id)">关闭提醒</button>
        </article>
      </section>

      <form class="orders-filter" novalidate @submit.prevent="search">
        <div class="orders-filter-field">
          <label for="orders-no">订单号</label>
          <input id="orders-no" v-model="query.orderNo" maxlength="32" placeholder="精确匹配">
          <FieldErrors id="orders-no-errors" :messages="fieldErrors.orderNo" />
        </div>
        <div class="orders-filter-field">
          <label for="orders-status">状态</label>
          <select id="orders-status" v-model="query.status">
            <option v-for="item in statusOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
          <FieldErrors id="orders-status-errors" :messages="fieldErrors.status" />
        </div>
        <div class="orders-filter-field">
          <label for="orders-type">履约方式</label>
          <select id="orders-type" v-model="query.orderType">
            <option value="">全部方式</option>
            <option value="1">配送</option>
            <option value="2">到店自提</option>
          </select>
          <FieldErrors id="orders-type-errors" :messages="fieldErrors.orderType" />
        </div>
        <div class="orders-filter-field">
          <label for="orders-start">开始日期</label>
          <input id="orders-start" v-model="query.startDate" type="date">
        </div>
        <div class="orders-filter-field">
          <label for="orders-end">结束日期</label>
          <input id="orders-end" v-model="query.endDate" type="date">
          <FieldErrors id="orders-date-errors" :messages="fieldErrors.startTime" />
          <FieldErrors id="orders-end-errors" :messages="fieldErrors.endTime" />
        </div>
        <div class="orders-filter-actions">
          <button type="submit" class="primary-button" :disabled="loading">{{ loading ? '查询中…' : '查询' }}</button>
          <button type="button" @click="reset" :disabled="loading">重置</button>
        </div>
      </form>

      <div v-if="error" class="shop-panel shop-error" role="alert">
        <p>{{ error }}</p>
        <button type="button" @click="retry">重新加载</button>
      </div>

      <article v-if="createdOrder && !records.some(order => order.id === createdOrder.id)" class="order-card highlighted"
        :data-order-id="createdOrder.id" aria-label="本次提交订单结果">
        <h2>已提交订单 {{ createdOrder.orderNo }}</h2>
        <p>{{ createdOrder.merchantName }} · {{ createdOrder.orderType === 2 ? '到店自提' : '配送' }}</p>
        <p>后端金额合计 ¥{{ createdOrder.totalAmount }}</p>
        <div :data-order-status="createdOrder.status" :data-status-name="createdOrder.statusName"><OrderStatus :status="createdOrder.status" /></div>
        <p v-if="createdOrder.status === 0">{{ remaining(createdOrder) }}</p>
        <ul><li v-for="item in createdOrder.items" :key="item.id">{{ item.productName }}（{{ item.productSpec }}）× {{ item.quantity }} · ¥{{ item.subtotal }}</li></ul>
        <OrderTimeline :order="createdOrder" />
        <div class="order-actions"><button v-if="can(createdOrder, 'pay')" type="button" :disabled="Boolean(actionId) || expired(createdOrder)" @click="pay(createdOrder)">模拟支付</button>
          <button v-if="can(createdOrder, 'cancel')" type="button" :disabled="Boolean(actionId)" @click="cancel(createdOrder)">取消订单</button></div>
      </article>

      <section class="order-list" :aria-busy="loading">
        <article v-for="order in records" :key="order.id" :class="['order-card', { highlighted: order.id === createdId }]" :data-order-id="order.id">
          <header class="order-card-head">
            <div>
              <p class="order-no">订单号 {{ order.orderNo }}</p>
              <h2>{{ order.merchantName }}</h2>
              <p class="order-meta">{{ order.orderType === 2 ? '到店自提' : '配送' }} · 下单 {{ formatTime(order.createTime) }}</p>
            </div>
            <div class="order-status-block" :data-order-status="order.status" :data-status-name="order.statusName">
              <OrderStatus :status="order.status" />
              <strong>¥{{ order.totalAmount }}</strong>
            </div>
          </header>
          <p class="order-contact">联系人 {{ order.receiver }} · {{ order.phone }}</p>
          <p v-if="order.status === 0" class="order-deadline">付款截止：{{ formatTime(order.expireTime) }}</p>
          <p v-if="order.status === 0" class="order-deadline">{{ remaining(order) }}</p>
          <ul v-if="summaries[order.id]?.items" class="order-snapshot-summary">
            <li v-for="item in summaries[order.id].items" :key="item.id">{{ item.productName }}（{{ item.productSpec }}）× {{ item.quantity }}</li>
          </ul>
          <p v-else class="shop-meta">{{ loading ? '正在加载商品快照…' : '商品摘要暂不可用，请查看明细重试。' }}</p>
          <p v-if="order.cancelTime" class="order-deadline">取消时间：{{ formatTime(order.cancelTime) }}</p>
          <div class="order-actions">
            <button type="button" @click="openDetail(order)" :disabled="detailLoading">
              {{ detail?.id === order.id ? '收起明细' : '查看明细' }}
            </button>
            <button v-if="can(order, 'pay')" type="button" class="primary-button"
              :disabled="Boolean(actionId) || expired(order)" @click="pay(order)">
              {{ actionId === order.id ? '处理中…' : '模拟支付' }}
            </button>
            <button v-if="can(order, 'cancel')" type="button" class="danger-button"
              :disabled="Boolean(actionId)" @click="cancel(order)">
              {{ actionId === order.id ? '处理中…' : '取消订单' }}
            </button>
          </div>

          <div v-if="detail?.id === order.id" class="order-detail" data-order-detail>
            <p><strong>配送地址：</strong>{{ detail.address || '到店自提' }}</p>
            <p v-if="detail.remark"><strong>备注：</strong>{{ detail.remark }}</p>
            <p v-if="detail.cancelReason"><strong>取消原因：</strong>{{ detail.cancelReason }}</p>
            <ul>
              <li v-for="item in detail.items" :key="item.id">
                {{ item.productName }}（{{ item.productSpec }}）× {{ item.quantity }}
                <span>¥{{ item.subtotal }}</span>
              </li>
            </ul>
            <p class="order-detail-total">后端金额合计 ¥{{ detail.totalAmount }}</p>
            <OrderTimeline :order="detail" />
          </div>
        </article>

        <LoadingState v-if="loading && !records.length" label="正在加载订单…" />
        <EmptyState v-else-if="!records.length && !error" title="还没有符合条件的订单" />
      </section>

      <AdminPagination :page="query.page" :size="query.size" :total="total" :disabled="loading"
        @page="changePage" @size="changeSize" />
      <ConfirmDialog v-if="confirmation" :title="confirmation.action === 'pay' ? '模拟支付' : '取消订单'"
        :description="confirmation.action === 'pay' ? '模拟支付，不发生真实扣款' : '取消后将按订单商品数量回补库存，请确认取消原因。'"
        :confirm-label="confirmation.action === 'pay' ? '确认模拟支付' : '确认取消'" cancel-label="保留订单"
        :busy="Boolean(actionId)" :error="actionError" :field-errors="actionErrors"
        :disabled="confirmation.action === 'pay' && expired(confirmation.order)"
        @cancel="confirmation = null" @confirm="confirmAction">
        <fieldset v-if="confirmation.action === 'pay'" :disabled="Boolean(actionId)" class="checkout-type">
          <legend>演示支付结果</legend>
          <label><input v-model="paymentResult" type="radio" value="success">演示成功</label>
          <label><input v-model="paymentResult" type="radio" value="fail">演示失败</label>
          <p v-if="expired(confirmation.order)" role="alert">订单已超时，请关闭弹窗查看最新状态。</p>
        </fieldset>
        <div v-else class="checkout-field"><label for="customer-cancel-reason">取消原因</label>
          <textarea id="customer-cancel-reason" v-model="cancelReason" :disabled="Boolean(actionId)" maxlength="200"
            :aria-invalid="Boolean(actionErrors.reason)" aria-describedby="customer-cancel-errors" />
          <FieldErrors id="customer-cancel-errors" :messages="actionErrors.reason" />
        </div>
      </ConfirmDialog>
    </main>
  </div>
</template>

<style scoped>
.order-refresh-status { margin: 0 0 16px; padding: 14px 18px; border: 1px solid var(--cake-color-border, #e5d9d0); border-radius: 12px; background: var(--cake-color-surface, #fffaf6); }
.order-refresh-line { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; font-size: 13px; line-height: 1.8; }
.order-refresh-line [data-refresh-status] { color: var(--cake-color-primary, #a63d5c); }
.order-refresh-line [data-last-updated] { color: var(--cake-color-text-muted, #7a6a63); }
.order-refresh-line button { margin-left: auto; }
.order-refresh-error { margin: 8px 0 0; font-size: 13px; color: var(--cake-color-danger, #b3261e); overflow-wrap: anywhere; }
.order-notices { margin: 0 0 16px; padding: 16px 18px; border-left: 4px solid var(--cake-color-primary, #a63d5c); border-radius: 10px; background: var(--cake-color-surface, #fffaf6); }
.order-notices h2 { margin: 0 0 10px; font-size: 15px; }
.order-notices article { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 8px 0; border-top: 1px solid var(--cake-color-border, #e5d9d0); }
.order-notices article:first-of-type { border-top: 0; }
.order-notices p { margin: 0; font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; }
.order-notices button { margin-left: auto; }
</style>
