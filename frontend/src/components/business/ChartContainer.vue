<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onBeforeUpdate, onDeactivated, onMounted, ref, useId, useSlots, watch } from 'vue'
import LoadingState from '../ui/LoadingState.vue'
import EmptyState from '../ui/EmptyState.vue'
import ErrorState from '../ui/ErrorState.vue'

// 后续 ECharts 接入只需 chartFactory = (element) => echarts.init(element)。
// 不在公共基础阶段安装依赖、取数或生成实际统计业务图表。
const props = defineProps({
  title: { type: String, required: true }, summary: { type: String, default: '' },
  options: { type: Object, default: () => ({}) }, chartFactory: { type: Function, default: null },
  loading: Boolean, empty: Boolean, error: { type: [Object, String], default: null },
})
const emit = defineEmits(['retry', 'chart-error'])
const id = useId(), surface = ref(null), renderError = ref(null), slots = useSlots()
const hasDataSlot = ref(Boolean(slots.data))
onBeforeUpdate(() => { hasDataSlot.value = Boolean(slots.data) })
const eligible = computed(() => !props.loading && !props.error && !props.empty)
const hasTextAlternative = computed(() => Boolean(props.summary.trim() || hasDataSlot.value))
let instance, observer, mounted = false, active = true, epoch = 0
function failed(error) {
  renderError.value = { status: 500 }
  dispose()
  emit('chart-error', error)
}
function dispose() {
  observer?.disconnect()
  observer = undefined
  window.removeEventListener('resize', resize)
  const current = instance
  instance = undefined
  try { current?.dispose() } catch (error) { emit('chart-error', error) }
}
function resize() {
  try { instance?.resize() } catch (error) { failed(error) }
}
async function render() {
  const version = ++epoch
  dispose()
  renderError.value = null
  await nextTick()
  if (version !== epoch || !mounted || !active || !eligible.value || !surface.value || !props.chartFactory || !hasTextAlternative.value) return
  try {
    instance = props.chartFactory(surface.value)
    if (!instance || ['setOption', 'resize', 'dispose'].some((method) => typeof instance[method] !== 'function')) throw new Error('Invalid chart adapter')
    instance.setOption(props.options)
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(resize)
      observer.observe(surface.value)
    } else window.addEventListener('resize', resize)
  } catch (error) { failed(error) }
}
function retry() {
  if (renderError.value) render()
  else emit('retry')
}
onMounted(() => { mounted = true; render() })
watch([eligible, () => props.chartFactory, hasTextAlternative], render)
watch(() => props.options, () => {
  if (instance) try { instance.setOption(props.options) } catch (error) { failed(error) }
}, { deep: true })
onDeactivated(() => { active = false; epoch++; dispose() })
onActivated(() => { if (!active) { active = true; render() } })
onBeforeUnmount(() => { mounted = false; epoch++; dispose() })
</script>

<template>
  <figure class="cake-chart" :aria-labelledby="`${id}-title`" :aria-describedby="`${id}-summary`" :aria-busy="loading">
    <figcaption :id="`${id}-title`">{{ title }}</figcaption>
    <p :id="`${id}-summary`" class="cake-chart-summary">{{ summary || (slots.data ? '可通过下方文本内容读取图表信息。' : '暂无可读取的数据说明。') }}</p>
    <LoadingState v-if="loading" />
    <ErrorState v-else-if="error || renderError" :error="error || renderError" retryable @retry="retry" />
    <EmptyState v-else-if="empty" title="暂无统计数据" />
    <EmptyState v-else-if="chartFactory && !hasTextAlternative" title="暂无图表数据说明" description="提供文本数据说明后显示图表。" />
    <div v-else ref="surface" class="cake-chart-surface" :aria-hidden="chartFactory ? 'true' : undefined"><slot><template v-if="!chartFactory">图表内容将在接入数据后显示。</template></slot></div>
    <div v-if="eligible && !renderError" class="cake-chart-data"><slot name="data" /></div>
  </figure>
</template>
