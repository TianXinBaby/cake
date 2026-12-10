<script setup>
import RoleLayout from './RoleLayout.vue'
import { useAuthStore } from '../stores/auth.js'
import { useSignOut } from '../composables/useSignOut.js'

defineProps({
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
  // 已交付 shop 页面自带 header/main，嵌入时只补公共会话入口。
  embedded: Boolean,
})

// 只列已存在的路由；店铺入口依赖实际 merchantId，由业务页面提供。
const navigation = [{ to: '/merchants', label: '商家列表' }, { to: '/orders/mine', label: '我的订单' }, { to: '/profile', label: '个人中心' }]
const store = useAuthStore()
const { leaving, signOutError, signOut } = useSignOut()
</script>

<template>
  <div v-if="embedded" class="customer-page-frame customer-shell">
    <div class="cake-customer-session" aria-label="顾客会话">
      <template v-if="store.isAuthenticated">
        <span class="cake-session-name">{{ store.user?.nickname || store.user?.username }}</span>
        <RouterLink to="/merchants">商家列表</RouterLink>
        <RouterLink to="/profile">个人中心</RouterLink>
        <button type="button" :disabled="leaving" :aria-busy="leaving" @click="signOut">{{ leaving ? '正在退出…' : '退出登录' }}</button>
      </template>
      <template v-else><RouterLink to="/merchants">商家列表</RouterLink><RouterLink class="cake-login-link" to="/login">账号登录</RouterLink></template>
    </div>
    <p v-if="signOutError" class="cake-signout-error" role="alert">{{ signOutError }}</p>
    <slot><RouterView /></slot>
  </div>
  <RoleLayout
    v-else
    role="customer"
    label="顾客中心"
    caption="我的服务"
    navigation-label="顾客导航"
    :navigation="navigation"
    :title="title"
    :description="description"
    :eyebrow="eyebrow"
  >
    <template v-if="$slots['heading-actions']" #heading-actions><slot name="heading-actions" /></template>
    <slot><RouterView /></slot>
  </RoleLayout>
</template>
