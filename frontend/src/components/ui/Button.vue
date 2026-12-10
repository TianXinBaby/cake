<script setup>
import { ElButton } from 'element-plus'

defineProps({
  variant: { type: String, default: 'default', validator: (value) => ['default', 'primary', 'success', 'warning', 'danger', 'info'].includes(value) },
  type: { type: String, default: 'button', validator: (value) => ['button', 'submit', 'reset'].includes(value) },
  disabled: Boolean,
  loading: Boolean,
  loadingLabel: { type: String, default: '正在处理…' },
})
</script>

<template>
  <ElButton class="cake-button" :class="`cake-button--${variant}`" :type="variant === 'default' ? '' : variant" :native-type="type" :disabled="disabled || loading" :loading="loading" :aria-busy="loading">
    <slot v-if="!loading" /><span v-else>{{ loadingLabel }}</span>
  </ElButton>
</template>
