<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { listShopMerchants } from '../../api/catalog.js'
import { fieldErrorsFrom, keywordError } from '../../catalog/validation.js'
import PageHeader from '../../layouts/PageHeader.vue'
import MerchantCard from '../../components/business/MerchantCard.vue'
import Button from '../../components/ui/Button.vue'
import Form from '../../components/ui/Form.vue'
import Input from '../../components/ui/Input.vue'
import Pagination from '../../components/ui/Pagination.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import ErrorState from '../../components/ui/ErrorState.vue'

const query = reactive({ page: 1, size: 10, keyword: '' })
const keyword = ref('')
const records = ref([])
const total = ref(0)
const loading = ref(false)
const error = ref(null)
const fieldErrors = ref({})
let request = 0

async function load() {
  const current = ++request
  loading.value = true
  error.value = null
  fieldErrors.value = {}
  records.value = []
  try {
    const page = await listShopMerchants({ ...query })
    if (current !== request) return
    // API-33 is the public, enabled-shop endpoint; never use the admin list here.
    records.value = (Array.isArray(page.records) ? page.records : []).filter((shop) => shop.status === 1)
    total.value = page.total ?? records.value.length
  } catch (reason) {
    if (current !== request) return
    error.value = reason
    total.value = 0
    fieldErrors.value = fieldErrorsFrom(reason, ['keyword', 'page', 'size'])
  } finally {
    if (current === request) loading.value = false
  }
}
function search() {
  const message = keywordError(keyword.value)
  if (message) { fieldErrors.value = { keyword: [message] }; return }
  query.keyword = keyword.value.trim()
  query.page = 1
  load()
}
function changePage(page) { query.page = page; load() }
function changeSize(size) { query.size = size; query.page = 1; load() }
onMounted(load)
onBeforeUnmount(() => { request++ })
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <RouterLink class="shop-quiet-link" to="/orders/mine">我的订单</RouterLink>
    </header>
    <main class="shop-main">
      <PageHeader title="选择心仪的蛋糕店" description="查看店铺介绍，再进入本店挑选蛋糕。每笔订单仅限一家商家。" eyebrow="商家列表" />
      <Form label="搜索店铺" :field-errors="fieldErrors" class="merchant-search" @submit="search">
        <Input id="merchant-keyword" v-model="keyword" name="keyword" label="店铺名称" maxlength="60" placeholder="搜索店铺名称" />
        <Button type="submit" variant="primary" :loading="loading" loading-label="查询中…">搜索</Button>
      </Form>
      <LoadingState v-if="loading" label="正在加载店铺…" />
      <ErrorState v-else-if="error" :error="error" retryable @retry="load" />
      <EmptyState v-else-if="!records.length" title="暂无符合条件的店铺" description="试试其他店铺名称，或稍后再来看看。" />
      <section v-else class="merchant-list-grid" aria-label="可选店铺">
        <MerchantCard v-for="merchant in records" :key="merchant.id" :merchant="merchant">
          <template #actions><RouterLink class="shop-link-button" :to="`/merchants/${encodeURIComponent(merchant.id)}`" :aria-label="`查看${merchant.name}的店铺详情`">查看店铺</RouterLink></template>
        </MerchantCard>
      </section>
      <Pagination :page="query.page" :size="query.size" :total="total" :disabled="loading" label="商家列表分页" @page="changePage" @size="changeSize" />
    </main>
  </div>
</template>

<style scoped>
.merchant-search { display: flex; align-items: flex-end; gap: var(--cake-space-4); margin: var(--cake-space-6) 0; }
.merchant-search :deep(.cake-field) { flex: 1; max-width: 480px; margin-bottom: 0; min-width: 0; }
.merchant-list-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: var(--cake-space-5); margin-bottom: var(--cake-space-6); }
@media (max-width: 600px) { .merchant-search { flex-direction: column; align-items: stretch; } .merchant-search :deep(.cake-field) { max-width: none; } }
</style>
