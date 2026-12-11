<script setup>
import Card from '../ui/Card.vue'
defineProps({ merchant: { type: Object, required: true } })
</script>

<template>
  <Card class="cake-merchant-card">
    <h3>{{ merchant.name || '未命名店铺' }}</h3><p v-if="merchant.description">{{ merchant.description }}</p>
    <dl><div><dt>联系电话</dt><dd>{{ merchant.phone || '—' }}</dd></div><div><dt>店铺地址</dt><dd>{{ merchant.address || '—' }}</dd></div></dl>
    <slot name="actions" />
  </Card>
</template>
