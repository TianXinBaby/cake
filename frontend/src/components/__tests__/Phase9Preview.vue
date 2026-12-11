<script setup>
import { computed, ref } from 'vue'
import AdminLayout from '../../layouts/AdminLayout.vue'
import MerchantLayout from '../../layouts/MerchantLayout.vue'
import CustomerLayout from '../../layouts/CustomerLayout.vue'
import PageHeader from '../../layouts/PageHeader.vue'
import Button from '../ui/Button.vue'
import Card from '../ui/Card.vue'
import Form from '../ui/Form.vue'
import Input from '../ui/Input.vue'
import Select from '../ui/Select.vue'
import Table from '../ui/Table.vue'
import Pagination from '../ui/Pagination.vue'
import StatusTag from '../ui/StatusTag.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import LoadingState from '../ui/LoadingState.vue'
import ErrorState from '../ui/ErrorState.vue'
import Amount from '../business/Amount.vue'
import OrderStatus from '../business/OrderStatus.vue'
import OrderTimeline from '../business/OrderTimeline.vue'
import ProductSummary from '../business/ProductSummary.vue'
import MerchantCard from '../business/MerchantCard.vue'
import StatCard from '../business/StatCard.vue'
import StatisticsRange from '../business/StatisticsRange.vue'
import ChartContainer from '../business/ChartContainer.vue'

const props = defineProps({ initialRole: String })
const layout = computed(() => ({ admin: AdminLayout, merchant: MerchantLayout, customer: CustomerLayout })[props.initialRole] || CustomerLayout)
const dialog = ref(false), busy = ref(false), confirmed = ref(0), cancelled = ref(0)
const name = ref(''), choice = ref('delivery'), page = ref(1), size = ref(10)
const fieldErrors = ref({}), feedback = ref(null), retries = ref(0)
const range = ref({ startDate: '2026-11-01', endDate: '2026-12-01', granularity: 'day' })
const longName = '手作草莓奶油生日蛋糕与节日定制甜点'.repeat(3)
const rows = [{ id: '1', name: longName, spec: '6寸 / 少糖', price: '128.00' }, { id: '2', name: '巧克力蛋糕', spec: '8寸', price: '238.00' }]
function submit() { fieldErrors.value = name.value ? {} : { name: ['请输入商品名称', '名称最多60个字符'] } }
function confirm() { busy.value = true; confirmed.value++; setTimeout(() => { busy.value = false; dialog.value = false }, 150) }
</script>

<template>
  <component :is="layout">
    <PageHeader title="把每一次甜蜜，做得更好" eyebrow="Phase 9 · 公共基础预览" description="本地展示数据，用于审阅视觉规范、组件与三端布局。" />
    <div class="cake-preview-actions">
      <Button id="open-confirm" variant="primary" @click="dialog = true">打开确认框</Button>
      <Button disabled>不可用操作</Button>
      <span role="status">确认 {{ confirmed }} 次 · 取消 {{ cancelled }} 次</span>
    </div>
    <div class="cake-component-grid">
      <StatCard label="金额展示" value="128.00" money description="十进制字符串，固定两位小数" />
      <MerchantCard :merchant="{ name: longName, phone: '13900000001', address: '校园生活区12号', description: '今天的蛋糕，今天用心制作。' }" />
      <Card title="商品信息"><ProductSummary :product="{ name: longName, spec: '6寸 / 少糖', price: '128.00', image: '/images/cake-01.png' }" :quantity="1" /></Card>
      <Card title="表单与字段提示">
        <Form label="展示表单" :field-errors="fieldErrors" @submit="submit">
          <Input v-model="name" name="name" label="商品名称" required hint="名称会作为纯文本展示。" />
          <Select v-model="choice" name="delivery" label="履约方式" :options="[{ label: '配送', value: 'delivery' }, { label: '到店自提', value: 'pickup' }]" />
          <Button id="validate-form" type="submit" variant="primary">检查表单</Button>
        </Form>
      </Card>
      <Card title="订单状态"><div class="cake-preview-statuses"><OrderStatus v-for="status in [0,7,1,5,2,6,3,4]" :key="status" :status="status" /><StatusTag tone="danger">操作失败</StatusTag></div><p>金额 <Amount value="9007199254740993.19" /></p></Card>
      <Card title="订单时间线"><OrderTimeline :order="{ createTime: '2026-12-10T09:00:00+08:00', payTime: '2026-12-10T09:01:00+08:00', acceptTime: '2026-12-10T09:02:00+08:00', startTime: '2026-12-10T09:10:00+08:00' }" /></Card>
    </div>
    <Card title="列表与分页" class="cake-preview-section">
      <Table :columns="[{ key: 'name', label: '商品名称' }, { key: 'spec', label: '规格' }, { key: 'price', label: '金额' }]" :rows="rows" caption="组件展示商品列表"><template #cell-price="{ row }"><Amount :value="row.price" /></template></Table>
      <Pagination :page="page" :size="size" :total="21" @page="page = $event" @size="size = $event; page = 1" />
    </Card>
    <Card title="统计范围基础" class="cake-preview-section"><StatisticsRange v-model="range" /><p class="cake-field-hint">请求区间 {{ range.startDate }} 至 {{ range.endDate }}（止日不含）</p></Card>
    <div class="cake-component-grid cake-preview-section">
      <EmptyState title="暂时没有符合条件的内容" description="调整筛选条件后再看看。" />
      <LoadingState />
      <div><div class="cake-preview-actions"><Button v-for="status in [401,403,404,409,423,500]" :key="status" :data-error-status="status" @click="feedback = { status }">{{ status }}</Button></div><ErrorState :error="feedback || { status: 500 }" retryable @retry="retries++; feedback = null" /><p>已重试 {{ retries }} 次</p></div>
    </div>
    <ChartContainer title="图表公共容器" summary="当前没有业务数据，以下展示公共容器的空状态。" empty />
    <ConfirmDialog v-if="dialog" title="确认当前操作" description="确认后将完成本次组件预览操作。" :busy="busy" @confirm="confirm" @cancel="cancelled++; dialog = false" />
  </component>
</template>

<style>
.cake-preview-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 20px; }
.cake-preview-section { margin: 24px 0; }
.cake-preview-statuses { display: flex; flex-wrap: wrap; gap: 10px; }
.cake-preview-actions .el-button + .el-button { margin-left: 0; }
</style>
