<script setup>
import { nextTick, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { useSignOut } from '../composables/useSignOut.js'
import PageHeader from './PageHeader.vue'

defineProps({
  role: { type: String, required: true, validator: (value) => ['admin', 'merchant', 'customer'].includes(value) },
  label: { type: String, required: true },
  navigationLabel: { type: String, required: true },
  navigation: { type: Array, required: true },
  caption: { type: String, default: '' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
})

const store = useAuthStore()
const route = useRoute()
const { leaving, signOutError, signOut } = useSignOut()
const navigationOpen = ref(false)
const navigationToggle = ref(null)
const mainContent = ref(null)
const instanceId = useId()
const navigationId = `cake-navigation-${instanceId}`
const contentId = `cake-main-${instanceId}`
function closeNavigation(returnFocus = false) {
  navigationOpen.value = false
  if (returnFocus) navigationToggle.value?.focus()
}
watch(() => route.fullPath, async () => {
  const wasOpen = navigationOpen.value
  closeNavigation()
  if (wasOpen) {
    await nextTick()
    mainContent.value?.focus()
  }
})
</script>

<template>
  <div class="admin-shell cake-role-shell" :class="`${role}-shell`">
    <a class="cake-skip-link" :href="`#${contentId}`">跳转到页面内容</a>
    <header class="admin-header">
      <div class="cake-layout-brand">
        <span class="brand-mark" aria-hidden="true">糕</span>
        <strong>蛋糕店订单管理系统</strong>
        <span class="admin-badge">{{ label }}</span>
      </div>
      <div class="admin-session">
        <button
          type="button"
          class="cake-nav-toggle"
          ref="navigationToggle"
          :aria-controls="navigationId"
          :aria-expanded="navigationOpen"
          @click="navigationOpen = !navigationOpen"
        >{{ navigationOpen ? '收起导航' : '展开导航' }}</button>
        <template v-if="store.isAuthenticated">
          <span class="cake-session-name">{{ store.user?.nickname || store.user?.username }}</span>
          <RouterLink to="/profile">个人中心</RouterLink>
          <button type="button" :disabled="leaving" :aria-busy="leaving" @click="signOut">{{ leaving ? '正在退出…' : '退出登录' }}</button>
        </template>
        <RouterLink v-else class="cake-login-link" to="/login">账号登录</RouterLink>
      </div>
    </header>
    <p v-if="signOutError" class="cake-signout-error" role="alert">{{ signOutError }}</p>
    <div class="admin-workspace">
      <aside :id="navigationId" class="admin-sidebar" :class="{ 'is-open': navigationOpen }" @keydown.esc="closeNavigation(true)">
        <span v-if="caption" class="nav-caption">{{ caption }}</span>
        <nav :aria-label="navigationLabel">
          <RouterLink v-for="item in navigation" :key="item.to" :to="item.to">{{ item.label }}</RouterLink>
        </nav>
        <slot name="sidebar" />
      </aside>
      <main :id="contentId" ref="mainContent" class="admin-main" tabindex="-1">
        <PageHeader v-if="title" :title="title" :description="description" :eyebrow="eyebrow">
          <template v-if="$slots['heading-actions']" #actions><slot name="heading-actions" /></template>
        </PageHeader>
        <div class="cake-layout-content"><slot><RouterView /></slot></div>
      </main>
    </div>
  </div>
</template>
