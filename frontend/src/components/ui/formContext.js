import { computed, inject, useId } from 'vue'

export const cakeFormKey = Symbol('cake-form')

export function errorMessages(value) {
  return (Array.isArray(value) ? value : value ? [value] : [])
    .filter((message) => typeof message === 'string' && message.trim())
}

export function useField(props) {
  const form = inject(cakeFormKey, null)
  const generatedId = `cake-field-${useId()}`
  const id = computed(() => props.id || generatedId)
  const messages = computed(() => errorMessages(props.error).concat(errorMessages(
    props.fieldErrors?.[props.name] ?? form?.fieldErrors.value?.[props.name],
  )))
  const disabled = computed(() => props.disabled || form?.disabled.value || false)
  const describedby = computed(() => [props.hint && `${id.value}-hint`, messages.value.length && `${id.value}-errors`].filter(Boolean).join(' ') || undefined)
  return { id, messages, disabled, describedby }
}
