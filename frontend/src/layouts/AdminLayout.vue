<script setup>
import RoleLayout from './RoleLayout.vue'

const navigation = [
  { to: '/admin/merchants', label: '商家管理' },
  { to: '/admin/users', label: '用户管理' },
]
</script>

<template>
  <RoleLayout role="admin" label="平台管理" caption="平台管理" navigation-label="平台管理导航" :navigation="navigation">
    <slot><RouterView /></slot>
  </RoleLayout>
</template>
