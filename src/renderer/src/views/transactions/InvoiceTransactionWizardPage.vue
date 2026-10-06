<script setup lang="ts">
// Route wrapper around InvoiceEditor.vue for /invoices/new and /invoices/:id/edit: reads the
// route and decides where the editor returns to.
//
// /invoices/new?customer=<id> preselects the customer. Billing time entries (TimeTracking.vue)
// arrives with ?timeDraft=<sessionStorage key> (and ?source=time-tracking); that editor returns
// to /time-tracking whether the invoice was saved or not. Everything else returns to the
// Einnahmen list, selecting the saved invoice.
import { computed } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import type { Invoice } from '../../../../shared/types'
import InvoiceEditor from '../../components/invoices/InvoiceEditor.vue'

const route = useRoute()
const router = useRouter()

function queryNumber(value: unknown): number | null {
  const id = typeof value === 'string' ? Number(value) : NaN
  return Number.isInteger(id) && id > 0 ? id : null
}

const invoiceId = computed(() => queryNumber(route.params.id))

const timeDraftKey = computed(() =>
  invoiceId.value === null && typeof route.query.timeDraft === 'string'
    ? route.query.timeDraft
    : null
)
const customerId = computed(() => queryNumber(route.query.customer))

const fromTimeTracking = computed(
  () => route.query.source === 'time-tracking' || timeDraftKey.value !== null
)

const back = computed<RouteLocationRaw>(() => {
  if (fromTimeTracking.value) return '/time-tracking'
  if (invoiceId.value !== null) {
    return { path: '/invoices', query: { select: `invoice-${invoiceId.value}` } }
  }
  return '/invoices'
})

function onSaved(invoice: Invoice): void {
  if (fromTimeTracking.value) {
    void router.push('/time-tracking')
    return
  }
  void router.push({ path: '/invoices', query: { select: `invoice-${invoice.id}` } })
}

// Imported invoices are edited in the import form, next to their PDF.
function onImported(id: number): void {
  void router.replace({ path: '/income/import', query: { invoice: String(id) } })
}
</script>

<template>
  <InvoiceEditor
    :invoice-id="invoiceId"
    :time-draft-key="timeDraftKey"
    :customer-id="customerId"
    :back="back"
    @saved="onSaved"
    @imported="onImported"
  />
</template>
