<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getShopMerchant, listShopCategories, listShopProducts } from '../../api/catalog.js'
import PageHeader from '../../layouts/PageHeader.vue'
import MerchantCard from '../../components/business/MerchantCard.vue'
import ProductSummary from '../../components/business/ProductSummary.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import ErrorState from '../../components/ui/ErrorState.vue'

const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const merchant = ref(null)
const categories = ref([])
const products = ref([])
const loading = ref(false)
const error = ref(null)
const catalogError = ref(null)
let request = 0
const unavailable = computed(() => error.value?.code === 40404 || error.value?.status === 404)

async function load() {
  const current = ++request
  const merchantId = id.value
  merchant.value = null
  categories.value = []
  products.value = []
  error.value = null
  catalogError.value = null
  loading.value = true
  if (!/^[1-9][0-9]{0,19}$/.test(merchantId)) {
    error.value = { status: 400, message: '店铺编号格式不正确，请从商家列表重新进入。' }
    loading.value = false
    return
  }
  try {
    const shop = await getShopMerchant(merchantId)
    if (current !== request) return
    merchant.value = shop
    const results = await Promise.allSettled([
      listShopCategories(merchantId),
      listShopProducts({ merchantId, page: 1, size: 10 }),
    ])
    if (current !== request) return
    const rejected = results.find((result) => result.status === 'rejected')
    if (rejected?.reason?.code === 40404) {
      error.value = rejected.reason
      merchant.value = null
      return
    }
    if (results[0].status === 'fulfilled') categories.value = (Array.isArray(results[0].value) ? results[0].value : [])
      .filter((category) => String(category.merchantId) === merchantId && category.status === 1)
    if (results[1].status === 'fulfilled') products.value = (Array.isArray(results[1].value.records) ? results[1].value.records : [])
      .filter((product) => String(product.merchantId) === merchantId)
    catalogError.value = rejected?.reason || null
  } catch (reason) {
    if (current !== request) return
    error.value = reason
    merchant.value = null
  } finally {
    if (current === request) loading.value = false
  }
}
watch(id, load, { immediate: true })
onBeforeUnmount(() => { request++ })
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <RouterLink class="shop-quiet-link" to="/merchants">返回商家列表</RouterLink>
    </header>
    <main class="shop-main">
      <PageHeader :title="merchant?.name || (unavailable ? '店铺不存在或已停用' : '店铺详情')" description="了解店铺信息，浏览本店蛋糕与分类。" />
      <LoadingState v-if="loading" label="正在加载店铺…" />
      <template v-if="error">
        <p v-if="error.status === 400" role="alert">{{ error.message }}</p>
        <ErrorState :error="error" :retryable="!unavailable && error.status !== 400" @retry="load">
          <RouterLink class="shop-link-button" to="/merchants">返回商家列表</RouterLink>
        </ErrorState>
      </template>
      <template v-else-if="merchant">
        <MerchantCard :merchant="merchant">
          <template #actions><RouterLink class="shop-link-button" :to="`/shop/${encodeURIComponent(id)}`">进入本店商品</RouterLink></template>
        </MerchantCard>
        <section class="merchant-preview" aria-label="本店商品预览">
          <h2>本店蛋糕</h2>
          <p v-if="categories.length" class="shop-meta">商品分类：{{ categories.map((category) => category.name).join(' · ') }}</p>
          <ErrorState v-if="catalogError" :error="catalogError" retryable @retry="load" />
          <EmptyState v-else-if="!loading && !products.length" title="本店暂无在售商品" description="店铺资料仍可查看，欢迎稍后再来。" />
          <div v-else class="merchant-product-grid">
            <RouterLink v-for="product in products" :key="product.id" class="merchant-product-link" :to="`/shop/products/${encodeURIComponent(product.id)}`"><ProductSummary :product="product" /></RouterLink>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.merchant-preview { margin-top: var(--cake-space-7); }
.merchant-product-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: var(--cake-space-5); margin-top: var(--cake-space-4); }
.merchant-product-link { min-width: 0; display: block; padding: var(--cake-space-4); border: 1px solid var(--cake-color-border-soft); border-radius: var(--cake-radius-lg); color: inherit; background: var(--cake-color-surface); text-decoration: none; }
.merchant-product-link:focus-visible { outline: 3px solid var(--cake-color-focus); outline-offset: 3px; }
</style>
