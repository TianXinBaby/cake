<script setup>
import { ElInput } from 'element-plus'
import { useField } from './formContext.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  id: { type: String, default: '' },
  name: { type: String, default: '' },
  label: { type: String, required: true },
  hint: { type: String, default: '' },
  error: { type: [String, Array], default: '' },
  fieldErrors: { type: Object, default: undefined },
  required: Boolean,
  disabled: Boolean,
  type: { type: String, default: 'text' },
})
defineEmits(['update:modelValue', 'blur', 'change'])
const { id, messages, disabled, describedby } = useField(props)
</script>

<template>
  <div class="cake-field" :data-invalid="messages.length > 0">
    <label class="cake-field-label" :for="id">{{ label }}<span v-if="required" class="required-mark" aria-hidden="true"> *</span></label>
    <ElInput v-bind="$attrs" :id="id" class="cake-input" :name="name || undefined" :model-value="modelValue" :type="type" :required="required" :disabled="disabled" :aria-invalid="messages.length ? 'true' : undefined" :aria-describedby="describedby" @update:model-value="$emit('update:modelValue', $event)" @blur="$emit('blur', $event)" @change="$emit('change', $event)" />
    <p v-if="hint" :id="`${id}-hint`" class="cake-field-hint">{{ hint }}</p>
    <ul v-if="messages.length" :id="`${id}-errors`" class="cake-field-errors field-errors" role="alert"><li v-for="(message, index) in messages" :key="index">{{ message }}</li></ul>
  </div>
</template>
