<script setup>
import { ElTag } from 'element-plus'
defineProps({
  label: { type: String, default: '' },
  tone: { type: String, default: 'info', validator: (value) => ['primary', 'success', 'warning', 'danger', 'info', 'neutral'].includes(value) },
})
</script>

<template><ElTag class="cake-status-tag" :class="`cake-status-tag--${tone}`" :data-tone="tone" :type="tone === 'neutral' ? 'info' : tone" effect="light"><slot>{{ label }}</slot></ElTag></template>
