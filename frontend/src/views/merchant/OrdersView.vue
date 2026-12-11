<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  acceptMerchantOrder, cancelMerchantOrder, getMerchantOrder, listMerchantOrders, updateMerchantOrderStatus,
} from '../../api/orders.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import PageHeader from '../../layouts/PageHeader.vue'
import Amount from '../../components/business/Amount.vue'
import OrderStatus from '../../components/business/OrderStatus.vue'
import { formatBeijingTime as formatTime } from '../../utils/presentation.js'
import { useAuthStore } from '../../stores/auth.js'
import { createOrderMonitor, readWaitingOrders } from '../../merchant/orderMonitor.js'
import { createOrderSound } from '../../merchant/orderSound.js'

const records = ref([])
const total = ref(0)
const loading = ref(false)
const listError = ref('')
const operationError = ref('')
const fieldErrors = ref({})
const snapshots = ref({})
const snapshotErrors = ref({})
const detail = ref(null)
const detailLoading = ref(false)
const detailError = ref('')
const pending = ref(null)
const actionBusy = ref(false)
const actionError = ref('')
const actionErrors = ref({})
const actionDialog = ref(null)
const actionForm = reactive({ reason: '', orderNo: '', phone: '' })
const query = reactive({ page: 1, size: 10, orderNo: '', userId: '', status: '', orderType: '', startDate: '', endDate: '' })
let listVersion = 0
let detailVersion = 0
let appliedParams = { page: 1, size: 10 }
let actionOpener = null
const store = useAuthStore()
const enteredIdentity = [store.token, store.user?.id, store.user?.merchantId]
let disposed = false
let listController, detailController
const active = () => !disposed && store.isAuthenticated && store.user?.role === 'MERCHANT'
  && store.user?.status === 1 && [store.token, store.user?.id, store.user?.merchantId].every((value, index) => value === enteredIdentity[index])
const refreshState = reactive({ paused: false, refreshing: false, error: '' })
const lastUpdated = ref(null)
const waitingCount = ref(null)
const notices = ref([])
const soundEnabled = ref(false)
const soundMessage = ref('')
const sound = createOrderSound()
const notified = new Set()
let baselineEstablished = false
let firstMonitorRead = true

const monitor = createOrderMonitor({ available: active, busy: () => loading.value || actionBusy.value,
  state: (value) => Object.assign(refreshState, value),
  async refresh({ signal, valid }) {
    if (!firstMonitorRead) await load(true, { background: true, signal })
    firstMonitorRead = false
    if (!valid()) return
    const queue = await readWaitingOrders(listMerchantOrders, { signal, silentError: true })
    if (!valid() || !queue) return
    waitingCount.value = queue.total
    const fresh = queue.orders.filter((order) => !notified.has(String(order.id)))
    // 首次完整读取只建立历史基线；待付款订单从未进入这个集合。
    if (baselineEstablished) {
      for (const order of fresh) {
        notified.add(String(order.id))
        const notice = { ...order, items: null, summaryError: '' }
        notices.value = [notice, ...notices.value]
        if (soundEnabled.value && !sound.play()) soundMessage.value = '提示音暂不可用，页面提醒仍正常显示。'
        const unavailable = () => {
          if (active()) notices.value = notices.value.map((item) => String(item.id) === String(order.id)
            ? { ...item, summaryError: '商品摘要暂不可用，请查看订单。' } : item)
        }
        try {
          const snapshot = await getMerchantOrder(order.id, { signal, silentError: true })
          if (!valid()) { unavailable(); return }
          notices.value = notices.value.map((item) => String(item.id) === String(order.id) ? { ...item, items: snapshot.items } : item)
        } catch (error) {
          unavailable()
          if (!valid()) return
        }
      }
    } else {
      for (const order of queue.orders) notified.add(String(order.id))
      baselineEstablished = true
    }
    if (detail.value && !pending.value && valid()) {
      const id = detail.value.id
      const version = ++detailVersion
      const latest = await getMerchantOrder(id, { signal, silentError: true })
      if (valid() && version === detailVersion && detail.value?.id === id) detail.value = latest
    }
    if (valid()) { lastUpdated.value = new Date().toISOString(); refreshState.error = '' }
  },
})

async function toggleSound() {
  if (soundEnabled.value) { soundEnabled.value = false; soundMessage.value = ''; return }
  soundEnabled.value = await sound.enable()
  soundMessage.value = soundEnabled.value ? '' : '浏览器暂未允许提示音，页面提醒仍正常显示。'
}

const statuses = [
  ['', '全部状态'], ['0', '待付款'], ['7', '待接单'], ['1', '待制作'], ['5', '制作中'],
  ['2', '配送中'], ['6', '待自提'], ['3', '已完成'], ['4', '已取消'],
]
const actions = ['accept', 'cancel', 'start', 'dispatch', 'ready', 'complete']
const targetStatus = { start: 5, dispatch: 2, ready: 6, complete: 3 }
const lifecycle = [
  ['createTime', '创建时间'], ['expireTime', '付款截止'], ['payTime', '支付时间'], ['acceptTime', '接单时间'],
  ['startTime', '开始制作'], ['deliveryTime', '配送时间'], ['readyTime', '备妥时间'],
  ['completeTime', '完成时间'], ['cancelTime', '取消时间'], ['updateTime', '更新时间'],
]
const pickupCheck = computed(() => pending.value?.action === 'complete' && pending.value.order.orderType === 2)
const pickupVerified = computed(() => pickupCheck.value
  && actionForm.orderNo.trim() === pending.value.order.orderNo
  && actionForm.phone.trim() === pending.value.order.phone)
const modalLabel = computed(() => pending.value ? actionLabel(pending.value.order, pending.value.action) : '')
const confirmLabel = computed(() => pickupCheck.value ? '确认自提完成'
  : modalLabel.value.startsWith('确认') ? modalLabel.value : `确认${modalLabel.value}`)

function can(order, action) {
  return Array.isArray(order.allowedActions) && order.allowedActions.includes(action)
}

function actionLabel(order, action) {
  if (action === 'cancel') return order.status === 7 ? '拒单' : '取消订单'
  if (action === 'complete') return order.orderType === 2 ? '自提完成确认' : '确认送达'
  return { accept: '接单', start: '开始制作', dispatch: '确认配送', ready: '准备自提' }[action]
}

function validateQuery() {
  const errors = {}
  if (query.orderNo.trim().length > 32) errors.orderNo = ['订单号长度不能超过32个字符']
  const userId = query.userId.trim()
  if (userId && (!/^[1-9]\d*$/.test(userId) || userId.length > 20 || BigInt(userId) > 18446744073709551615n)) {
    errors.userId = ['顾客ID须为有效的正十进制整数']
  }
  if (Boolean(query.startDate) !== Boolean(query.endDate)) {
    errors.startTime = ['开始日期与结束日期必须同时选择']
  } else if (query.startDate && query.endDate) {
    const start = Date.parse(`${query.startDate}T00:00:00.000+08:00`)
    const end = Date.parse(endTime(query.endDate))
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) errors.startTime = ['日期范围无效']
    else if (end - start > 366 * 86400000) errors.endTime = ['日期范围不能超过366天']
  }
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

// QOrder 按半开区间筛选；结束日期转换为下一日零点，包含所选结束日的全部毫秒。
function endTime(date) {
  const next = new Date(`${date}T00:00:00.000+08:00`)
  if (Number.isNaN(next.getTime())) return ''
  next.setUTCDate(next.getUTCDate() + 1)
  return `${new Date(next.getTime() + 8 * 3600000).toISOString().slice(0, 10)}T00:00:00.000+08:00`
}

async function loadSnapshot(order, version = listVersion, options = {}) {
  try {
    const value = await getMerchantOrder(order.id, options)
    if (active() && version === listVersion && !options.signal?.aborted) {
      snapshots.value = { ...snapshots.value, [order.id]: value }
      snapshotErrors.value = { ...snapshotErrors.value, [order.id]: '' }
    }
    return value
  } catch (error) {
    if (active() && version === listVersion && !options.signal?.aborted) snapshotErrors.value = { ...snapshotErrors.value, [order.id]: error.message }
    return null
  }
}

async function load(reuseApplied = false, { background = false, signal } = {}) {
  if (!active()) return
  const refresh = reuseApplied === true
  if (!refresh && !validateQuery()) return
  if (!background) monitor.cancel()
  listController?.abort()
  listController = new AbortController()
  const requestSignal = signal ? AbortSignal.any([signal, listController.signal]) : listController.signal
  const options = { signal: requestSignal, silentError: background }
  const params = refresh ? { ...appliedParams } : {
    page: query.page, size: query.size, orderNo: query.orderNo.trim(), userId: query.userId.trim(),
    status: query.status, orderType: query.orderType,
    startTime: query.startDate ? `${query.startDate}T00:00:00.000+08:00` : undefined,
    endTime: query.endDate ? endTime(query.endDate) : undefined,
  }
  const version = ++listVersion
  if (!background) { loading.value = true; listError.value = '' }
  try {
    const page = await listMerchantOrders(params, options)
    if (!active() || requestSignal.aborted || version !== listVersion) return
    appliedParams = { ...params }
    records.value = Array.isArray(page.records) ? page.records : []
    total.value = page.total ?? records.value.length
    listError.value = ''
    if (!background) { snapshots.value = {}; snapshotErrors.value = {} }
    // Summary 契约不含 items。只读取本页订单详情生成摘要，最多四个并发请求。
    const queue = [...records.value]
    await Promise.all(Array.from({ length: Math.min(background ? 1 : 4, queue.length) }, async () => {
      while (queue.length && active() && !requestSignal.aborted && version === listVersion) await loadSnapshot(queue.shift(), version, options)
    }))
  } catch (error) {
    if (!active() || requestSignal.aborted || version !== listVersion) return
    if (background) throw error
    records.value = []
    total.value = 0
    snapshots.value = {}
    listError.value = error.message
    fieldErrors.value = fieldErrorsFrom(error, ['orderNo', 'userId', 'status', 'orderType', 'startTime', 'endTime', 'page', 'size'])
  } finally {
    if (version === listVersion && !background) loading.value = false
  }
}

function search() { query.page = 1; load() }
function reset() {
  Object.assign(query, { page: 1, size: 10, orderNo: '', userId: '', status: '', orderType: '', startDate: '', endDate: '' })
  load()
}
function changePage(page) { query.page = page; load() }
function changeSize(size) { query.size = size; query.page = 1; load() }

async function openDetail(order) {
  if (!active()) return
  detailController?.abort()
  detailController = new AbortController()
  const signal = detailController.signal
  const version = ++detailVersion
  detail.value = null
  detailLoading.value = true
  detailError.value = ''
  try {
    const value = await getMerchantOrder(order.id, { signal })
    if (active() && !signal.aborted && version === detailVersion) detail.value = value
  } catch (error) {
    if (active() && !signal.aborted && version === detailVersion) detailError.value = error.message
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

function closeDetail() { ++detailVersion; detailController?.abort(); detail.value = null; detailLoading.value = false; detailError.value = '' }

function openAction(order, action) {
  if (actionBusy.value || pending.value || !can(order, action)) return
  operationError.value = ''
  actionError.value = ''
  actionErrors.value = {}
  Object.assign(actionForm, { reason: '', orderNo: '', phone: '' })
  pending.value = { order: { ...order }, action }
}

function closeAction() { if (!actionBusy.value) pending.value = null }

function actionControls() {
  return Array.from(actionDialog.value?.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])
}

function actionKeydown(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeAction()
  } else if (event.key === 'Tab') {
    const controls = actionControls()
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (!controls.length) { event.preventDefault(); actionDialog.value?.focus() }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
}

// 保留已验收的业务弹窗和表单契约，补齐公共对话框同等的键盘与焦点行为。
watch(pending, async (value, previous) => {
  if (value && !previous) {
    actionOpener = document.activeElement
    await nextTick()
    if (pending.value === value) (actionControls()[0] || actionDialog.value)?.focus()
  } else if (!value && previous) {
    await nextTick()
    if (actionOpener?.isConnected) actionOpener.focus()
  }
})

function validateAction() {
  const errors = {}
  if (pending.value.action === 'cancel') {
    const length = Array.from(actionForm.reason.trim()).length
    if (length < 1 || length > 200) errors.reason = ['原因须为1～200个字符']
  }
  if (pickupCheck.value) {
    if (actionForm.orderNo.trim() !== pending.value.order.orderNo) errors.orderNo = ['订单号核验不通过，请核对顾客订单']
    if (actionForm.phone.trim() !== pending.value.order.phone) errors.phone = ['顾客电话核验不通过']
  }
  actionErrors.value = errors
  return Object.keys(errors).length === 0
}

async function refreshAfterAction(id) {
  const opened = detail.value?.id === id
  await load(true)
  if (opened && detail.value?.id === id) {
    if (snapshots.value[id]) detail.value = snapshots.value[id]
    else await openDetail({ id })
  }
}

async function submitAction() {
  if (!active() || actionBusy.value || !pending.value || !validateAction()) return
  monitor.cancel()
  listController?.abort()
  detailController?.abort()
  ++listVersion; ++detailVersion
  detailLoading.value = false
  actionBusy.value = true
  actionError.value = ''
  const { order, action } = pending.value
  try {
    if (action === 'accept') await acceptMerchantOrder(order.id, order.status)
    else if (action === 'cancel') await cancelMerchantOrder(order.id, actionForm.reason.trim())
    else await updateMerchantOrderStatus(order.id, { expectedStatus: order.status, status: targetStatus[action] })
    if (!active()) return
    ElMessage.success(`${actionLabel(order, action)}成功`)
    pending.value = null
    await refreshAfterAction(order.id)
  } catch (error) {
    if (!active()) return
    operationError.value = error.message
    actionError.value = error.message
    actionErrors.value = fieldErrorsFrom(error, ['reason', 'expectedStatus', 'status'])
    if (error.status === 409 || error.status === 404) pending.value = null
    await refreshAfterAction(order.id)
  } finally {
    actionBusy.value = false
  }
}

function stopReads() {
  disposed = true
  monitor.stop(); listController?.abort(); detailController?.abort()
  ++listVersion; ++detailVersion
  notices.value = []; waitingCount.value = null
  sound.dispose()
}
watch(() => [store.token, store.user?.id, store.user?.merchantId, store.user?.role, store.user?.status], () => { if (!active()) stopReads() }, { flush: 'sync' })
onMounted(async () => { await load(); if (active()) monitor.start() })
onBeforeUnmount(stopReads)
</script>

<template>
  <section class="merchant-orders-page">
    <PageHeader title="订单管理" eyebrow="本店经营 / 订单履约" description="查看本店订单，接单后按配送或自提流程完成履约。">
      <template #actions><button type="button" data-refresh-orders :disabled="loading || actionBusy || refreshState.refreshing" @click="monitor.request">刷新订单</button></template>
    </PageHeader>

    <section class="order-refresh-status management-card" aria-label="订单自动刷新">
      <div role="status"><strong>{{ refreshState.paused ? '自动刷新已暂停' : '自动刷新中' }}</strong><span v-if="waitingCount !== null" data-waiting-count>待接单 {{ waitingCount }} 笔</span><span data-last-updated>最近更新时间：{{ lastUpdated ? formatTime(lastUpdated) : '尚未完成刷新' }}</span></div>
      <div class="row-actions"><button type="button" data-toggle-refresh @click="monitor.toggle">{{ refreshState.paused ? '恢复自动刷新' : '暂停自动刷新' }}</button><button type="button" data-toggle-sound :aria-pressed="soundEnabled" @click="toggleSound">{{ soundEnabled ? '关闭提示音' : '开启提示音' }}</button></div>
      <p v-if="refreshState.error" class="operation-error" role="status" data-refresh-error>刷新失败：{{ refreshState.error }}；将自动重试，当前数据可能较旧。</p>
      <p v-if="soundMessage" class="field-hint" role="status">{{ soundMessage }}</p>
    </section>
    <section v-if="notices.length" class="order-notices management-card" aria-label="新待接单提醒" aria-live="polite">
      <h2>新待接单提醒</h2>
      <article v-for="notice in notices" :key="notice.id" :data-order-notice="notice.id">
        <strong>{{ notice.orderNo }}</strong> · <Amount :value="notice.totalAmount" />
        <p v-if="notice.items">{{ notice.items.map(item => `${item.productName}（${item.productSpec}）× ${item.quantity}`).join('；') }}</p>
        <p v-else>{{ notice.summaryError || '正在读取商品摘要…' }}</p>
        <button type="button" :disabled="detailLoading || actionBusy" @click="openDetail(notice)">查看订单</button><button type="button" @click="notices = notices.filter(item => item.id !== notice.id)">关闭提醒</button>
      </article>
    </section>

    <p v-if="operationError" class="operation-error" role="alert">{{ operationError }}</p>
    <section class="management-card">
      <form class="admin-filters merchant-order-filters" novalidate @submit.prevent="search">
        <div class="filter-keyword"><label for="merchant-orders-no">订单号</label><input id="merchant-orders-no" v-model="query.orderNo" maxlength="32" placeholder="精确匹配" :disabled="loading" :aria-invalid="Boolean(fieldErrors.orderNo)" aria-describedby="merchant-orders-no-errors"><FieldErrors id="merchant-orders-no-errors" :messages="fieldErrors.orderNo" /></div>
        <div><label for="merchant-orders-user">顾客ID</label><input id="merchant-orders-user" v-model="query.userId" inputmode="numeric" placeholder="精确匹配顾客ID" :disabled="loading" :aria-invalid="Boolean(fieldErrors.userId)" aria-describedby="merchant-orders-user-errors"><FieldErrors id="merchant-orders-user-errors" :messages="fieldErrors.userId" /></div>
        <div><label for="merchant-orders-status">订单状态</label><select id="merchant-orders-status" v-model="query.status" :disabled="loading" :aria-invalid="Boolean(fieldErrors.status)" aria-describedby="merchant-orders-status-errors"><option v-for="[value, label] in statuses" :key="value" :value="value">{{ label }}</option></select><FieldErrors id="merchant-orders-status-errors" :messages="fieldErrors.status" /></div>
        <div><label for="merchant-orders-type">履约方式</label><select id="merchant-orders-type" v-model="query.orderType" :disabled="loading" :aria-invalid="Boolean(fieldErrors.orderType)" aria-describedby="merchant-orders-type-errors"><option value="">全部方式</option><option value="1">配送</option><option value="2">到店自提</option></select><FieldErrors id="merchant-orders-type-errors" :messages="fieldErrors.orderType" /></div>
        <div><label for="merchant-orders-start">开始日期</label><input id="merchant-orders-start" v-model="query.startDate" type="date" :disabled="loading" :aria-invalid="Boolean(fieldErrors.startTime)" aria-describedby="merchant-orders-start-errors"><FieldErrors id="merchant-orders-start-errors" :messages="fieldErrors.startTime" /></div>
        <div><label for="merchant-orders-end">结束日期</label><input id="merchant-orders-end" v-model="query.endDate" type="date" :disabled="loading" :aria-invalid="Boolean(fieldErrors.endTime)" aria-describedby="merchant-orders-end-errors"><FieldErrors id="merchant-orders-end-errors" :messages="fieldErrors.endTime" /></div>
        <button type="submit" class="primary-button" :disabled="loading || actionBusy">{{ loading ? '查询中…' : '查询' }}</button>
        <button type="button" :disabled="loading || actionBusy" @click="reset">重置</button>
      </form>
      <div v-if="listError" class="list-error" role="alert"><span>{{ listError }}</span><button type="button" :disabled="loading" @click="load">重新加载</button></div>
      <div class="table-scroll" :aria-busy="loading" role="region" aria-label="本店订单列表，可横向滚动" tabindex="0">
        <table class="admin-table merchant-orders-table">
          <caption class="visually-hidden">本店订单及允许执行的履约操作</caption>
          <thead><tr><th scope="col">订单 / 创建时间</th><th scope="col">顾客信息</th><th scope="col">商品及数量</th><th scope="col">金额 / 履约方式</th><th scope="col">订单状态</th><th scope="col">操作</th></tr></thead>
          <tbody>
            <tr v-for="order in records" :key="order.id" :data-order-id="order.id">
              <td><strong>{{ order.orderNo }}</strong><small>{{ formatTime(order.createTime) }}</small></td>
              <td>{{ order.receiver }}<small>{{ order.phone }}</small><small>顾客ID {{ order.userId }}</small></td>
              <td class="merchant-order-products">
                <ul v-if="snapshots[order.id]"><li v-for="item in snapshots[order.id].items" :key="item.id">{{ item.productName }}（{{ item.productSpec }}）× {{ item.quantity }}</li></ul>
                <span v-else-if="snapshotErrors[order.id]" class="merchant-summary-error">{{ snapshotErrors[order.id] }}<button type="button" @click="loadSnapshot(order)">重试摘要</button></span>
                <span v-else>正在读取商品摘要…</span>
              </td>
              <td><Amount class="merchant-order-price" :value="order.totalAmount" /><small>{{ order.orderType === 2 ? '到店自提' : '配送' }}</small></td>
              <td><OrderStatus :status="order.status" /></td>
              <td><div class="row-actions merchant-order-actions">
                <button type="button" data-action="detail" :disabled="detailLoading || actionBusy" @click="openDetail(order)">查看详情</button>
                <template v-for="action in actions" :key="action"><button v-if="can(order, action)" type="button" :data-action="action" :class="action === 'cancel' ? 'danger-button' : 'primary-button'" :disabled="loading || actionBusy" @click="openAction(order, action)">{{ actionLabel(order, action) }}</button></template>
              </div></td>
            </tr>
            <tr v-if="!records.length"><td colspan="6" class="empty-state">{{ loading ? '正在加载订单…' : listError ? '订单暂时不可用' : '暂无符合条件的订单' }}</td></tr>
          </tbody>
        </table>
      </div>
      <AdminPagination :page="query.page" :size="query.size" :total="total" :disabled="loading || actionBusy" @page="changePage" @size="changeSize" />
    </section>

    <p v-if="detailLoading" class="management-note" role="status">正在加载订单详情…</p>
    <p v-if="detailError" class="operation-error" role="alert">{{ detailError }}</p>
    <section v-if="detail" class="management-card merchant-order-detail" aria-labelledby="merchant-order-detail-title" :aria-busy="detailLoading">
      <div class="dialog-heading"><h2 id="merchant-order-detail-title">订单详情</h2><button type="button" :disabled="actionBusy" @click="closeDetail">关闭详情</button></div>
      <dl class="merchant-order-facts">
        <div><dt>订单号</dt><dd>{{ detail.orderNo }}</dd></div><div><dt>订单状态</dt><dd><OrderStatus :status="detail.status" /></dd></div>
        <div><dt>顾客ID</dt><dd>{{ detail.userId }}</dd></div><div><dt>顾客联系方式</dt><dd>{{ detail.receiver }} · {{ detail.phone }}</dd></div>
        <div><dt>履约方式</dt><dd>{{ detail.orderType === 2 ? '到店自提' : '配送' }}</dd></div><div><dt>{{ detail.orderType === 2 ? '自提信息' : '配送地址' }}</dt><dd>{{ detail.orderType === 2 ? '到店后核对订单号与顾客电话' : detail.address }}</dd></div>
        <div><dt>订单备注</dt><dd>{{ detail.remark || '—' }}</dd></div><div><dt>取消原因</dt><dd>{{ detail.cancelReason || '—' }}</dd></div>
      </dl>
      <div class="table-scroll" role="region" aria-label="订单商品历史快照，可横向滚动" tabindex="0"><table class="admin-table merchant-order-items"><caption class="visually-hidden">本订单商品名称、规格和金额均为下单历史快照</caption><thead><tr><th scope="col">商品下单快照</th><th scope="col">单价</th><th scope="col">数量</th><th scope="col">小计</th></tr></thead><tbody><tr v-for="item in detail.items" :key="item.id"><td>{{ item.productName }}<small>{{ item.productSpec }}</small></td><td><Amount :value="item.price" /></td><td>{{ item.quantity }}</td><td><Amount :value="item.subtotal" /></td></tr></tbody></table></div>
      <p class="merchant-order-total">订单总金额 <Amount :value="detail.totalAmount" /></p>
      <h3>订单生命周期</h3>
      <dl class="merchant-order-lifecycle"><div v-for="[key, label] in lifecycle" :key="key"><dt>{{ label }}</dt><dd>{{ formatTime(detail[key]) }}</dd></div></dl>
      <div class="merchant-order-actions row-actions"><template v-for="action in actions" :key="action"><button v-if="can(detail, action)" type="button" :data-detail-action="action" :class="action === 'cancel' ? 'danger-button' : 'primary-button'" :disabled="loading || detailLoading || actionBusy" @click="openAction(detail, action)">{{ actionLabel(detail, action) }}</button></template></div>
    </section>

    <div v-if="pending" class="admin-overlay cake-overlay" @keydown="actionKeydown">
      <section ref="actionDialog" class="admin-dialog cake-dialog merchant-order-confirm" role="dialog" aria-modal="true" aria-labelledby="merchant-order-action-title" aria-describedby="merchant-order-action-description" :aria-busy="actionBusy" tabindex="-1">
        <h2 id="merchant-order-action-title">{{ modalLabel }}</h2>
        <p id="merchant-order-action-description">订单 {{ pending.order.orderNo }} · {{ pending.order.receiver }} · <Amount :value="pending.order.totalAmount" /></p>
        <p v-if="pending.action === 'cancel'" class="field-hint">{{ pending.order.status === 7 ? '拒单' : '取消订单' }}后将回补本单全部商品库存；已发生的模拟支付记录保留，款项作废。</p>
        <p v-else-if="pending.action === 'accept'" class="field-hint">确认接单后进入待制作；接单不会再次扣减库存。</p>
        <p v-else-if="pickupCheck" class="field-hint">请核对顾客出示的订单号与电话；两项一致后才可确认自提完成。</p>
        <p v-else class="field-hint">请确认本次履约操作已完成，提交后将记录对应时间。</p>
        <form novalidate @submit.prevent="submitAction">
          <div v-if="pending.action === 'cancel'" class="form-field"><label for="merchant-order-reason">{{ pending.order.status === 7 ? '拒单原因' : '取消原因' }}<span class="required-mark"> *</span></label><textarea id="merchant-order-reason" v-model="actionForm.reason" rows="3" :disabled="actionBusy" :aria-invalid="Boolean(actionErrors.reason)" aria-describedby="merchant-order-reason-errors" /><FieldErrors id="merchant-order-reason-errors" :messages="actionErrors.reason" /></div>
          <template v-if="pickupCheck">
            <div class="form-field"><label for="merchant-pickup-no">核对订单号</label><input id="merchant-pickup-no" v-model="actionForm.orderNo" autocomplete="off" :disabled="actionBusy" :aria-invalid="Boolean(actionErrors.orderNo)" aria-describedby="merchant-pickup-no-errors"><FieldErrors id="merchant-pickup-no-errors" :messages="actionErrors.orderNo" /></div>
            <div class="form-field"><label for="merchant-pickup-phone">核对顾客电话</label><input id="merchant-pickup-phone" v-model="actionForm.phone" type="tel" autocomplete="off" :disabled="actionBusy" :aria-invalid="Boolean(actionErrors.phone)" aria-describedby="merchant-pickup-phone-errors"><FieldErrors id="merchant-pickup-phone-errors" :messages="actionErrors.phone" /></div>
            <p class="field-hint" role="status">{{ pickupVerified ? '订单号与顾客电话核验通过，可以确认完成' : '订单号与顾客电话均匹配后可确认完成' }}</p>
          </template>
          <p v-if="actionError" class="operation-error" role="alert">{{ actionError }}</p><FieldErrors id="merchant-order-action-errors" :messages="[...(actionErrors.expectedStatus || []), ...(actionErrors.status || [])]" />
          <div class="dialog-actions"><button type="button" :disabled="actionBusy" @click="closeAction">返回</button><button type="submit" data-confirm-action class="primary-button" :disabled="actionBusy || (pickupCheck && !pickupVerified)">{{ actionBusy ? '正在提交…' : confirmLabel }}</button></div>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped>
.order-refresh-status { margin-bottom: 18px; padding: 16px 20px; }
.order-refresh-status [role="status"] { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; line-height: 1.8; }
.order-refresh-status > .row-actions { margin-top: 12px; flex-wrap: wrap; }
.order-notices { margin-bottom: 18px; padding: 20px; border-left: 4px solid var(--cake-color-primary); }
.order-notices h2 { margin: 0 0 12px; font-size: 16px; }
.order-notices article { padding: 12px 0; overflow-wrap: anywhere; }
.order-notices article + article { border-top: 1px solid var(--cake-color-border); }
.order-notices p { font-size: 13px; }
.order-notices button + button { margin-left: 8px; }
.merchant-order-filters .filter-keyword { width: 230px; }
.merchant-orders-table { min-width: 1080px; }
.merchant-orders-table td:first-child { max-width: 230px; }
.merchant-order-products { min-width: 190px; max-width: 250px; }
.merchant-order-products ul { margin: 0; padding: 0; list-style: none; }
.merchant-order-products li + li { margin-top: 5px; }
.merchant-order-actions { flex-wrap: wrap; }
.merchant-order-price { color: var(--cake-color-primary); }
.merchant-summary-error { color: var(--cake-color-danger); }
.merchant-summary-error button { display: block; margin-top: 6px; }
.merchant-order-detail { margin-top: 22px; padding: 24px; }
.merchant-order-detail h3 { margin-top: 24px; font-size: 15px; }
.merchant-order-facts, .merchant-order-lifecycle { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin: 20px 0; }
.merchant-order-facts dt, .merchant-order-lifecycle dt { font-size: 12px; color: var(--cake-color-text-muted); margin-bottom: 7px; }
.merchant-order-facts dd, .merchant-order-lifecycle dd { margin: 0; font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-line; }
.merchant-order-items { min-width: 520px; }
.merchant-order-total { text-align: right; font-size: 14px; }
.merchant-order-total .cake-amount { font-size: 20px; margin-left: 8px; }
.merchant-order-confirm { width: min(520px, 100%); }
.merchant-order-confirm > p { font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; }
.merchant-order-confirm .form-field { margin-top: 18px; }
.merchant-orders-page :is(input, select, textarea) { border-color: var(--cake-color-control-border); }
.merchant-orders-page :is(input, select, textarea)[aria-invalid="true"] { border-color: var(--cake-color-danger); }
@media (max-width: 700px) {
  .page-heading { align-items: flex-start; }
  .merchant-order-detail { padding: 18px; }
  .merchant-order-facts, .merchant-order-lifecycle { grid-template-columns: minmax(0, 1fr); }
  .merchant-order-filters .filter-keyword { width: 100%; }
}
@media (max-width: 600px) {
  .merchant-orders-page button { min-height: 44px; }
}
</style>
