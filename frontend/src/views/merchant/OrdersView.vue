<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  acceptMerchantOrder, cancelMerchantOrder, getMerchantOrder, listMerchantOrders, updateMerchantOrderStatus,
} from '../../api/orders.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'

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
const actionForm = reactive({ reason: '', orderNo: '', phone: '' })
const query = reactive({ page: 1, size: 10, orderNo: '', userId: '', status: '', orderType: '', startDate: '', endDate: '' })
let listVersion = 0
let detailVersion = 0
let appliedParams = { page: 1, size: 10 }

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

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date)
}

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

async function loadSnapshot(order, version = listVersion) {
  try {
    const value = await getMerchantOrder(order.id)
    if (version === listVersion) {
      snapshots.value = { ...snapshots.value, [order.id]: value }
      snapshotErrors.value = { ...snapshotErrors.value, [order.id]: '' }
    }
    return value
  } catch (error) {
    if (version === listVersion) snapshotErrors.value = { ...snapshotErrors.value, [order.id]: error.message }
    return null
  }
}

async function load(reuseApplied = false) {
  const refresh = reuseApplied === true
  if (!refresh && !validateQuery()) return
  const params = refresh ? { ...appliedParams } : {
    page: query.page, size: query.size, orderNo: query.orderNo.trim(), userId: query.userId.trim(),
    status: query.status, orderType: query.orderType,
    startTime: query.startDate ? `${query.startDate}T00:00:00.000+08:00` : undefined,
    endTime: query.endDate ? endTime(query.endDate) : undefined,
  }
  const version = ++listVersion
  loading.value = true
  listError.value = ''
  try {
    const page = await listMerchantOrders(params)
    if (version !== listVersion) return
    appliedParams = { ...params }
    records.value = Array.isArray(page.records) ? page.records : []
    total.value = page.total ?? records.value.length
    snapshots.value = {}
    snapshotErrors.value = {}
    // Summary 契约不含 items。只读取本页订单详情生成摘要，最多四个并发请求。
    const queue = [...records.value]
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length && version === listVersion) await loadSnapshot(queue.shift(), version)
    }))
  } catch (error) {
    if (version !== listVersion) return
    records.value = []
    total.value = 0
    snapshots.value = {}
    listError.value = error.message
    fieldErrors.value = fieldErrorsFrom(error, ['orderNo', 'userId', 'status', 'orderType', 'startTime', 'endTime', 'page', 'size'])
  } finally {
    if (version === listVersion) loading.value = false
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
  const version = ++detailVersion
  detail.value = null
  detailLoading.value = true
  detailError.value = ''
  try {
    const value = await getMerchantOrder(order.id)
    if (version === detailVersion) detail.value = value
  } catch (error) {
    if (version === detailVersion) detailError.value = error.message
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

function closeDetail() { ++detailVersion; detail.value = null; detailLoading.value = false; detailError.value = '' }

function openAction(order, action) {
  if (actionBusy.value || pending.value || !can(order, action)) return
  operationError.value = ''
  actionError.value = ''
  actionErrors.value = {}
  Object.assign(actionForm, { reason: '', orderNo: '', phone: '' })
  pending.value = { order: { ...order }, action }
}

function closeAction() { if (!actionBusy.value) pending.value = null }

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
  if (actionBusy.value || !pending.value || !validateAction()) return
  actionBusy.value = true
  actionError.value = ''
  const { order, action } = pending.value
  try {
    if (action === 'accept') await acceptMerchantOrder(order.id, order.status)
    else if (action === 'cancel') await cancelMerchantOrder(order.id, actionForm.reason.trim())
    else await updateMerchantOrderStatus(order.id, { expectedStatus: order.status, status: targetStatus[action] })
    ElMessage.success(`${actionLabel(order, action)}成功`)
    pending.value = null
    await refreshAfterAction(order.id)
  } catch (error) {
    operationError.value = error.message
    actionError.value = error.message
    actionErrors.value = fieldErrorsFrom(error, ['reason', 'expectedStatus', 'status'])
    if (error.status === 409 || error.status === 404) pending.value = null
    await refreshAfterAction(order.id)
  } finally {
    actionBusy.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="merchant-orders-page">
    <div class="page-heading">
      <div><span class="eyebrow">本店经营 / 订单履约</span><h1>订单管理</h1><p>查看本店订单，接单后按配送或自提流程完成履约。</p></div>
      <button type="button" :disabled="loading || actionBusy" @click="load">刷新订单</button>
    </div>

    <p v-if="operationError" class="operation-error" role="alert">{{ operationError }}</p>
    <section class="management-card">
      <form class="admin-filters merchant-order-filters" novalidate @submit.prevent="search">
        <div class="filter-keyword"><label for="merchant-orders-no">订单号</label><input id="merchant-orders-no" v-model="query.orderNo" maxlength="32" placeholder="精确匹配" :disabled="loading"><FieldErrors id="merchant-orders-no-errors" :messages="fieldErrors.orderNo" /></div>
        <div><label for="merchant-orders-user">顾客ID</label><input id="merchant-orders-user" v-model="query.userId" inputmode="numeric" placeholder="精确匹配顾客ID" :disabled="loading"><FieldErrors id="merchant-orders-user-errors" :messages="fieldErrors.userId" /></div>
        <div><label for="merchant-orders-status">订单状态</label><select id="merchant-orders-status" v-model="query.status" :disabled="loading"><option v-for="[value, label] in statuses" :key="value" :value="value">{{ label }}</option></select><FieldErrors id="merchant-orders-status-errors" :messages="fieldErrors.status" /></div>
        <div><label for="merchant-orders-type">履约方式</label><select id="merchant-orders-type" v-model="query.orderType" :disabled="loading"><option value="">全部方式</option><option value="1">配送</option><option value="2">到店自提</option></select><FieldErrors id="merchant-orders-type-errors" :messages="fieldErrors.orderType" /></div>
        <div><label for="merchant-orders-start">开始日期</label><input id="merchant-orders-start" v-model="query.startDate" type="date" :disabled="loading"><FieldErrors id="merchant-orders-start-errors" :messages="fieldErrors.startTime" /></div>
        <div><label for="merchant-orders-end">结束日期</label><input id="merchant-orders-end" v-model="query.endDate" type="date" :disabled="loading"><FieldErrors id="merchant-orders-end-errors" :messages="fieldErrors.endTime" /></div>
        <button type="submit" class="primary-button" :disabled="loading || actionBusy">{{ loading ? '查询中…' : '查询' }}</button>
        <button type="button" :disabled="loading || actionBusy" @click="reset">重置</button>
      </form>
      <div v-if="listError" class="list-error" role="alert"><span>{{ listError }}</span><button type="button" :disabled="loading" @click="load">重新加载</button></div>
      <div class="table-scroll" :aria-busy="loading">
        <table class="admin-table merchant-orders-table">
          <thead><tr><th>订单 / 创建时间</th><th>顾客信息</th><th>商品及数量</th><th>金额 / 履约方式</th><th>订单状态</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="order in records" :key="order.id" :data-order-id="order.id">
              <td><strong>{{ order.orderNo }}</strong><small>{{ formatTime(order.createTime) }}</small></td>
              <td>{{ order.receiver }}<small>{{ order.phone }}</small><small>顾客ID {{ order.userId }}</small></td>
              <td class="merchant-order-products">
                <ul v-if="snapshots[order.id]"><li v-for="item in snapshots[order.id].items" :key="item.id">{{ item.productName }}（{{ item.productSpec }}）× {{ item.quantity }}</li></ul>
                <span v-else-if="snapshotErrors[order.id]" class="merchant-summary-error">{{ snapshotErrors[order.id] }}<button type="button" @click="loadSnapshot(order)">重试摘要</button></span>
                <span v-else>正在读取商品摘要…</span>
              </td>
              <td><strong class="merchant-order-price">¥{{ order.totalAmount }}</strong><small>{{ order.orderType === 2 ? '到店自提' : '配送' }}</small></td>
              <td><span :class="['order-status', `status-${order.status}`]">{{ order.statusName }}</span></td>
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
        <div><dt>订单号</dt><dd>{{ detail.orderNo }}</dd></div><div><dt>订单状态</dt><dd>{{ detail.statusName }}</dd></div>
        <div><dt>顾客ID</dt><dd>{{ detail.userId }}</dd></div><div><dt>顾客联系方式</dt><dd>{{ detail.receiver }} · {{ detail.phone }}</dd></div>
        <div><dt>履约方式</dt><dd>{{ detail.orderType === 2 ? '到店自提' : '配送' }}</dd></div><div><dt>{{ detail.orderType === 2 ? '自提信息' : '配送地址' }}</dt><dd>{{ detail.orderType === 2 ? '到店后核对订单号与顾客电话' : detail.address }}</dd></div>
        <div><dt>订单备注</dt><dd>{{ detail.remark || '—' }}</dd></div><div><dt>取消原因</dt><dd>{{ detail.cancelReason || '—' }}</dd></div>
      </dl>
      <div class="table-scroll"><table class="admin-table merchant-order-items"><thead><tr><th>商品下单快照</th><th>单价</th><th>数量</th><th>小计</th></tr></thead><tbody><tr v-for="item in detail.items" :key="item.id"><td>{{ item.productName }}<small>{{ item.productSpec }}</small></td><td>¥{{ item.price }}</td><td>{{ item.quantity }}</td><td>¥{{ item.subtotal }}</td></tr></tbody></table></div>
      <p class="merchant-order-total">订单总金额 <strong>¥{{ detail.totalAmount }}</strong></p>
      <h3>订单生命周期</h3>
      <dl class="merchant-order-lifecycle"><div v-for="[key, label] in lifecycle" :key="key"><dt>{{ label }}</dt><dd>{{ formatTime(detail[key]) }}</dd></div></dl>
      <div class="merchant-order-actions row-actions"><template v-for="action in actions" :key="action"><button v-if="can(detail, action)" type="button" :data-detail-action="action" :class="action === 'cancel' ? 'danger-button' : 'primary-button'" :disabled="loading || detailLoading || actionBusy" @click="openAction(detail, action)">{{ actionLabel(detail, action) }}</button></template></div>
    </section>

    <div v-if="pending" class="admin-overlay" @keydown.esc="closeAction">
      <section class="admin-dialog merchant-order-confirm" role="dialog" aria-modal="true" aria-labelledby="merchant-order-action-title" :aria-busy="actionBusy">
        <h2 id="merchant-order-action-title">{{ modalLabel }}</h2>
        <p>订单 {{ pending.order.orderNo }} · {{ pending.order.receiver }} · ¥{{ pending.order.totalAmount }}</p>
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
.merchant-order-filters .filter-keyword { width: 230px; }
.merchant-orders-table { min-width: 1080px; }
.merchant-orders-table td:first-child { max-width: 230px; }
.merchant-order-products { min-width: 190px; max-width: 250px; }
.merchant-order-products ul { margin: 0; padding: 0; list-style: none; }
.merchant-order-products li + li { margin-top: 5px; }
.merchant-order-actions { flex-wrap: wrap; }
.merchant-order-price { color: #a34a4f; }
.merchant-summary-error { color: #b33240; }
.merchant-summary-error button { display: block; margin-top: 6px; }
.merchant-order-detail { margin-top: 22px; padding: 24px; }
.merchant-order-detail h3 { margin-top: 24px; font-size: 15px; }
.merchant-order-facts, .merchant-order-lifecycle { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin: 20px 0; }
.merchant-order-facts dt, .merchant-order-lifecycle dt { font-size: 12px; color: #8992a3; margin-bottom: 7px; }
.merchant-order-facts dd, .merchant-order-lifecycle dd { margin: 0; font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-line; }
.merchant-order-items { min-width: 520px; }
.merchant-order-total { text-align: right; font-size: 14px; }
.merchant-order-total strong { color: #a34a4f; font-size: 20px; margin-left: 8px; }
.merchant-order-confirm { width: min(520px, 100%); }
.merchant-order-confirm > p { font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; }
.merchant-order-confirm .form-field { margin-top: 18px; }
@media (max-width: 700px) {
  .page-heading { align-items: flex-start; }
  .merchant-order-detail { padding: 18px; }
  .merchant-order-facts, .merchant-order-lifecycle { grid-template-columns: minmax(0, 1fr); }
  .merchant-order-filters .filter-keyword { width: 100%; }
}
</style>
