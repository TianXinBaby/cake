<script setup>
import Card from '../ui/Card.vue'
import Amount from './Amount.vue'
defineProps({ label: { type: String, required: true }, value: { type: [String, Number], default: null }, money: Boolean, description: { type: String, default: '' } })
</script>

<template>
  <Card class="cake-stat-card"><span>{{ label }}</span><p class="cake-stat-value"><Amount v-if="money" :value="value" /><strong v-else>{{ value ?? '—' }}</strong></p><p v-if="description" class="cake-field-hint">{{ description }}</p><slot /></Card>
</template>
