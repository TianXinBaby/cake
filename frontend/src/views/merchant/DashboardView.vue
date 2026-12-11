<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getMerchantHotProducts, getMerchantSales } from '../../api/statistics.js'
import { fieldErrorsFrom } from '../../admin/validation.js'
import { shiftDate, statisticsRangeErrors } from '../../utils/presentation.js'
import { createStatisticsChart, salesChartOptions } from '../../merchant/statisticsCharts.js'
import { useAuthStore } from '../../stores/auth.js'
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
import '../../styles/merchant-dashboard.css'

// 日期取北京时间日历，与执行浏览器所在时区无关。
const auth = useAuthStore()
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const initialRange = { startDate: `${today.slice(0, 7)}-01`, endDate: shiftDate(today, 1), granularity: 'day' }
const range = ref({ ...initialRange })
const applied = ref({ ...initialRange })
const sales = ref(null), hotProducts = ref(null)
const salesLoading = ref(false), hotLoading = ref(false)
const salesError = ref(null), hotError = ref(null)
const salesFields = ref({}), hotFields = ref({})
const fieldErrors = computed(() => ({ ...hotFields.value, ...salesFields.value }))
const busy = computed(() => salesLoading.value || hotLoading.value)
const canQuery = computed(() => auth.isAuthenticated && auth.user?.role === 'MERCHANT' && auth.user?.status === 1)
const periods = computed(() => sales.value?.series || [])
const items = computed(() => hotProducts.value?.items || [])
const granularityLabel = computed(() => applied.value.granularity === 'month' ? '月' : '日')
const rangeLabel = computed(() => `${applied.value.startDate} 至 ${shiftDate(applied.value.endDate, -1)}（北京时间，含起止日）`)
const amountOptions = computed(() => salesChartOptions(periods.value, 'salesAmount'))
const countOptions = computed(() => salesChartOptions(periods.value, 'orderCount'))
let version = 0, active = true

// 会话在路由卸载前也可能变化，立即撤销旧店铺请求和结果。
watch(() => [auth.token, auth.user?.id, auth.user?.merchantId, auth.user?.role, auth.user?.status], () => {
  version++
  sales.value = null; hotProducts.value = null
  salesFields.value = {}; hotFields.value = {}
  salesLoading.value = false; hotLoading.value = false
  salesError.value = { status: auth.isAuthenticated ? 403 : 401 }
  hotError.value = { status: auth.isAuthenticated ? 403 : 401 }
}, { flush: 'sync' })

const seriesColumns = [{ key: 'period', label: '统计周期' }, { key: 'salesAmount', label: '销售额（元）' }, { key: 'orderCount', label: '已完成订单量（单）' }]
const hotColumns = [
  { key: 'rank', label: '排名' }, { key: 'productName', label: '商品（历史快照）' },
  { key: 'productSpec', label: '规格（历史快照）' }, { key: 'merchantName', label: '商家' },
  { key: 'quantity', label: '销量（件）' }, { key: 'salesAmount', label: '销售额（元）' },
]

function current(requestVersion) { return active && requestVersion === version }

async function loadSales(params, requestVersion) {
  salesLoading.value = true
  salesError.value = null
  salesFields.value = {}
  sales.value = null
  try {
    const value = await getMerchantSales(params)
    if (current(requestVersion)) sales.value = value
  } catch (error) {
    if (!current(requestVersion)) return
    salesError.value = error
    salesFields.value = fieldErrorsFrom(error, ['granularity', 'startDate', 'endDate'])
  } finally { if (current(requestVersion)) salesLoading.value = false }
}

async function loadHot(params, requestVersion) {
  hotLoading.value = true
  hotError.value = null
  hotFields.value = {}
  hotProducts.value = null
  try {
    const value = await getMerchantHotProducts(params)
    if (current(requestVersion)) hotProducts.value = value
  } catch (error) {
    if (!current(requestVersion)) return
    hotError.value = error
    hotFields.value = fieldErrorsFrom(error, ['startDate', 'endDate'])
  } finally { if (current(requestVersion)) hotLoading.value = false }
}

async function applyRange(value) {
  if (busy.value || !canQuery.value) return
  const errors = statisticsRangeErrors(value)
  if (Object.keys(errors).length) { salesFields.value = errors; return }
  // 两接口冻结同一组已应用参数；编辑筛选草稿不会改变请求中或重试的范围。
  applied.value = { granularity: value.granularity, startDate: value.startDate, endDate: value.endDate }
  const requestVersion = ++version
  await Promise.all([loadSales({ ...applied.value }, requestVersion), loadHot({ ...applied.value }, requestVersion)])
}

function retrySales() { if (!busy.value && canQuery.value) return loadSales({ ...applied.value }, version) }
function retryHot() { if (!busy.value && canQuery.value) return loadHot({ ...applied.value }, version) }
function refresh() { return applyRange(applied.value) }

onMounted(() => applyRange(initialRange))
onBeforeUnmount(() => { active = false; version++ })
</script>

<template>
  <section class="merchant-dashboard" aria-labelledby="merchant-statistics-title">
    <div class="page-heading">
      <div><span class="eyebrow">本店经营</span><h1 id="merchant-statistics-title">数据统计</h1><p>按完成时间查看本店销售表现与热销商品。</p></div>
      <Button :disabled="busy || !canQuery" @click="refresh">刷新统计</Button>
    </div>
    <Card class="merchant-statistics-filters">
      <StatisticsRange v-model="range" :busy="busy" :field-errors="fieldErrors" @submit="applyRange" />
    </Card>
    <p class="merchant-statistics-period" aria-live="polite">已应用范围：{{ rangeLabel }}</p>
    <div class="merchant-statistics-cards" :aria-busy="salesLoading">
      <StatCard label="销售额" :value="sales?.totals?.salesAmount ?? null" money description="所选范围内已完成订单的销售额" />
      <StatCard label="已完成订单量" :value="sales?.totals?.orderCount ?? null" description="所选范围内已完成的订单数" />
    </div>
    <EmptyState v-if="sales?.totals?.orderCount === 0 && !salesLoading && !salesError" title="所选范围暂无已完成订单" description="可以调整日期范围查看其他时段的销售统计。" />
    <div class="merchant-statistics-charts">
      <ChartContainer :title="`${granularityLabel}销售额趋势`" :summary="`${rangeLabel}；销售额折线图，具体金额见下方统计明细。`" :options="amountOptions" :chart-factory="createStatisticsChart" :loading="salesLoading" :error="salesError" :empty="!periods.length" @retry="retrySales" />
      <ChartContainer :title="`${granularityLabel}订单量趋势`" :summary="`${rangeLabel}；已完成订单量柱状图，具体数量见下方统计明细。`" :options="countOptions" :chart-factory="createStatisticsChart" :loading="salesLoading" :error="salesError" :empty="!periods.length" @retry="retrySales" />
    </div>
    <Card v-if="sales && !salesLoading && !salesError" class="merchant-statistics-details">
      <details><summary>查看{{ granularityLabel }}统计明细（{{ periods.length }}期）</summary>
        <Table :columns="seriesColumns" :rows="periods" row-key="period" caption="销售额与已完成订单量统计明细" empty-text="暂无统计数据">
          <template #cell-salesAmount="{ value }"><Amount :value="value" /></template>
        </Table>
      </details>
    </Card>
    <Card class="merchant-statistics-ranking" aria-labelledby="merchant-hot-title">
      <div class="merchant-statistics-section-heading"><h2 id="merchant-hot-title">热销商品 TOP 10</h2><p>按销量排序，商品名称与规格保留成交时的历史快照。</p></div>
      <LoadingState v-if="hotLoading" label="正在加载热销排行…" />
      <ErrorState v-else-if="hotError" :error="hotError" :retryable="canQuery" :retrying="busy" @retry="retryHot" />
      <Table v-else :columns="hotColumns" :rows="items" row-key="productId" caption="本店已完成订单热销商品 TOP 10" empty-text="所选范围暂无热销商品">
        <template #cell-salesAmount="{ value }"><Amount :value="value" /></template>
      </Table>
    </Card>
  </section>
</template>
