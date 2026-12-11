<script setup>
import Pagination from '../ui/Pagination.vue'
defineProps({ page: Number, size: Number, total: Number, disabled: Boolean })
defineEmits(['page', 'size'])
</script>

<template>
  <Pagination :page="page" :size="size" :total="total" :disabled="disabled" @page="$emit('page', $event)" @size="$emit('size', $event)" />
</template>
