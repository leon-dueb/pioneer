<script setup lang="ts">
// Task 9 (Pioneer refinement): thin route wrapper around InvoiceEditor.vue (the actual one-page
// editor). Keeps the three route paths that used to render the old 4-step wizard working exactly
// as before: /invoices/new, /invoices/:id/edit, /buchung/rechnung/neu (router.ts, untouched here).
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Invoice } from '../../../../shared/types'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/button/Button.vue'
import InvoiceEditor from '../../components/invoices/InvoiceEditor.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'

const route = useRoute()
const router = useRouter()

const invoiceId = computed(() => {
  const raw = route.params.id
  if (!raw) return null
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
})

const isEditMode = computed(() => invoiceId.value !== null)

const timeDraftKey = computed(() => {
  if (isEditMode.value) return null
  return typeof route.query.timeDraft === 'string' ? route.query.timeDraft : null
})

// Preserved exactly from the old wizard: callers (Invoices.vue, TimeTracking.vue,
// Transactions.vue's quick-action, TransactionCreatePage.vue) pass ?source=... to control where
// "Zurück"/"Abbrechen" and the post-save redirect land.
const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  if (isEditMode.value) return 'invoices'
  if (route.path.startsWith('/invoices')) return 'invoices'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'transactions') return '/transactions'
  if (source.value === 'dashboard') return '/dashboard'
  return '/invoices'
})

const onCancel = () => {
  router.push(backTarget.value)
}

// "Return to the selected record after save" (design spec / Task 9 checklist): when the
// destination is the invoice list, carry the saved invoice's id as ?select= so Invoices.vue can
// re-select it instead of just landing on an unfocused list.
const onSaved = (invoice: Invoice) => {
  if (backTarget.value === '/invoices') {
    router.push({ path: '/invoices', query: { select: `invoice-${invoice.id}` } })
    return
  }
  router.push(backTarget.value)
}
</script>

<template>
  <PageShell
    :title="isEditMode ? 'Rechnung bearbeiten' : 'Neue Rechnung'"
    subtitle="Kunde, Rechnungsdaten und Positionen auf einer Seite."
    narrow
  >
    <template #actions>
      <Button variant="secondary" @click="onCancel">Zurück</Button>
    </template>

    <InvoiceEditor
      :invoice-id="invoiceId"
      :time-draft-key="timeDraftKey"
      @saved="onSaved"
      @cancel="onCancel"
    />
  </PageShell>
</template>
