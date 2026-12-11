<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { listMerchants } from '../../api/admin.js'
import { useAuthStore } from '../../stores/auth.js'
import Input from '../ui/Input.vue'
import Select from '../ui/Select.vue'
import Button from '../ui/Button.vue'
import AdminPagination from './AdminPagination.vue'

const props = defineProps({ modelValue: { type: String, default: '' }, label: { type: String, default: '商家范围' }, id: { type: String, default: '' }, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const store = useAuthStore()
const keyword = ref(''), appliedKeyword = ref(''), page = ref(1), total = ref(0)
const records = ref([]), loading = ref(false), error = ref('')
const selected = ref(null)
const size = ref(10)
const requestedPage = ref(1)
let version = 0
const options = computed(() => {
  const rows = [...records.value]
  if (selected.value && !rows.some(row => String(row.id) === String(selected.value.id))) rows.unshift(selected.value)
  return [{ value: '', label: '全平台' }, ...rows.map(row => ({ value: String(row.id), label: `${row.name}${row.status === 0 ? '（已停用）' : ''}` }))]
})
const authorized = () => store.isAuthenticated && store.user?.role === 'ADMIN' && store.user?.status === 1
async function load(nextPage = 1) {
  const request = ++version, token = store.token
  if (!authorized()) { records.value = []; total.value = 0; loading.value = false; return }
  requestedPage.value = nextPage
  loading.value = true; error.value = ''
  try {
    const result = await listMerchants({ page: nextPage, size: size.value, keyword: appliedKeyword.value })
    if (request !== version || store.token !== token || !authorized()) return
    records.value = result.records; total.value = result.total; page.value = result.page
    const match = records.value.find(row => String(row.id) === props.modelValue)
    if (match) selected.value = match
  } catch {
    if (request === version && store.token === token && authorized()) error.value = '商家选项加载失败，请重试。'
  } finally { if (request === version) loading.value = false }
}
function search() { appliedKeyword.value = keyword.value.trim(); load(1) }
function changeSize(value) { size.value = value; load(1) }
function choose(value) {
  selected.value = records.value.find(row => String(row.id) === value) || (value ? selected.value : null)
  emit('update:modelValue', value)
}
watch(() => [store.token, store.user?.role, store.user?.status], () => {
  version++; loading.value = false; records.value = []; total.value = 0; selected.value = null; error.value = ''
})
onMounted(() => load())
onBeforeUnmount(() => { version++ })
</script>

<template>
  <section class="admin-merchant-filter" aria-label="商家范围选择" :aria-busy="loading">
    <div class="merchant-search">
      <Input v-model="keyword" label="查找商家" placeholder="输入店铺名称" :disabled="disabled || loading" @keydown.enter.prevent="search" />
      <Button type="button" :disabled="disabled || loading" @click="search">查找商家</Button>
      <Select :id="id" :model-value="modelValue" :label="label" :options="options" :disabled="disabled || loading" @update:model-value="choose" />
      <Button v-if="modelValue" :disabled="disabled" @click="choose('')">返回全平台</Button>
    </div>
    <p v-if="loading" role="status">正在加载商家选项…</p>
    <p v-if="error" role="alert">{{ error }} <Button :disabled="disabled || loading" @click="load(requestedPage)">重试商家选项</Button></p>
    <p v-else-if="!loading && !records.length">没有符合条件的商家，可继续查看全平台。</p>
    <AdminPagination :page="page" :size="size" :total="total" :disabled="disabled || loading" @page="load" @size="changeSize" />
  </section>
</template>

<style scoped>
.admin-merchant-filter { min-width: 0; padding: var(--cake-space-4); background: var(--cake-color-surface-soft); border: 1px solid var(--cake-color-border); border-radius: var(--cake-radius-md); }
.merchant-search { display: flex; flex-wrap: wrap; align-items: end; gap: var(--cake-space-3); }
.merchant-search :deep(.cake-field) { flex: 1 1 200px; min-width: 0; }
.admin-merchant-filter p { margin: var(--cake-space-2) 0; }
</style>
