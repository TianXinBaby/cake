<script setup>
import { ElOption, ElSelect } from 'element-plus'
import { useField } from './formContext.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: [String, Number, Boolean, Array], default: '' },
  id: { type: String, default: '' },
  name: { type: String, default: '' },
  label: { type: String, required: true },
  options: { type: Array, default: () => [] },
  hint: { type: String, default: '' },
  error: { type: [String, Array], default: '' },
  fieldErrors: { type: Object, default: undefined },
  required: Boolean,
  disabled: Boolean,
})
defineEmits(['update:modelValue', 'change', 'blur'])
const { id, messages, disabled, describedby } = useField(props)
// Element Plus forwards these attributes to its wrapper; mirror them to the
// real combobox so assistive technology reads field validation at focus.
function syncControlAria(element, binding) {
  const control = element.querySelector('input[role="combobox"]')
  if (!control) return
  for (const [name, value] of Object.entries(binding.value)) {
    if (value === undefined || value === false || value === '') control.removeAttribute(name)
    else control.setAttribute(name, String(value))
  }
}
const vControlAria = { mounted: syncControlAria, updated: syncControlAria }
</script>

<template>
  <div class="cake-field" :data-invalid="messages.length > 0">
    <label class="cake-field-label" :for="id">{{ label }}<span v-if="required" class="required-mark" aria-hidden="true"> *</span></label>
    <ElSelect v-bind="$attrs" v-control-aria="{ 'aria-invalid': messages.length ? 'true' : undefined, 'aria-describedby': describedby, 'aria-required': required }" :id="id" class="cake-select" :name="name || undefined" :model-value="modelValue" :disabled="disabled" :aria-label="label" @update:model-value="$emit('update:modelValue', $event)" @change="$emit('change', $event)" @blur="$emit('blur', $event)">
      <slot><ElOption v-for="option in options" :key="String(option.value)" :value="option.value" :label="option.label" :disabled="option.disabled" /></slot>
    </ElSelect>
    <p v-if="hint" :id="`${id}-hint`" class="cake-field-hint">{{ hint }}</p>
    <ul v-if="messages.length" :id="`${id}-errors`" class="cake-field-errors field-errors" role="alert"><li v-for="(message, index) in messages" :key="index">{{ message }}</li></ul>
  </div>
</template>
