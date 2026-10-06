<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatCurrency, formatDate } from '../../lib/formatters'
import type { InvoiceItem } from '../../../../shared/types'

const props = defineProps<{
  invoice: Record<string, unknown> | null
}>()

const items = ref<InvoiceItem[]>([])
const loadingItems = ref(false)

watch(
  () => props.invoice?.id,
  async (invoiceId) => {
    items.value = []
    if (!invoiceId) return

    loadingItems.value = true
    try {
      items.value = await window.api.invoiceItems.list(invoiceId as number)
    } catch {
      items.value = []
    } finally {
      loadingItems.value = false
    }
  },
  { immediate: true }
)

const previewItems = computed(() => items.value.slice(0, 4))
const hasMoreItems = computed(() => items.value.length > 4)

const customerLabel = computed(() => {
  if (!props.invoice) return null
  return (
    (props.invoice._customerName as string | undefined) ||
    `Kunde #${props.invoice.customer_id as number}`
  )
})

const invoiceIdLabel = computed(() => {
  if (!props.invoice) return null
  return `Rechnung #${props.invoice.id as number}`
})
</script>

<template>
  <section v-if="invoice" class="space-y-3">
    <div class="grid grid-cols-2 gap-2 text-label text-ink-2">
      <div class="rounded-md border border-line-subtle bg-surface px-2.5 py-2">
        <span class="text-ink-3">Kunde</span>
        <div class="font-medium text-ink truncate mt-0.5">{{ customerLabel }}</div>
      </div>
      <div class="rounded-md border border-line-subtle bg-surface px-2.5 py-2">
        <span class="text-ink-3">ID</span>
        <div class="font-medium text-ink mt-0.5">{{ invoiceIdLabel }}</div>
      </div>
      <div class="rounded-md border border-line-subtle bg-surface px-2.5 py-2">
        <span class="text-ink-3">Fällig am</span>
        <div class="font-medium text-ink mt-0.5">
          {{ formatDate(invoice.due_date as string | null) }}
        </div>
      </div>
      <div class="rounded-md border border-line-subtle bg-surface px-2.5 py-2">
        <span class="text-ink-3">Total</span>
        <div class="font-semibold tabular-nums text-ink mt-0.5">
          {{ formatCurrency(invoice.total as number) }}
        </div>
      </div>
    </div>

    <div>
      <div class="text-label font-semibold text-ink-3 mb-2">Positionen</div>
      <div v-if="loadingItems" class="space-y-1.5">
        <div v-for="i in 3" :key="i" class="h-6 rounded-sm bg-hover animate-pulse" />
      </div>
      <div v-else-if="previewItems.length > 0" class="space-y-1.5">
        <div
          v-for="item in previewItems"
          :key="item.id"
          class="flex items-start justify-between gap-2 rounded-md border border-line-subtle px-2.5 py-2"
        >
          <div class="min-w-0">
            <div class="text-small text-ink truncate">{{ item.description }}</div>
            <div class="text-label text-ink-3 mt-0.5">
              {{ item.quantity }}{{ item.unit ? ` ${item.unit}` : '' }}
            </div>
          </div>
          <div class="text-small font-medium tabular-nums text-ink shrink-0">
            {{ formatCurrency(item.quantity * item.unit_price) }}
          </div>
        </div>
        <div v-if="hasMoreItems" class="text-label text-ink-3">
          +{{ items.length - 4 }} weitere Positionen
        </div>
      </div>
      <div v-else class="text-small text-ink-3">Keine Positionen.</div>
    </div>

    <div
      v-if="invoice.notes"
      class="rounded-md border border-line-subtle bg-surface p-3 text-small text-ink-2 leading-relaxed"
    >
      {{ invoice.notes as string }}
    </div>
  </section>
</template>
