<script setup>
defineProps({ title: { type: String, default: '暂无数据' }, description: { type: String, default: '' } })
</script>

<template><div class="cake-state cake-empty-state" role="status"><span class="cake-state-mark" aria-hidden="true">○</span><p class="cake-state-title">{{ title }}</p><p v-if="description" class="cake-state-description">{{ description }}</p><div v-if="$slots.default" class="cake-state-actions"><slot /></div></div></template>
