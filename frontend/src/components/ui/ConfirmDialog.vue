<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { errorMessages } from './formContext.js'

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  confirmLabel: { type: String, default: '确认' },
  cancelLabel: { type: String, default: '取消' },
  busyLabel: { type: String, default: '正在提交…' },
  busy: Boolean,
  disabled: Boolean,
  error: { type: String, default: '' },
  fieldErrors: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['confirm', 'cancel'])
const dialog = ref(null)
const pending = ref(false)
const id = `cake-confirm-${useId()}`
const blocked = computed(() => props.busy || pending.value)
const messages = computed(() => Object.values(props.fieldErrors).flatMap(errorMessages))
let previousFocus

// Lock synchronously before emitting: two clicks in one render cannot submit twice.
function confirm() {
  if (blocked.value || props.disabled) return
  pending.value = true
  emit('confirm')
}
function cancel() { if (!blocked.value) emit('cancel') }
watch(() => props.busy, (busy, wasBusy) => { if (wasBusy && !busy) pending.value = false }, { flush: 'sync' })
watch(() => [props.error, props.fieldErrors], () => { if (!props.busy) pending.value = false }, { deep: true })

function focusable(container = dialog.value) {
  return Array.from(container?.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])
    .filter((element) => !element.closest('[hidden], [aria-hidden="true"]') && element.getAttribute('tabindex') !== '-1')
}
function keydown(event) {
  const dialogs = document.querySelectorAll('[data-cake-dialog]')
  if (dialogs[dialogs.length - 1] !== dialog.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (event.key === 'Tab') {
    const controls = focusable()
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (!controls.length) { event.preventDefault(); dialog.value?.focus() }
    else if (event.shiftKey && (document.activeElement === first || !dialog.value.contains(document.activeElement))) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || !dialog.value.contains(document.activeElement))) { event.preventDefault(); first.focus() }
  }
}
onMounted(async () => {
  previousFocus = document.activeElement
  document.addEventListener('keydown', keydown)
  await nextTick()
  ;(focusable()[0] || dialog.value)?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', keydown)
  // Wait for removal so the closed dialog is excluded. A remaining modal owns
  // focus before the original page opener, including simultaneous mount cases.
  nextTick(() => {
    const dialogs = document.querySelectorAll('[data-cake-dialog]')
    const remaining = dialogs[dialogs.length - 1]
    if (remaining) {
      if (!remaining.contains(document.activeElement)) (focusable(remaining)[0] || remaining).focus()
    } else if (previousFocus?.isConnected) previousFocus.focus()
  })
})
</script>

<template>
  <div class="cake-overlay admin-overlay">
    <section ref="dialog" class="cake-dialog admin-dialog status-dialog" data-cake-dialog role="dialog" aria-modal="true" :aria-labelledby="`${id}-title`" :aria-describedby="description ? `${id}-description` : undefined" :aria-busy="blocked" tabindex="-1">
      <h2 :id="`${id}-title`">{{ title }}</h2>
      <p v-if="description" :id="`${id}-description`">{{ description }}</p>
      <slot />
      <p v-if="error" class="operation-error" role="alert">{{ error }}</p>
      <ul v-if="messages.length" :id="`${id}-errors`" class="cake-field-errors field-errors" role="alert"><li v-for="(message, index) in messages" :key="index">{{ message }}</li></ul>
      <div class="dialog-actions">
        <button type="button" :disabled="blocked" @click="cancel">{{ cancelLabel }}</button>
        <button type="button" class="primary-button" :disabled="blocked || disabled" @click="confirm">{{ blocked ? busyLabel : confirmLabel }}</button>
      </div>
    </section>
  </div>
</template>
