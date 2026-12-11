<script setup>
import { computed } from 'vue'
import StatusTag from '../ui/StatusTag.vue'
import { orderStatuses } from '../../utils/presentation.js'
const props = defineProps({ status: { type: [Number, String], default: null } })
const current = computed(() => orderStatuses[props.status] || { label: '未知状态', tone: 'neutral' })
</script>

<template><StatusTag :tone="current.tone" class="cake-order-status">{{ current.label }}</StatusTag></template>
