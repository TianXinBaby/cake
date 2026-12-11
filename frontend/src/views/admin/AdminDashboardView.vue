<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getAdminHotProducts, getAdminSales } from '../../api/statistics.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import { shiftDate, statisticsRangeErrors } from '../../utils/presentation.js'
import { createStatisticsChart, salesChartOptions } from '../../merchant/statisticsCharts.js'
import { useAuthStore } from '../../stores/auth.js'
import MerchantFilter from '../../components/admin/MerchantFilter.vue'
import FieldErrors from '../../components/admin/FieldErrors.vue'
import PageHeader from '../../layouts/PageHeader.vue'
import StatCard from '../../components/business/StatCard.vue'
import StatisticsRange from '../../components/business/StatisticsRange.vue'
import ChartContainer from '../../components/business/ChartContainer.vue'
import Amount from '../../components/business/Amount.vue'
import Table from '../../components/ui/Table.vue'
import Card from '../../components/ui/Card.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import LoadingState from '../../components/ui/LoadingState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import Button from '../../components/ui/Button.vue'

const auth = useAuthStore()
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const initialRange = { startDate: `${today.slice(0, 7)}-01`, endDate: shiftDate(today, 1), granularity: 'day' }
const range = ref({ ...initialRange }), merchantId = ref('')
const applied = ref({ ...initialRange, merchantId: '' })
const sales = ref(null), hotProducts = ref(null)
const salesLoading = ref(false), hotLoading = ref(false)
const salesError = ref(null), hotError = ref(null)
const salesFields = ref({}), hotFields = ref({})
const fieldErrors = computed(() => ({ ...hotFields.value, ...salesFields.value }))
const busy = computed(() => salesLoading.value || hotLoading.value)
const canQuery = computed(() => auth.isAuthenticated && auth.user?.role === 'ADMIN' && auth.user?.status === 1)
const periods = computed(() => sales.value?.series || [])
const items = computed(() => hotProducts.value?.items || [])
const granularityLabel = computed(() => applied.value.granularity === 'month' ? '月' : '日')
const scopeLabel = computed(() => applied.value.merchantId ? `商家 ID：${applied.value.merchantId}` : '全平台')
const rangeLabel = computed(() => `${applied.value.startDate} 至 ${shiftDate(applied.value.endDate, -1)}（北京时间，含起止日）`)
const amountOptions = computed(() => salesChartOptions(periods.value, 'salesAmount'))
const countOptions = computed(() => salesChartOptions(periods.value, 'orderCount'))
let version = 0, active = true

// 会话变化先清除平台数据，旧请求成功或失败都不得写回后来会话。
watch(() => [auth.token, auth.user?.id, auth.user?.role, auth.user?.status], () => {
  version++
  sales.value = null; hotProducts.value = null
  salesFields.value = {}; hotFields.value = {}
  salesLoading.value = false; hotLoading.value = false
  merchantId.value = ''
  salesError.value = { status: auth.isAuthenticated ? 403 : 401 }
  hotError.value = { status: auth.isAuthenticated ? 403 : 401 }
}, { flush: 'sync' })

const seriesColumns = [{ key: 'period', label: '统计周期' }, { key: 'salesAmount', label: '销售额（元）' }, { key: 'orderCount', label: '已完成订单量（单）' }]
const hotColumns = [
  { key: 'rank', label: '排名' }, { key: 'productName', label: '商品（历史快照）' },
  { key: 'productSpec', label: '规格（历史快照）' }, { key: 'merchantName', label: '商家（当前名称）' },
  { key: 'quantity', label: '销量（件）' }, { key: 'salesAmount', label: '销售额（元）' },
]

function current(requestVersion) { return active && requestVersion === version }

async function loadSales(params, requestVersion) {
  salesLoading.value = true
  salesError.value = null
  salesFields.value = {}
  sales.value = null
  try {
    const value = await getAdminSales(params)
    if (current(requestVersion)) sales.value = value
  } catch (error) {
    if (!current(requestVersion)) return
    salesError.value = error
    salesFields.value = fieldErrorsFrom(error, ['granularity', 'startDate', 'endDate', 'merchantId'])
  } finally { if (current(requestVersion)) salesLoading.value = false }
}

async function loadHot(params, requestVersion) {
  hotLoading.value = true
  hotError.value = null
  hotFields.value = {}
  hotProducts.value = null
  try {
    const value = await getAdminHotProducts(params)
    if (current(requestVersion)) hotProducts.value = value
  } catch (error) {
    if (!current(requestVersion)) return
    hotError.value = error
    hotFields.value = fieldErrorsFrom(error, ['startDate', 'endDate', 'merchantId'])
  } finally { if (current(requestVersion)) hotLoading.value = false }
}

async function apply(params) {
  if (busy.value || !canQuery.value) return
  const errors = statisticsRangeErrors(params)
  if (Object.keys(errors).length) { salesFields.value = errors; return }
  // 两接口冻结同一组日期和店铺；草稿只在“应用范围”后生效。
  applied.value = { granularity: params.granularity, startDate: params.startDate, endDate: params.endDate, merchantId: params.merchantId || '' }
  const requestVersion = ++version
  await Promise.all([loadSales({ ...applied.value }, requestVersion), loadHot({ ...applied.value }, requestVersion)])
}
function applyRange(value) { return apply({ ...value, merchantId: merchantId.value }) }
function refresh() { return apply({ ...applied.value }) }
function retrySales() { if (!busy.value && canQuery.value) return loadSales({ ...applied.value }, version) }
function retryHot() { if (!busy.value && canQuery.value) return loadHot({ ...applied.value }, version) }
function allPlatform() {
  if (busy.value || !canQuery.value) return
  merchantId.value = ''
  return apply({ ...applied.value, merchantId: '' })
}

onMounted(() => apply({ ...initialRange, merchantId: '' }))
onBeforeUnmount(() => { active = false; version++ })
</script>

<template>
  <section class="admin-dashboard" aria-label="平台数据统计">
    <PageHeader title="平台数据统计" eyebrow="平台管理" description="按完成时间查看全平台或指定商家的销售额、订单量与热销商品。">
      <template #actions><Button :disabled="busy || !canQuery" @click="refresh">刷新统计</Button></template>
    </PageHeader>
    <Card class="admin-statistics-filters">
      <MerchantFilter id="admin-statistics-merchant" v-model="merchantId" :disabled="busy || !canQuery" />
      <FieldErrors id="admin-statistics-merchant-errors" :messages="fieldErrors.merchantId || []" />
      <StatisticsRange v-model="range" :busy="busy || !canQuery" :field-errors="fieldErrors" @submit="applyRange" />
    </Card>
    <div class="admin-statistics-applied">
      <p class="admin-statistics-period" aria-live="polite">已应用范围：{{ scopeLabel }}；{{ rangeLabel }}</p>
      <Button v-if="applied.merchantId" :disabled="busy || !canQuery" @click="allPlatform">返回全平台统计</Button>
    </div>
    <p class="cake-field-hint admin-statistics-rule">仅统计已完成订单，按完成时间归入日期；停用店铺的历史统计保留。</p>
    <div class="admin-statistics-cards" :aria-busy="salesLoading">
      <StatCard label="销售额" :value="sales?.totals?.salesAmount ?? null" money description="所选范围内已完成订单的销售额" />
      <StatCard label="已完成订单量" :value="sales?.totals?.orderCount ?? null" description="所选范围内已完成的订单数" />
    </div>
    <EmptyState v-if="sales?.totals?.orderCount === 0 && !salesLoading && !salesError" title="所选范围暂无已完成订单" description="可以调整日期或商家范围查看其他统计。" />
    <div class="admin-statistics-charts">
      <ChartContainer :title="`${granularityLabel}销售额趋势`" :summary="`${scopeLabel}；${rangeLabel}；销售额折线图，具体金额见下方统计明细。`" :options="amountOptions" :chart-factory="createStatisticsChart" :loading="salesLoading" :error="salesError" :empty="!periods.length" @retry="retrySales" />
      <ChartContainer :title="`${granularityLabel}订单量趋势`" :summary="`${scopeLabel}；${rangeLabel}；已完成订单量柱状图，具体数量见下方统计明细。`" :options="countOptions" :chart-factory="createStatisticsChart" :loading="salesLoading" :error="salesError" :empty="!periods.length" @retry="retrySales" />
    </div>
    <Card v-if="sales && !salesLoading && !salesError" class="admin-statistics-details">
      <details><summary>查看{{ granularityLabel }}统计明细（{{ periods.length }}期）</summary>
        <Table :columns="seriesColumns" :rows="periods" row-key="period" caption="销售额与已完成订单量统计明细" empty-text="暂无统计数据">
          <template #cell-salesAmount="{ value }"><Amount :value="value" /></template>
        </Table>
      </details>
    </Card>
    <Card class="admin-statistics-ranking" aria-labelledby="admin-hot-title">
      <div class="admin-statistics-section-heading"><h2 id="admin-hot-title">热销商品 TOP 10</h2><p>按销量排序；商家显示当前名称，商品名称与规格保留成交时的历史快照。</p></div>
      <LoadingState v-if="hotLoading" label="正在加载热销排行…" />
      <ErrorState v-else-if="hotError" :error="hotError" :retryable="canQuery" :retrying="busy" @retry="retryHot" />
      <Table v-else :columns="hotColumns" :rows="items" row-key="productId" caption="已完成订单热销商品 TOP 10" empty-text="所选范围暂无热销商品">
        <template #cell-salesAmount="{ value }"><Amount :value="value" /></template>
      </Table>
    </Card>
  </section>
</template>

<style scoped>
.admin-dashboard { display: grid; gap: var(--cake-space-5); min-width: 0; }
.admin-dashboard :deep(.page-heading) { margin-bottom: 0; }
.admin-statistics-filters { min-width: 0; }
.admin-statistics-filters :deep(.cake-statistics-range) { margin-top: var(--cake-space-5); }
.admin-statistics-applied { display: flex; align-items: center; justify-content: space-between; gap: var(--cake-space-3); flex-wrap: wrap; }
.admin-statistics-period { margin: 0; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); overflow-wrap: anywhere; }
.admin-statistics-rule { margin: calc(-1 * var(--cake-space-3)) 0 0; }
.admin-statistics-cards, .admin-statistics-charts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--cake-space-5); min-width: 0; }
.admin-statistics-section-heading { margin-bottom: var(--cake-space-4); }
.admin-statistics-section-heading h2 { margin: 0 0 var(--cake-space-2); font-size: var(--cake-font-size-lg); }
.admin-statistics-section-heading p { margin: 0; color: var(--cake-color-text-muted); font-size: var(--cake-font-size-sm); }
.admin-statistics-details summary { cursor: pointer; color: var(--cake-color-primary); font-weight: var(--cake-font-weight-medium); }
.admin-statistics-details details[open] summary { margin-bottom: var(--cake-space-4); }
.admin-statistics-ranking :deep(.cake-table) { min-width: 700px; }
.admin-statistics-details :deep(.cake-table) { min-width: 460px; }
.admin-statistics-ranking :deep(td:nth-child(2)), .admin-statistics-ranking :deep(td:nth-child(3)), .admin-statistics-ranking :deep(td:nth-child(4)) { max-width: 220px; overflow-wrap: anywhere; }
@media (max-width: 900px) { .admin-statistics-charts { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) { .admin-statistics-cards { grid-template-columns: minmax(0, 1fr); gap: var(--cake-space-3); } }
</style>
