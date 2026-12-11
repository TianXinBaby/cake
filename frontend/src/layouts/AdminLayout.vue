<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import RoleLayout from './RoleLayout.vue'

const store = useAuthStore(), route = useRoute(), router = useRouter()
const invalidated = ref(false)
const identity = () => [store.token, store.user?.id, store.user?.role, store.user?.status]
const enteredIdentity = identity()
watch(identity, current => {
  if (invalidated.value || current.every((value, index) => value === enteredIdentity[index])) return
  invalidated.value = true
  router.replace({ path: '/login', query: { redirect: route.fullPath } })
}, { flush: 'sync' })

const navigation = [
  { to: '/admin/merchants', label: '商家管理' },
  { to: '/admin/users', label: '用户管理' },
  { to: '/admin/orders', label: '平台订单' },
  { to: '/admin/dashboard', label: '平台统计' },
]
</script>

<template>
  <RoleLayout role="admin" label="平台管理" caption="平台管理" navigation-label="平台管理导航" :navigation="navigation">
    <template v-if="!invalidated"><slot><RouterView /></slot></template>
    <p v-else role="status">登录状态已变化，请重新进入平台管理。</p>
  </RoleLayout>
</template>
