<script setup>
import ConfirmDialog from '../ui/ConfirmDialog.vue'

defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  confirmLabel: { type: String, default: '确认' },
  busyLabel: { type: String, default: '正在提交…' },
  busy: Boolean,
  error: { type: String, default: '' },
  fieldErrors: { type: Object, default: () => ({}) },
})
defineEmits(['confirm', 'cancel'])
</script>

<template>
  <ConfirmDialog :title="title" :description="description" :confirm-label="confirmLabel" :busy-label="busyLabel" :busy="busy" :error="error" :field-errors="fieldErrors" @cancel="$emit('cancel')" @confirm="$emit('confirm')"><slot /></ConfirmDialog>
</template>
