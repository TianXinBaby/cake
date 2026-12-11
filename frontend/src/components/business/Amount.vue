<script setup>
import { computed } from 'vue'
import { formatAmount } from '../../utils/presentation.js'
const props = defineProps({ value: { type: [String, Number], default: null }, currency: { type: Boolean, default: true } })
const formatted = computed(() => formatAmount(props.value))
</script>

<template>
  <span class="cake-amount" :aria-label="formatted === '—' ? '金额暂无数据' : `${formatted}元`"><span v-if="currency && formatted !== '—'" aria-hidden="true">¥</span>{{ formatted }}</span>
</template>
