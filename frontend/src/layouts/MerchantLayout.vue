<script setup>
import RoleLayout from './RoleLayout.vue'

const navigation = [
  { to: '/merchant/products', label: '商品管理' },
  { to: '/merchant/categories', label: '分类管理' },
  { to: '/merchant/orders', label: '订单管理' },
]
</script>

<template>
  <RoleLayout role="merchant" label="商家中心" caption="本店经营" navigation-label="商家导航" :navigation="navigation">
    <slot><RouterView /></slot>
  </RoleLayout>
</template>
