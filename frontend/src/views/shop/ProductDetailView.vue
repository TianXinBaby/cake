<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getShopProduct } from '../../api/catalog.js'
import ProductImage from '../../components/catalog/ProductImage.vue'
import { useCartStore } from '../../stores/cart.js'
import { useAuthStore } from '../../stores/auth.js'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import LoadingState from '../../components/ui/LoadingState.vue'

const route = useRoute()
const router = useRouter()
const cart = useCartStore()
const auth = useAuthStore()
const id = computed(() => String(route.params.id ?? ''))
const product = ref(null)
const loading = ref(false)
const error = ref('')
const errorCode = ref(null)
const quantity = ref(1)
const selecting = ref(false)
const confirmSelection = ref(null)
let request = 0

const soldOut = computed(() => product.value?.stock === 0)
const forbiddenSelection = computed(() => auth.isAuthenticated && (auth.user?.role !== 'CUSTOMER' || auth.user?.status !== 1))
const maxQuantity = computed(() => Math.min(99, Number(product.value?.stock) || 0))
const quantityError = computed(() => !Number.isInteger(quantity.value) || quantity.value < 1 || quantity.value > maxQuantity.value
  ? `购买数量须为1至${maxQuantity.value}的整数。` : '')
const missing = computed(() => errorCode.value === 40401)
const unavailable = computed(() => errorCode.value === 40404)
const errorTitle = computed(() => unavailable.value ? '店铺不存在或已停用'
  : missing.value ? '商品不存在或已下架' : '暂时无法展示商品')

async function load() {
  const current = ++request
  const selectedId = id.value
  product.value = null
  confirmSelection.value = null
  if (!/^[1-9][0-9]{0,19}$/.test(id.value)) {
    error.value = '商品编号格式不正确，请从店铺商品页重新进入。'
    errorCode.value = 400
    product.value = null
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  errorCode.value = null
  try {
    const result = await getShopProduct(selectedId)
    if (current !== request) return
    product.value = result
  } catch (reason) {
    if (current !== request) return
    product.value = null
    error.value = reason.message
    errorCode.value = reason.code ?? reason.status ?? null
  } finally {
    if (current === request) loading.value = false
  }
}

onMounted(load)
watch(id, () => { quantity.value = 1; load() })
onBeforeUnmount(() => { request++ })

async function addToCart() {
  if (!product.value || soldOut.value || forbiddenSelection.value || quantityError.value || selecting.value || confirmSelection.value) return
  if (cart.hasItems && cart.merchantId !== String(product.value.merchantId)) {
    confirmSelection.value = { product: product.value, quantity: quantity.value }
    return
  }
  await select(product.value, quantity.value)
}
async function select(selectedProduct, selectedQuantity) {
  if (selecting.value) return
  selecting.value = true
  try {
    if (cart.add(selectedProduct, selectedQuantity)) {
      ElMessage.success('已加入选购')
      await router.push('/checkout')
    }
  } finally { selecting.value = false }
}
async function confirmSwitch() {
  const selection = confirmSelection.value
  if (!selection || selection.product !== product.value || selecting.value || forbiddenSelection.value) return
  confirmSelection.value = null
  cart.clear()
  await select(selection.product, selection.quantity)
}
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <div class="shop-header-actions">
        <RouterLink class="shop-quiet-link" to="/merchants">商家列表</RouterLink>
        <RouterLink class="shop-quiet-link" to="/orders/mine">我的订单</RouterLink>
        <span class="shop-tag">商品详情</span>
      </div>
    </header>

    <main class="shop-main">
      <LoadingState v-if="loading && !product" label="正在加载商品…" />

      <section v-else-if="error" class="shop-panel shop-error" role="alert">
        <h1>{{ errorTitle }}</h1>
        <p>{{ error }}</p>
        <div class="shop-actions">
          <button type="button" class="primary-button" @click="router.back()">返回上一页</button>
          <RouterLink class="shop-link-button" to="/merchants">返回商家列表</RouterLink>
          <button v-if="!missing && !unavailable && errorCode !== 400" type="button" :disabled="loading" @click="load">重新加载</button>
        </div>
      </section>

      <template v-else-if="product">
        <nav class="shop-breadcrumb" aria-label="位置">
          <RouterLink :to="`/shop/${encodeURIComponent(product.merchantId)}`">{{ product.merchantName }}</RouterLink>
          <span aria-hidden="true">/</span>
          <span>{{ product.name }}</span>
        </nav>

        <section class="product-detail">
          <ProductImage :src="product.image" :alt="`${product.name} ${product.spec}`" ratio="1 / 1" />
          <div class="product-detail-body">
            <span class="product-category">{{ product.categoryName }}</span>
            <h1>{{ product.name }}</h1>
            <p class="product-detail-spec">规格：{{ product.spec }}</p>
            <p class="product-detail-price">¥{{ product.price }}</p>
            <p :class="['product-stock', { soldout: soldOut }]">
              {{ soldOut ? '已售罄，暂不可下单' : `库存 ${product.stock} 件` }}
            </p>
            <p class="product-detail-shop">
              所属商家：<RouterLink :to="`/shop/${encodeURIComponent(product.merchantId)}`">{{ product.merchantName }}</RouterLink>
            </p>
            <p v-if="product.description" class="product-detail-description">{{ product.description }}</p>
            <p v-else class="product-detail-description muted">该商品暂无详细介绍。</p>
            <div v-if="!soldOut" class="product-quantity">
              <label for="product-quantity">购买数量</label>
              <input id="product-quantity" v-model.number="quantity" type="number" min="1" :max="maxQuantity" step="1" :aria-invalid="Boolean(quantityError)" aria-describedby="product-quantity-errors" :disabled="selecting || Boolean(confirmSelection)">
              <span>最多 {{ maxQuantity }} 件</span>
            </div>
            <p v-if="!soldOut && quantityError" id="product-quantity-errors" class="field-errors" role="alert">{{ quantityError }}</p>
            <div class="product-detail-actions">
              <button type="button" class="primary-button" :disabled="soldOut || forbiddenSelection || Boolean(quantityError) || selecting || Boolean(confirmSelection)" @click="addToCart">
                {{ soldOut ? '已售罄，无法下单' : forbiddenSelection ? '仅顾客账号可下单' : '去确认订单' }}
              </button>
              <RouterLink class="shop-link-button" :to="`/shop/${encodeURIComponent(product.merchantId)}`">返回本店商品</RouterLink>
            </div>
            <p class="shop-note">金额、库存与可下单状态均由服务器返回，页面展示不作为下单依据。</p>
          </div>
        </section>
      </template>
    </main>
    <ConfirmDialog v-if="confirmSelection" title="切换店铺" description="切换店铺会清空当前选购，是否继续？" confirm-label="清空并继续" :busy="selecting" @confirm="confirmSwitch" @cancel="confirmSelection = null" />
  </div>
</template>
