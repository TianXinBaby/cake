<script setup>
import ConfirmDialog from '../ui/ConfirmDialog.vue'
defineProps({ title: String, description: String, busy: Boolean, error: String, fieldErrors: { type: Object, default: () => ({}) } })
defineEmits(['confirm', 'cancel'])
</script>

<template>
  <ConfirmDialog :title="title" :description="description" :busy="busy" :error="error" :field-errors="{ status: fieldErrors.status }" @cancel="$emit('cancel')" @confirm="$emit('confirm')" />
</template>
