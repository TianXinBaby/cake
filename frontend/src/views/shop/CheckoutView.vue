<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createOrder } from '../../api/orders.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import { useAuthStore } from '../../stores/auth.js'
import { useCartStore } from '../../stores/cart.js'

const router = useRouter()
const auth = useAuthStore()
const cart = useCartStore()
const form = reactive({ orderType: 1, receiver: '', phone: '', address: '', remark: '' })
const fieldErrors = ref({})
const error = ref('')
const submitting = ref(false)
const requestId = ref(newRequestId())
let lastSignature = ''
let active = true
onBeforeUnmount(() => { active = false })

const delivery = computed(() => Number(form.orderType) === 1)
const total = computed(() => cart.totalAmount)

function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16)
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16)
  })
}

function signature() {
  return JSON.stringify({
    merchantId: cart.merchantId,
    items: cart.items.map((item) => [item.productId, item.quantity]),
    orderType: Number(form.orderType),
    receiver: form.receiver.trim(),
    phone: form.phone.trim(),
    address: delivery.value ? form.address.trim() : null,
    remark: form.remark.trim(),
  })
}

function validate() {
  const errors = {}
  if (!cart.hasItems) error.value = '选购内容为空，请从店铺重新选择商品。'
  if (!/^\d+$/.test(String(cart.merchantId)) || cart.items.some((item) => item.merchantId !== cart.merchantId)) {
    errors.items = ['选购内容包含不同店铺，请返回店铺重新选购']
  }
  if (cart.items.length > 20 || cart.items.some((item) => !Number.isInteger(item.quantity)
    || item.quantity < 1 || item.quantity > Math.min(99, item.stock))) errors.items = ['商品数量或库存无效，请重新选购']
  if (![1, 2].includes(Number(form.orderType))) errors.orderType = ['请选择配送或到店自提']
  const length = (value) => Array.from(value.trim()).length
  if (length(form.receiver) < 1 || length(form.receiver) > 30) errors.receiver = ['联系人须为1～30个字符']
  if (!/^1[3-9]\d{9}$/.test(form.phone.trim())) errors.phone = ['请输入有效的大陆手机号']
  if (delivery.value && (length(form.address) < 1 || length(form.address) > 120)) {
    errors.address = ['配送地址须为1～120个字符']
  }
  if (length(form.remark) > 200) errors.remark = ['备注不能超过200个字符']
  fieldErrors.value = errors
  return Object.keys(errors).length === 0 && cart.hasItems
}

async function submit() {
  if (submitting.value) return
  error.value = ''
  if (!validate()) return
  const current = signature()
  if (current !== lastSignature) {
    requestId.value = cart.checkoutAttempt?.signature === current ? cart.checkoutAttempt.requestId : newRequestId()
    lastSignature = current
    cart.checkoutAttempt = { signature: current, requestId: requestId.value }
  }
  submitting.value = true
  const token = auth.token
  try {
    const order = await createOrder({
      requestId: requestId.value,
      merchantId: cart.merchantId,
      items: cart.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
      orderType: Number(form.orderType),
      receiver: form.receiver.trim(),
      phone: form.phone.trim(),
      address: delivery.value ? form.address.trim() : null,
      remark: form.remark.trim() || null,
    })
    if (!active || auth.token !== token || signature() !== current) return
    cart.clear()
    ElMessage.success('订单已提交，请完成模拟支付')
    await router.replace({ path: '/orders/mine', query: { created: order.id } })
  } catch (reason) {
    if (!active || auth.token !== token) return
    error.value = reason.message
    fieldErrors.value = fieldErrorsFrom(reason, ['receiver', 'phone', 'address', 'remark', 'items', 'orderType'])
    if (reason.code === 40907) {
      requestId.value = newRequestId()
      lastSignature = ''
      cart.checkoutAttempt = null
    }
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  form.receiver = auth.user?.nickname || ''
  form.phone = auth.user?.phone || ''
})
</script>

<template>
  <div class="shop-shell">
    <header class="shop-header">
      <div class="shop-brand"><span class="brand-mark" aria-hidden="true">糕</span><strong>蛋糕店订单管理系统</strong></div>
      <div class="shop-header-actions">
        <RouterLink class="shop-quiet-link" to="/orders/mine">我的订单</RouterLink>
        <span class="shop-tag">确认订单</span>
      </div>
    </header>

    <main class="shop-main">
      <section v-if="!cart.hasItems" class="shop-panel shop-empty">
        <h1>还没有选购商品</h1>
        <p>请先选择店铺和商品，再进入确认订单页。</p>
        <RouterLink class="shop-link-button" to="/merchants">返回商家列表</RouterLink>
      </section>

      <template v-else>
        <div class="checkout-heading">
          <div>
            <p class="shop-eyebrow">确认订单</p>
            <h1>{{ cart.merchantName || `店铺 ${cart.merchantId}` }}</h1>
            <p class="shop-meta">共 {{ cart.count }} 件商品，金额以后端下单结果为准。</p>
          </div>
          <RouterLink class="shop-quiet-link" :to="`/shop/${encodeURIComponent(cart.merchantId)}`">继续选购</RouterLink>
        </div>

        <div class="checkout-grid">
          <section class="checkout-card" aria-labelledby="checkout-items-title">
            <h2 id="checkout-items-title">商品明细</h2>
            <FieldErrors id="checkout-items-errors" :messages="fieldErrors.items" />
            <fieldset :disabled="submitting" style="border:0;padding:0;min-width:0">
            <div v-for="item in cart.items" :key="item.productId" class="checkout-item">
              <div>
                <strong>{{ item.name }}</strong>
                <p>{{ item.spec }} · ¥{{ item.price }}</p>
              </div>
              <div class="checkout-quantity">
                <button type="button" aria-label="减少数量" @click="cart.setQuantity(item.productId, item.quantity - 1)">−</button>
                <span>{{ item.quantity }}</span>
                <button type="button" aria-label="增加数量" @click="cart.setQuantity(item.productId, item.quantity + 1)">+</button>
              </div>
              <button type="button" class="checkout-remove" @click="cart.remove(item.productId)">移除</button>
            </div>
            <p class="checkout-total">合计 <strong>¥{{ total }}</strong></p>
            </fieldset>
          </section>

          <form class="checkout-card" novalidate @submit.prevent="submit">
            <fieldset :disabled="submitting" style="border:0;padding:0;min-width:0">
            <h2>履约与联系信息</h2>
            <fieldset class="checkout-type">
              <legend>履约方式</legend>
              <label><input v-model.number="form.orderType" type="radio" :value="1"> 配送</label>
              <label><input v-model.number="form.orderType" type="radio" :value="2"> 到店自提</label>
            </fieldset>
            <FieldErrors id="checkout-type-errors" :messages="fieldErrors.orderType" />

            <div class="checkout-field">
              <label for="checkout-receiver">联系人<span class="required-mark"> *</span></label>
              <input id="checkout-receiver" v-model="form.receiver" maxlength="30"
                :aria-invalid="Boolean(fieldErrors.receiver)" aria-describedby="checkout-receiver-errors">
              <FieldErrors id="checkout-receiver-errors" :messages="fieldErrors.receiver" />
            </div>
            <div class="checkout-field">
              <label for="checkout-phone">联系电话<span class="required-mark"> *</span></label>
              <input id="checkout-phone" v-model="form.phone" maxlength="20" type="tel"
                :aria-invalid="Boolean(fieldErrors.phone)" aria-describedby="checkout-phone-errors">
              <FieldErrors id="checkout-phone-errors" :messages="fieldErrors.phone" />
            </div>
            <div v-if="delivery" class="checkout-field">
              <label for="checkout-address">配送地址<span class="required-mark"> *</span></label>
              <input id="checkout-address" v-model="form.address" maxlength="120"
                :aria-invalid="Boolean(fieldErrors.address)" aria-describedby="checkout-address-errors">
              <FieldErrors id="checkout-address-errors" :messages="fieldErrors.address" />
            </div>
            <div class="checkout-field">
              <label for="checkout-remark">备注</label>
              <textarea id="checkout-remark" v-model="form.remark" maxlength="200" rows="3"
                placeholder="口味、送达时间等，可留空"></textarea>
              <FieldErrors id="checkout-remark-errors" :messages="fieldErrors.remark" />
            </div>

            <p v-if="error" class="operation-error" role="alert">{{ error }}</p>
            <p class="shop-note">提交后 30 分钟内可模拟支付；超时或店铺停用会取消订单并回补库存。</p>
            <button type="submit" class="primary-button checkout-submit" :disabled="submitting">
              {{ submitting ? '正在提交…' : `提交订单 · ¥${total}` }}
            </button>
            </fieldset>
          </form>
        </div>
      </template>
    </main>
  </div>
</template>
