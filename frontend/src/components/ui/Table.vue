<script setup>
import EmptyState from './EmptyState.vue'
import LoadingState from './LoadingState.vue'
defineProps({
  columns: { type: Array, default: () => [] },
  rows: { type: Array, default: () => [] },
  rowKey: { type: [String, Function], default: 'id' },
  caption: { type: String, required: true },
  emptyText: { type: String, default: '暂无数据' },
  loading: Boolean,
})
</script>

<template>
  <div class="cake-table-scroll" role="region" :aria-label="caption" tabindex="0" :aria-busy="loading">
    <table class="cake-table">
      <caption class="visually-hidden">{{ caption }}</caption>
      <thead><tr><th v-for="column in columns" :key="column.key" scope="col">{{ column.label }}</th></tr></thead>
      <tbody>
        <tr v-if="loading"><td :colspan="Math.max(columns.length, 1)"><LoadingState /></td></tr>
        <tr v-else-if="!rows.length"><td :colspan="Math.max(columns.length, 1)"><slot name="empty"><EmptyState :title="emptyText" /></slot></td></tr>
        <template v-else>
          <tr v-for="(row, index) in rows" :key="typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? index">
            <slot name="row" :row="row" :index="index"><td v-for="column in columns" :key="column.key"><slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]" :index="index">{{ row[column.key] ?? '—' }}</slot></td></slot>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>
