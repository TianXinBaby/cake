<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { listCustomers, setCustomerStatus } from '../../api/admin.js'
import { useAdminAccess, useAdminList } from '../../admin/useAdminList.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import AdminPagination from '../../components/admin/AdminPagination.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import StatusConfirm from '../../components/admin/StatusConfirm.vue'
import Card from '../../components/ui/Card.vue'
import StatusTag from '../../components/ui/StatusTag.vue'
import { formatBeijingTime } from '../../utils/presentation.js'

const list = useAdminList(listCustomers)
const { store, handleError } = useAdminAccess()
const { filters, query, records, total, loading, error, fieldErrors } = list
const target = ref(null)
const changing = ref(false)
const statusError = ref('')
const statusErrors = ref({})
const detailId = ref(null)
const detailPanel = ref(null)
const detail = computed(() => records.value.find((user) => user.id === detailId.value && user.role === 'CUSTOMER') ?? null)
let detailOpener
let active = true
onBeforeUnmount(() => { active = false })
function sameSession(token) { return active && store.token === token && store.user?.role === 'ADMIN' && store.user?.status === 1 }

async function openDetail(user, event) {
  if (user.role !== 'CUSTOMER') return
  detailOpener = event.currentTarget
  detailId.value = user.id
  await nextTick()
  detailPanel.value?.focus()
}

async function closeDetail() {
  detailId.value = null
  await nextTick()
  if (detailOpener?.isConnected) detailOpener.focus()
}

function confirmStatus(user) {
  if (changing.value || user.role !== 'CUSTOMER') return
  target.value = { id: user.id, name: user.nickname, status: user.status === 1 ? 0 : 1 }
  statusError.value = ''
  statusErrors.value = {}
}

async function submitStatus() {
  if (changing.value || !target.value) return
  const token = store.token
  changing.value = true
  try {
    await setCustomerStatus(target.value.id, target.value.status)
    if (!sameSession(token)) return
    ElMessage.success(target.value.status === 1 ? '用户账号已启用，请用户重新登录' : '用户账号已停用')
    target.value = null
    await list.load()
  } catch (reason) {
    if (!sameSession(token)) return
    statusError.value = reason.message
    statusErrors.value = fieldErrorsFrom(reason, ['status'])
    await handleError(reason, token)
  } finally { changing.value = false }
}
</script>

<template>
  <section class="management-page">
    <div class="page-heading"><div><span class="eyebrow">平台管理 / 用户</span><h1>用户管理</h1><p>查询顾客账号并管理启用状态</p></div></div>
    <section class="management-card">
      <form class="admin-filters" novalidate @submit.prevent="list.search">
        <div class="filter-keyword"><label for="user-keyword">昵称或手机号</label><input id="user-keyword" v-model="filters.keyword" placeholder="搜索用户昵称或手机号" :aria-invalid="Boolean(fieldErrors.keyword)" aria-describedby="user-keyword-errors"><FieldErrors id="user-keyword-errors" :messages="fieldErrors.keyword" /></div>
        <div><label for="user-status">账号状态</label><select id="user-status" v-model="filters.status"><option value="">全部状态</option><option value="1">启用</option><option value="0">停用</option></select><FieldErrors id="user-status-errors" :messages="fieldErrors.status" /></div>
        <button type="submit" class="primary-button" :disabled="loading">{{ loading ? '查询中…' : '查询' }}</button>
      </form>
      <div v-if="error" class="list-error" role="alert"><span>{{ error }}</span><button type="button" :disabled="loading" @click="list.load">重新加载</button></div>
      <FieldErrors id="user-page-errors" :messages="fieldErrors.page" /><FieldErrors id="user-size-errors" :messages="fieldErrors.size" />
      <div class="table-scroll" role="region" aria-label="顾客列表，可横向滚动" tabindex="0" :aria-busy="loading"><table class="admin-table"><caption class="visually-hidden">顾客账号列表</caption><thead><tr><th scope="col">用户昵称</th><th scope="col">账号手机号</th><th scope="col">联系手机号</th><th scope="col">创建时间（北京时间）</th><th scope="col">账号状态</th><th scope="col">操作</th></tr></thead><tbody>
        <tr v-for="user in records" :key="user.id"><td><strong>{{ user.nickname }}</strong><small>用户 ID：{{ user.id }}</small></td><td>{{ user.username }}</td><td>{{ user.phone }}</td><td>{{ formatBeijingTime(user.createTime) }}</td><td><StatusTag :tone="user.status === 1 ? 'success' : 'neutral'" :label="user.status === 1 ? '启用' : '停用'" /></td><td><div class="row-actions"><button type="button" :disabled="loading || user.role !== 'CUSTOMER'" @click="openDetail(user, $event)">详情</button><button type="button" :disabled="loading || changing || user.role !== 'CUSTOMER'" @click="confirmStatus(user)">{{ user.status === 1 ? '停用' : '启用' }}</button></div></td></tr>
        <tr v-if="!records.length"><td colspan="6" class="empty-state">{{ loading ? '正在加载用户…' : error ? '用户列表暂时不可用' : '暂无符合条件的用户' }}</td></tr>
      </tbody></table></div>
      <AdminPagination :page="query.page" :size="query.size" :total="total" :disabled="loading" @page="list.changePage" @size="list.changeSize" />
    </section>
    <section v-if="detail" ref="detailPanel" class="customer-detail" aria-labelledby="customer-detail-title" tabindex="-1">
      <Card>
        <template #header><div class="detail-heading"><h2 id="customer-detail-title" class="cake-card-title">顾客详情</h2><button type="button" @click="closeDetail">关闭详情</button></div></template>
        <dl class="account-details">
          <div><dt>用户昵称</dt><dd>{{ detail.nickname }}</dd></div><div><dt>用户 ID</dt><dd>{{ detail.id }}</dd></div>
          <div><dt>账号手机号</dt><dd>{{ detail.username }}</dd></div><div><dt>联系手机号</dt><dd>{{ detail.phone }}</dd></div>
          <div><dt>账号类型</dt><dd>顾客</dd></div><div><dt>账号状态</dt><dd><StatusTag :tone="detail.status === 1 ? 'success' : 'neutral'" :label="detail.status === 1 ? '启用' : '停用'" /></dd></div>
          <div><dt>创建时间</dt><dd>{{ formatBeijingTime(detail.createTime) }}</dd></div>
        </dl>
      </Card>
    </section>
    <p class="management-note">仅管理顾客账号。启停后保留历史订单，账号状态变更后原登录凭证失效。</p>
    <StatusConfirm v-if="target" :title="target.status === 1 ? '确认启用用户账号' : '确认停用用户账号'" :description="target.status === 1 ? `启用“${target.name}”后，用户须重新登录。` : `停用“${target.name}”后，用户无法访问需要登录的服务；历史订单保留。`" :busy="changing" :error="statusError" :field-errors="statusErrors" @cancel="target = null" @confirm="submitStatus" />
  </section>
</template>

<style scoped>
.customer-detail { margin-top: var(--cake-space-5); min-width: 0; }
.detail-heading { display: flex; align-items: center; justify-content: space-between; gap: var(--cake-space-3); }
.account-details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--cake-space-5); margin: 0; }
.account-details > div { min-width: 0; }
.account-details dt { color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); }
.account-details dd { margin: var(--cake-space-2) 0 0; line-height: var(--cake-line-height); overflow-wrap: anywhere; }
@media (max-width: 600px) {
  .account-details { grid-template-columns: minmax(0, 1fr); }
  .row-actions button { min-height: 44px; }
}
</style>
