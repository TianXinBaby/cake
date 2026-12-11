<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import RoleLayout from './RoleLayout.vue'

const store = useAuthStore()
const route = useRoute()
const router = useRouter()
const invalidated = ref(false)
const identity = () => [store.token, store.user?.id, store.user?.merchantId, store.user?.role, store.user?.status]
const enteredIdentity = identity()

// 登录凭据或经营归属变化后卸载旧页面；不清除后来登录的新会话。
watch(identity, (current) => {
  if (invalidated.value || current.every((value, index) => value === enteredIdentity[index])) return
  invalidated.value = true
  router.replace({ path: '/login', query: { redirect: route.fullPath } })
}, { flush: 'sync' })

const navigation = [
  { to: '/merchant/products', label: '商品管理' },
  { to: '/merchant/categories', label: '分类管理' },
  { to: '/merchant/orders', label: '订单管理' },
  { to: '/merchant/dashboard', label: '数据统计' },
]
</script>

<template>
  <RoleLayout role="merchant" label="商家中心" caption="本店经营" navigation-label="商家导航" :navigation="navigation">
    <template v-if="!invalidated"><slot><RouterView /></slot></template>
    <p v-else class="management-note" role="status">登录状态已变化，请重新进入商家中心。</p>
  </RoleLayout>
</template>
