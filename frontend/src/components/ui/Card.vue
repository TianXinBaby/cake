<script setup>
import { ElCard } from 'element-plus'
defineProps({ title: { type: String, default: '' }, shadow: { type: String, default: 'never' } })
</script>

<template>
  <ElCard class="cake-card" :shadow="shadow">
    <template v-if="title || $slots.header" #header><slot name="header"><h2 class="cake-card-title">{{ title }}</h2></slot></template>
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </ElCard>
</template>
