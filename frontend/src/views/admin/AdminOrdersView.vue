<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { listAdminOrders, getAdminOrder } from '../../api/adminOrders.js'
import { useAdminAccess } from '../../admin/useAdminList.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import MerchantFilter from '../../components/admin/MerchantFilter.vue'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import PageHeader from '../../layouts/PageHeader.vue'
import Table from '../../components/ui/Table.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import Amount from '../../components/business/Amount.vue'
import OrderStatus from '../../components/business/OrderStatus.vue'
import OrderTimeline from '../../components/business/OrderTimeline.vue'
import { formatBeijingTime, orderStatuses } from '../../utils/presentation.js'

const { store, handleError } = useAdminAccess()
const identity = [store.token, store.user?.id]
let disposed = false, listVersion = 0, detailVersion = 0
let listController, detailController
const available = computed(() => store.isAuthenticated && store.user?.role === 'ADMIN'
  && store.user?.status === 1 && store.token === identity[0] && store.user?.id === identity[1])
const filters = reactive({ orderNo: '', merchantId: '', userId: '', status: '', orderType: '', startTime: '', endTime: '' })
const query = reactive({ page: 1, size: 10 })
let applied = {}
const records = ref([]), total = ref(0), loading = ref(false), listError = ref(null), fieldErrors = ref({})
const detail = ref(null), detailLoading = ref(false), detailError = ref(null), selectedId = ref(null)
const columns = [
  { key: 'order', label: '订单 / 创建时间' }, { key: 'merchant', label: '商家下单快照' },
  { key: 'customer', label: '顾客信息' }, { key: 'amount', label: '金额 / 履约方式' },
  { key: 'status', label: '订单状态' }, { key: 'completeTime', label: '完成时间' }, { key: 'detail', label: '查看' },
]
const itemColumns = [{ key: 'product', label: '商品下单快照' }, { key: 'price', label: '下单单价' },
  { key: 'quantity', label: '数量' }, { key: 'subtotal', label: '小计' }]
const statuses = Object.entries(orderStatuses)
const time = formatBeijingTime
const orderType = (value) => Number(value) === 2 ? '到店自提' : Number(value) === 1 ? '配送' : '—'

function closeDetail() {
  detailController?.abort()
  ++detailVersion
  detail.value = null
  selectedId.value = null
  detailError.value = null
  detailLoading.value = false
}

function cancelReads() {
  listController?.abort()
  ++listVersion
  closeDetail()
  records.value = []
  total.value = 0
  loading.value = false
  listError.value = null
  fieldErrors.value = {}
}

async function authError(error, token) {
  if (!disposed && (store.token === token || !store.isAuthenticated)) await handleError(error, token)
}

async function load() {
  if (disposed || !available.value) return
  listController?.abort()
  closeDetail()
  const version = ++listVersion, token = store.token
  listController = new AbortController()
  loading.value = true
  records.value = []
  total.value = 0
  listError.value = null
  fieldErrors.value = {}
  try {
    const page = await listAdminOrders({ ...query, ...applied }, { signal: listController.signal })
    if (disposed || !available.value || version !== listVersion) return
    records.value = page.records
    total.value = page.total
  } catch (error) {
    await authError(error, token)
    if (disposed || !available.value || version !== listVersion || error.code === 'ERR_CANCELED') return
    listError.value = error
    fieldErrors.value = fieldErrorsFrom(error, ['page', 'size', ...Object.keys(filters)])
  } finally {
    if (version === listVersion) loading.value = false
  }
}

function validatedFilters() {
  const values = Object.fromEntries(Object.entries(filters).map(([name, value]) => [name, value.trim()]))
  const errors = {}
  if (Array.from(values.orderNo).length > 32) errors.orderNo = ['订单号长度不能超过32个字符']
  for (const [name, label] of [['merchantId', '商家ID'], ['userId', '顾客ID']]) {
    const id = values[name]
    if (id && (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n)) errors[name] = [`${label}须为有效的正十进制整数`]
  }
  if (values.status && !Object.hasOwn(orderStatuses, values.status)) errors.status = ['请选择有效订单状态']
  if (values.orderType && !['1', '2'].includes(values.orderType)) errors.orderType = ['请选择配送或到店自提']
  if (Boolean(values.startTime) !== Boolean(values.endTime)) {
    errors[values.startTime ? 'endTime' : 'startTime'] = ['开始时间与结束时间必须同时选择']
  } else if (values.startTime) {
    // The selected civil time is Beijing time. Preserve both endpoints; the end is exclusive.
    for (const name of ['startTime', 'endTime']) values[name] = `${values[name]}${values[name].length === 16 ? ':00' : ''}+08:00`
    const start = Date.parse(values.startTime), end = Date.parse(values.endTime)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) errors.endTime = ['结束时间必须晚于开始时间']
    else if (end - start > 366 * 86400000) errors.endTime = ['时间范围不能超过366天']
  }
  fieldErrors.value = errors
  return Object.keys(errors).length ? null : values
}

async function search() {
  if (!available.value) return
  const values = validatedFilters()
  if (!values) return
  applied = values
  query.page = 1
  await load()
}

async function reset() {
  for (const name of Object.keys(filters)) filters[name] = ''
  applied = {}
  query.page = 1
  await load()
}

async function changePage(page) { query.page = page; await load() }
async function changeSize(size) { query.page = 1; query.size = size; await load() }

async function openDetail(order) {
  if (disposed || !available.value) return
  closeDetail()
  selectedId.value = order.id
  const version = detailVersion, token = store.token
  detailController = new AbortController()
  detailLoading.value = true
  try {
    const result = await getAdminOrder(order.id, { signal: detailController.signal })
    if (!disposed && available.value && version === detailVersion) detail.value = result
  } catch (error) {
    await authError(error, token)
    if (!disposed && available.value && version === detailVersion && error.code !== 'ERR_CANCELED') detailError.value = error
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

watch(() => [store.token, store.user?.id, store.user?.role, store.user?.status], () => {
  if (!available.value) cancelReads()
}, { flush: 'sync' })
onMounted(load)
onBeforeUnmount(() => { disposed = true; cancelReads() })
</script>

<template>
  <section v-if="available" class="admin-orders-page">
    <PageHeader title="平台订单" eyebrow="平台管理 / 只读订单" description="查看全平台或指定商家的订单、下单快照和生命周期。" />
    <p class="management-note">平台订单仅供查看；商家停用后，历史订单仍保留。</p>
    <section class="management-card admin-orders-filters-card">
      <MerchantFilter id="admin-orders-merchant" v-model="filters.merchantId" label="订单商家" />
      <FieldErrors id="admin-orders-merchant-errors" :messages="fieldErrors.merchantId" />
      <form class="admin-filters admin-order-filters" novalidate @submit.prevent="search">
        <div><label for="admin-orders-no">订单号</label><input id="admin-orders-no" v-model="filters.orderNo" maxlength="32" placeholder="精确匹配订单号" :aria-invalid="Boolean(fieldErrors.orderNo)" aria-describedby="admin-orders-no-errors"><FieldErrors id="admin-orders-no-errors" :messages="fieldErrors.orderNo" /></div>
        <div><label for="admin-orders-user">顾客ID</label><input id="admin-orders-user" v-model="filters.userId" inputmode="numeric" placeholder="精确匹配顾客ID" :aria-invalid="Boolean(fieldErrors.userId)" aria-describedby="admin-orders-user-hint admin-orders-user-errors"><span id="admin-orders-user-hint" class="cake-field-hint">按下单顾客ID查询</span><FieldErrors id="admin-orders-user-errors" :messages="fieldErrors.userId" /></div>
        <div><label for="admin-orders-status">订单状态</label><select id="admin-orders-status" v-model="filters.status" :aria-invalid="Boolean(fieldErrors.status)" aria-describedby="admin-orders-status-errors"><option value="">全部状态</option><option v-for="[value, status] in statuses" :key="value" :value="value">{{ status.label }}</option></select><FieldErrors id="admin-orders-status-errors" :messages="fieldErrors.status" /></div>
        <div><label for="admin-orders-type">履约方式</label><select id="admin-orders-type" v-model="filters.orderType" :aria-invalid="Boolean(fieldErrors.orderType)" aria-describedby="admin-orders-type-errors"><option value="">全部方式</option><option value="1">配送</option><option value="2">到店自提</option></select><FieldErrors id="admin-orders-type-errors" :messages="fieldErrors.orderType" /></div>
        <div><label for="admin-orders-start">创建开始时间（含）</label><input id="admin-orders-start" v-model="filters.startTime" type="datetime-local" step="1" :aria-invalid="Boolean(fieldErrors.startTime)" aria-describedby="admin-orders-time-hint admin-orders-start-errors"><FieldErrors id="admin-orders-start-errors" :messages="fieldErrors.startTime" /></div>
        <div><label for="admin-orders-end">创建结束时间（不含）</label><input id="admin-orders-end" v-model="filters.endTime" type="datetime-local" step="1" :aria-invalid="Boolean(fieldErrors.endTime)" aria-describedby="admin-orders-time-hint admin-orders-end-errors"><FieldErrors id="admin-orders-end-errors" :messages="fieldErrors.endTime" /></div>
        <div class="admin-order-filter-actions"><button type="submit" class="primary-button" :disabled="loading">{{ loading ? '查询中…' : '查询订单' }}</button><button type="button" :disabled="loading" @click="reset">重置</button></div>
      </form>
      <p id="admin-orders-time-hint" class="cake-field-hint">北京时间，按订单创建时间查询；包含开始时刻、不含结束时刻，最长366天。</p>
      <FieldErrors id="admin-orders-page-errors" :messages="[...(fieldErrors.page || []), ...(fieldErrors.size || [])]" />
    </section>

    <section class="management-card admin-order-list">
      <ErrorState v-if="listError" :error="listError" retryable :retrying="loading" @retry="load" />
      <Table :columns="columns" :rows="records" :loading="loading" caption="全平台订单列表，可横向滚动" :empty-text="listError ? '订单暂时不可用' : '暂无符合条件的订单'">
        <template #row="{ row }">
          <td><strong>{{ row.orderNo }}</strong><small>{{ time(row.createTime) }}</small></td>
          <td>{{ row.merchantName }}<small>商家ID {{ row.merchantId }}</small></td>
          <td>{{ row.receiver }}<small>{{ row.phone }}</small><small>顾客ID {{ row.userId }}</small></td>
          <td><Amount :value="row.totalAmount" /><small>{{ orderType(row.orderType) }}</small></td>
          <td><OrderStatus :status="row.status" /></td><td>{{ time(row.completeTime) }}</td>
          <td><button type="button" :data-order-detail="row.id" @click="openDetail(row)">查看详情</button></td>
        </template>
      </Table>
      <AdminPagination :page="query.page" :size="query.size" :total="total" :disabled="loading" @page="changePage" @size="changeSize" />
    </section>

    <section v-if="selectedId" class="management-card admin-order-detail" aria-labelledby="admin-order-detail-title" :aria-busy="detailLoading">
      <div class="dialog-heading"><h2 id="admin-order-detail-title">只读订单详情</h2><button type="button" @click="closeDetail">关闭详情</button></div>
      <LoadingState v-if="detailLoading" label="正在加载订单详情…" />
      <ErrorState v-else-if="detailError" :error="detailError" retryable @retry="openDetail({ id: selectedId })" />
      <template v-else-if="detail">
        <dl class="admin-order-facts">
          <div><dt>订单号</dt><dd>{{ detail.orderNo }}</dd></div><div><dt>订单状态</dt><dd><OrderStatus :status="detail.status" /></dd></div>
          <div><dt>商家名称（下单快照）</dt><dd>{{ detail.merchantName }} · 商家ID {{ detail.merchantId }}</dd></div><div><dt>顾客ID</dt><dd>{{ detail.userId }}</dd></div>
          <div><dt>下单联系信息</dt><dd>{{ detail.receiver }} · {{ detail.phone }}</dd></div><div><dt>履约方式</dt><dd>{{ orderType(detail.orderType) }}</dd></div>
          <div><dt>{{ Number(detail.orderType) === 2 ? '自提信息' : '配送地址' }}</dt><dd>{{ Number(detail.orderType) === 2 ? '到订单所属店铺自提' : detail.address || '—' }}</dd></div>
          <div><dt>订单备注</dt><dd>{{ detail.remark || '—' }}</dd></div><div><dt>取消原因</dt><dd>{{ detail.cancelReason || '—' }}</dd></div>
          <div><dt>最后更新时间</dt><dd>{{ time(detail.updateTime) }}</dd></div>
        </dl>
        <Table class="admin-order-items" :columns="itemColumns" :rows="detail.items" caption="订单商品历史名称、规格和价格快照，可横向滚动">
          <template #cell-product="{ row }"><strong>{{ row.productName }}</strong><small>{{ row.productSpec }}</small></template>
          <template #cell-price="{ value }"><Amount :value="value" /></template><template #cell-subtotal="{ value }"><Amount :value="value" /></template>
        </Table>
        <p class="admin-order-total">订单总金额 <Amount :value="detail.totalAmount" /></p>
        <h3>订单生命周期</h3><OrderTimeline :order="detail" />
      </template>
    </section>
  </section>
  <ErrorState v-else :error="{ status: 403 }" />
</template>

<style scoped>
.admin-orders-filters-card { padding: var(--cake-space-5); margin-bottom: var(--cake-space-5); }
.admin-order-filters { margin-top: var(--cake-space-5); align-items: flex-start; }
.admin-order-filters > div { min-width: 150px; flex: 1 1 190px; }
.admin-order-filters label { display: block; margin-bottom: var(--cake-space-2); }
.admin-order-filters :is(input, select) { width: 100%; border-color: var(--cake-color-control-border); }
.admin-order-filters [aria-invalid="true"] { border-color: var(--cake-color-danger); }
.admin-order-filters .cake-field-hint { display: block; margin-top: 5px; }
.admin-order-filter-actions { display: flex; flex-wrap: wrap; gap: var(--cake-space-2); align-self: end; }
.admin-order-list :deep(table) { min-width: 1120px; }
.admin-order-list :deep(td), .admin-order-items :deep(td) { max-width: 250px; overflow-wrap: anywhere; }
.admin-orders-page :deep(td small) { display: block; margin-top: 5px; color: var(--cake-color-text-muted); font-size: 12px; }
.admin-order-detail { padding: var(--cake-space-6); margin-top: var(--cake-space-6); }
.admin-order-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--cake-space-5); margin: var(--cake-space-6) 0; }
.admin-order-facts dt { font-size: 12px; color: var(--cake-color-text-muted); margin-bottom: var(--cake-space-2); }
.admin-order-facts dd { margin: 0; font-size: 14px; overflow-wrap: anywhere; white-space: pre-line; }
.admin-order-items :deep(table) { min-width: 540px; }
.admin-order-total { text-align: right; margin: var(--cake-space-5) 0; }
.admin-order-total .cake-amount { margin-left: var(--cake-space-2); font-size: 20px; }
.admin-order-detail h3 { margin-top: var(--cake-space-6); font-size: 16px; }
@media (max-width: 700px) { .admin-order-facts { grid-template-columns: minmax(0, 1fr); } .admin-order-detail { padding: var(--cake-space-4); } }
@media (max-width: 600px) { .admin-order-filters > div { min-width: 0; flex-basis: 100%; } .admin-orders-page button { min-height: 44px; } }
</style>
