<script setup lang="ts">
import { computed } from 'vue'
import Badge from './Badge.vue'

const props = defineProps<{
  paymentStatus?: string | null
  transactionType?: string | null
}>()

const label = computed(() => {
  const type = props.transactionType || ''
  if (type === 'private_einlage' || type === 'private_entnahme') return 'Privat'

  const status = props.paymentStatus || 'paid'
  if (status === 'to_pay') return 'Zu bezahlen'
  if (status === 'overdue') return 'Ueberfaellig'
  if (status === 'open') return 'Offen'
  return 'Bezahlt'
})

const variant = computed<'success' | 'warning' | 'danger' | 'neutral'>(() => {
  const type = props.transactionType || ''
  if (type === 'private_einlage' || type === 'private_entnahme') return 'neutral'

  const status = props.paymentStatus || 'paid'
  if (status === 'to_pay') return 'warning'
  if (status === 'overdue') return 'danger'
  if (status === 'open') return 'neutral'
  return 'success'
})
</script>

<template>
  <Badge :variant="variant">{{ label }}</Badge>
</template>
