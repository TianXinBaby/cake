<script setup>
import { computed, provide } from 'vue'
import { ElForm } from 'element-plus'
import { cakeFormKey, errorMessages } from './formContext.js'

const props = defineProps({
  fieldErrors: { type: Object, default: () => ({}) },
  error: { type: [String, Array], default: '' },
  disabled: Boolean,
  busy: Boolean,
  label: { type: String, default: '' },
})
const emit = defineEmits(['submit'])
const disabled = computed(() => props.disabled || props.busy)
const errors = computed(() => errorMessages(props.error))
provide(cakeFormKey, { fieldErrors: computed(() => props.fieldErrors), disabled })
function submit(event) { if (!disabled.value) emit('submit', event) }
</script>

<template>
  <ElForm class="cake-form" :disabled="disabled" :aria-label="label || undefined" :aria-busy="busy" novalidate @submit.prevent="submit">
    <ul v-if="errors.length" class="cake-field-errors field-errors" role="alert"><li v-for="(message, index) in errors" :key="index">{{ message }}</li></ul>
    <slot />
    <div v-if="$slots.actions" class="cake-form-actions"><slot name="actions" /></div>
  </ElForm>
</template>
