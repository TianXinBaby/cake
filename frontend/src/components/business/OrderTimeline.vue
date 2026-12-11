<script setup>
import { computed } from 'vue'
import EmptyState from '../ui/EmptyState.vue'
import { formatBeijingTime, orderEvents } from '../../utils/presentation.js'
const props = defineProps({ order: { type: Object, default: () => ({}) } })
const events = computed(() => orderEvents
  .filter(([key]) => props.order[key] && formatBeijingTime(props.order[key]) !== '—')
  .map(([key, label]) => ({ key, label, time: props.order[key] })))
</script>

<template>
  <section class="cake-order-timeline" aria-label="订单时间线（北京时间）">
    <ol v-if="events.length" class="cake-timeline">
      <li v-for="event in events" :key="event.key"><strong>{{ event.label }}</strong><time class="cake-timeline-time" :datetime="event.time">{{ formatBeijingTime(event.time) }}</time><p v-if="event.key === 'cancelTime' && order.cancelReason">{{ order.cancelReason }}</p></li>
    </ol>
    <EmptyState v-else title="暂无订单事件" description="事件将按服务器返回的时间展示。" />
    <p v-if="order.expireTime" class="cake-field-hint">付款截止：{{ formatBeijingTime(order.expireTime) }}（北京时间）</p>
  </section>
</template>
