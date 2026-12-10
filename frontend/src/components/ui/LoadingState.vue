<script setup>
import { ElSkeleton } from 'element-plus'
defineProps({ label: { type: String, default: '正在加载，请稍候…' }, rows: { type: Number, default: 3 }, skeleton: Boolean })
</script>

<template><div class="cake-state cake-loading-state" role="status" aria-live="polite" aria-busy="true"><span class="cake-loading-indicator" aria-hidden="true"></span><p class="cake-state-title">{{ label }}</p><ElSkeleton v-if="skeleton" :rows="rows" animated aria-hidden="true" /></div></template>
