<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { cancelMyOrder, getMyOrder, listMyOrders, payMyOrder } from '../../api/orders.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'

const route = useRoute()
const records = ref([])
const total = ref(0)
const loading = ref(false)
const error = ref('')
const fieldErrors = ref({})
const detail = ref(null)
const detailLoading = ref(false)
const actionId = ref(null)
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
function isoEnd(date) { return `${date}T23:59:59.999+08:00` }

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date)
}

function validate() {
  const errors = {}
  if ((query.startDate && !query.endDate) || (!query.startDate && query.endDate)) {
    errors.startTime = ['开始日期与结束日期必须同时选择']
  }
  if (query.orderNo.trim().length > 32) errors.orderNo = ['订单号长度不能超过32个字符']
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

async function load() {
  if (!validate()) return
  loading.value = true
  error.value = ''
  try {
    const page = await listMyOrders({
      page: query.page,
      size: query.size,
      orderNo: query.orderNo.trim() || undefined,
      status: query.status === '' ? undefined : query.status,
      orderType: query.orderType === '' ? undefined : query.orderType,
      startTime: query.startDate ? isoStart(query.startDate) : undefined,
      endTime: query.endDate ? isoEnd(query.endDate) : undefined,
    })
    records.value = Array.isArray(page.records) ? page.records : []
    total.value = page.total ?? records.value.length
  } catch (reason) {
    records.value = []
    total.value = 0
    error.value = reason.message
    fieldErrors.value = fieldErrorsFrom(reason, ['orderNo', 'status', 'orderType', 'startTime', 'endTime', 'page', 'size'])
  } finally {
    loading.value = false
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

function can(order, action) {
  return Array.isArray(order.allowedActions) && order.allowedActions.includes(action)
}

async function openDetail(order) {
  if (detail.value?.id === order.id) { detail.value = null; return }
  detailLoading.value = true
  try {
    detail.value = await getMyOrder(order.id)
  } catch (reason) {
    error.value = reason.message
  } finally {
    detailLoading.value = false
  }
}

async function pay(order) {
  actionId.value = order.id
  try {
    await payMyOrder(order.id, 'success')
    ElMessage.success('模拟支付成功，等待商家接单')
    await load()
    if (detail.value?.id === order.id) detail.value = await getMyOrder(order.id)
  } catch (reason) {
    error.value = reason.message
    await load()
  } finally {
    actionId.value = null
  }
}

async function cancel(order) {
  let reason
  try {
    const result = await ElMessageBox.prompt('请输入取消原因（1～200个字符）', '取消订单', {
      confirmButtonText: '确认取消',
      cancelButtonText: '保留订单',
      inputPlaceholder: '例如：临时有事，不需要了',
      inputValidator: (value) => {
        const length = Array.from(String(value ?? '').trim()).length
        return (length >= 1 && length <= 200) || '取消原因须为1～200个字符'
      },
    })
    reason = result.value.trim()
  } catch {
    return
  }
  actionId.value = order.id
  try {
    await cancelMyOrder(order.id, reason)
    ElMessage.success('订单已取消，库存已回补')
    await load()
    if (detail.value?.id === order.id) detail.value = await getMyOrder(order.id)
  } catch (reason) {
    error.value = reason.message
    await load()
  } finally {
    actionId.value = null
  }
}

onMounted(load)
watch(createdId, (id) => {
  if (id) {
    error.value = ''
    load()
  }
})
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <div class="shop-header-actions">
        <RouterLink class="shop-quiet-link" to="/">继续选购</RouterLink>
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
        </div>
        <div class="orders-filter-actions">
          <button type="submit" class="primary-button" :disabled="loading">{{ loading ? '查询中…' : '查询' }}</button>
          <button type="button" @click="reset" :disabled="loading">重置</button>
        </div>
      </form>

      <div v-if="error" class="shop-panel shop-error" role="alert">
        <p>{{ error }}</p>
        <button type="button" @click="load">重新加载</button>
      </div>

      <section class="order-list" :aria-busy="loading">
        <article v-for="order in records" :key="order.id" :class="['order-card', { highlighted: order.id === createdId }]">
          <header class="order-card-head">
            <div>
              <p class="order-no">订单号 {{ order.orderNo }}</p>
              <h2>{{ order.merchantName }}</h2>
              <p class="order-meta">{{ order.orderType === 2 ? '到店自提' : '配送' }} · 下单 {{ formatTime(order.createTime) }}</p>
            </div>
            <div class="order-status-block">
              <span :class="['order-status', `status-${order.status}`]">{{ order.statusName }}</span>
              <strong>¥{{ order.totalAmount }}</strong>
            </div>
          </header>
          <p class="order-contact">联系人 {{ order.receiver }} · {{ order.phone }}</p>
          <p v-if="order.status === 0" class="order-deadline">付款截止：{{ formatTime(order.expireTime) }}</p>
          <p v-if="order.cancelTime" class="order-deadline">取消时间：{{ formatTime(order.cancelTime) }}</p>
          <div class="order-actions">
            <button type="button" @click="openDetail(order)" :disabled="detailLoading">
              {{ detail?.id === order.id ? '收起明细' : '查看明细' }}
            </button>
            <button v-if="can(order, 'pay')" type="button" class="primary-button"
              :disabled="actionId === order.id" @click="pay(order)">
              {{ actionId === order.id ? '处理中…' : '模拟支付' }}
            </button>
            <button v-if="can(order, 'cancel')" type="button" class="danger-button"
              :disabled="actionId === order.id" @click="cancel(order)">
              {{ actionId === order.id ? '处理中…' : '取消订单' }}
            </button>
          </div>

          <div v-if="detail?.id === order.id" class="order-detail">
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
          </div>
        </article>

        <p v-if="!records.length" class="shop-empty">
          {{ loading ? '正在加载订单…' : error ? '订单暂时不可用' : '还没有符合条件的订单' }}
        </p>
      </section>

      <AdminPagination :page="query.page" :size="query.size" :total="total" :disabled="loading"
        @page="changePage" @size="changeSize" />
    </main>
  </div>
</template>
