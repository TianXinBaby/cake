<script setup>
import { computed, ref } from 'vue'
import Form from '../ui/Form.vue'
import Input from '../ui/Input.vue'
import Select from '../ui/Select.vue'
import Button from '../ui/Button.vue'
import { shiftDate, statisticsRangeErrors } from '../../utils/presentation.js'
const props = defineProps({
  modelValue: { type: Object, default: () => ({ startDate: '', endDate: '', granularity: 'day' }) },
  fieldErrors: { type: Object, default: () => ({}) }, busy: Boolean,
})
const emit = defineEmits(['update:modelValue', 'submit'])
const errors = ref({})
const mergedErrors = computed(() => ({ ...props.fieldErrors, ...errors.value }))
const monthly = computed(() => props.modelValue.granularity === 'month')
const startDisplay = computed(() => monthly.value ? (props.modelValue.startDate || '').slice(0, 7) : props.modelValue.startDate)
const endDisplay = computed(() => {
  const inclusive = shiftDate(props.modelValue.endDate, -1)
  return monthly.value ? inclusive.slice(0, 7) : inclusive
})
function update(name, value) {
  let next = { ...props.modelValue }
  if (name === 'granularity') {
    next.granularity = value
    // 按月选取整月：界面末月包含，请求端点为下月1日。
    if (value === 'month') {
      next.startDate = next.startDate ? `${next.startDate.slice(0, 7)}-01` : ''
      const inclusive = shiftDate(next.endDate, -1)
      next.endDate = inclusive ? afterMonth(inclusive.slice(0, 7)) : ''
    }
  } else if (name === 'endDate') next.endDate = monthly.value ? afterMonth(value) : shiftDate(value, 1)
  else next[name] = monthly.value && value ? `${value}-01` : value
  errors.value = {}
  emit('update:modelValue', next)
}
function afterMonth(value) {
  if (!/^\d{4}-\d{2}$/.test(value)) return ''
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7))
  if (year < 1 || month < 1 || month > 12 || (year === 9999 && month === 12)) return ''
  return `${String(month === 12 ? year + 1 : year).padStart(4, '0')}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}-01`
}
function submit() {
  if (props.busy) return
  errors.value = statisticsRangeErrors(props.modelValue)
  if (!Object.keys(errors.value).length) emit('submit', { ...props.modelValue })
}
</script>

<template>
  <Form class="cake-statistics-range" :busy="busy" :field-errors="mergedErrors" aria-label="统计时间范围" @submit="submit">
    <div class="cake-range-controls">
      <Input name="startDate" :label="monthly ? '开始月份（北京时间）' : '开始日期（北京时间）'" :type="monthly ? 'month' : 'date'" :model-value="startDisplay" required @update:model-value="update('startDate', $event)" />
      <Input name="endDate" :label="monthly ? '结束月份（包含整月）' : '结束日期（包含当天）'" :type="monthly ? 'month' : 'date'" :model-value="endDisplay" required @update:model-value="update('endDate', $event)" />
      <Select name="granularity" label="统计粒度" :model-value="modelValue.granularity" :options="[{ value: 'day', label: '按日' }, { value: 'month', label: '按月' }]" required @update:model-value="update('granularity', $event)" />
      <slot /><Button type="submit" :disabled="busy">{{ busy ? '查询中…' : '应用范围' }}</Button>
    </div>
    <p class="cake-field-hint">统计完成订单，界面起止日均包含；请求转换为止日不含的半开区间，最长366天。按月选择整月，最多12个月。</p>
  </Form>
</template>
