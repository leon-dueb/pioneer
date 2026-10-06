<script setup lang="ts">
// The line items of a generated invoice, condensed for the inspector.
import { computed, ref, watch } from 'vue'
import { formatAmount } from '../../lib/formatters'
import type { InvoiceItem } from '../../../../shared/types'

const props = defineProps<{
  invoiceId: number
  /** Reloads the items when the invoice was edited. */
  revision: number
}>()

const VISIBLE = 5

const items = ref<InvoiceItem[]>([])
const loading = ref(false)

watch(
  () => `${props.invoiceId}:${props.revision}`,
  async () => {
    loading.value = true
    try {
      items.value = await window.api.invoiceItems.list(props.invoiceId)
    } catch {
      items.value = []
    } finally {
      loading.value = false
    }
  },
  { immediate: true }
)

const visible = computed(() => items.value.slice(0, VISIBLE))
const hidden = computed(() => Math.max(0, items.value.length - VISIBLE))

function quantity(item: InvoiceItem): string {
  const amount = Number.isInteger(item.quantity)
    ? String(item.quantity)
    : formatAmount(item.quantity).replace(/0$/, '')
  return item.unit ? `${amount} ${item.unit}` : amount
}
</script>

<template>
  <p v-if="loading && items.length === 0" class="text-small text-ink-3">Lädt…</p>
  <p v-else-if="items.length === 0" class="text-small text-ink-3">Keine Positionen.</p>
  <ul v-else class="flex flex-col gap-1.5 text-small">
    <li v-for="item in visible" :key="item.id" class="flex items-baseline gap-3">
      <span class="min-w-0 flex-1 truncate text-ink">{{ item.description }}</span>
      <span class="shrink-0 text-ink-3 tabular">{{ quantity(item) }}</span>
      <span class="w-24 shrink-0 text-right text-ink tabular">
        {{ formatAmount(item.quantity * item.unit_price) }}
      </span>
    </li>
    <li v-if="hidden > 0" class="text-ink-3">
      {{ hidden === 1 ? 'Eine weitere Position' : `${hidden} weitere Positionen` }}
    </li>
  </ul>
</template>
