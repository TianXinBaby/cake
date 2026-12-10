<script setup>
import { computed } from 'vue'
const props = defineProps({
  page: { type: Number, default: 1 },
  size: { type: Number, default: 10 },
  total: { type: Number, default: 0 },
  sizes: { type: Array, default: () => [10, 20, 50, 100] },
  disabled: Boolean,
  label: { type: String, default: '列表分页' },
})
const emit = defineEmits(['page', 'size'])
const pages = computed(() => Math.max(1, Math.ceil(Math.max(0, props.total) / Math.max(1, props.size))))
function changePage(page) {
  // A refreshed total may put the current page past the last page. Keep the
  // existing one-page-back behavior so an enabled previous button can recover.
  const reachable = page <= pages.value || page < props.page
  if (!props.disabled && Number.isInteger(page) && page >= 1 && reachable) emit('page', page)
}
function changeSize(event) {
  const size = Number(event.target.value)
  if (!props.disabled && props.sizes.includes(size)) emit('size', size)
}
</script>

<template>
  <nav class="cake-pagination admin-pagination" :aria-label="label">
    <span aria-live="polite">共 {{ total }} 条，第 {{ page }} 页<span v-if="page <= pages"> / {{ pages }} 页</span></span>
    <label>每页
      <select :value="size" :disabled="disabled" @change="changeSize" aria-label="每页条数">
        <option v-for="value in sizes" :key="value" :value="value">{{ value }} 条</option>
      </select>
    </label>
    <button type="button" :disabled="disabled || page <= 1" @click="changePage(page - 1)">上一页</button>
    <button type="button" :disabled="disabled || page >= pages" @click="changePage(page + 1)">下一页</button>
  </nav>
</template>
