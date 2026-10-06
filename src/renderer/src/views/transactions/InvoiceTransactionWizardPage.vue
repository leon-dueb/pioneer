<script setup lang="ts">
// Thin route wrapper around InvoiceEditor.vue (the actual one-page editor) for /invoices/new and
// /invoices/:id/edit.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Invoice } from '../../../../shared/types'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/Button.vue'
import InvoiceEditor from '../../components/invoices/InvoiceEditor.vue'
import { useShortcut } from '../../composables/useShortcuts'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'time-tracking'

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

// Callers may pass ?source=... to control where "Zurück"/"Abbrechen" and the post-save redirect
// land; without it the page returns to the invoice list.
const source = computed<SourceType>(() => {
  // Billing time entries starts here from Zeiterfassung, which is where it should end.
  if (timeDraftKey.value || route.query.source === 'time-tracking') return 'time-tracking'
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (isEditMode.value) return 'invoices'
  if (route.path.startsWith('/invoices')) return 'invoices'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'time-tracking') return '/time-tracking'
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'transactions') return '/transactions'
  return '/invoices'
})

const onCancel = () => {
  router.push(backTarget.value)
}

// Return to the saved record: when the
// destination is the invoice list, carry the saved invoice's id as ?select= so Invoices.vue can
// re-select it instead of just landing on an unfocused list.
const onSaved = (invoice: Invoice) => {
  if (backTarget.value === '/invoices') {
    router.push({ path: '/invoices', query: { select: `invoice-${invoice.id}` } })
    return
  }
  router.push(backTarget.value)
}

useShortcut('back', onCancel)
</script>

<template>
  <PageShell
    :title="isEditMode ? 'Rechnung bearbeiten' : 'Neue Rechnung'"
    subtitle="Kunde, Rechnungsdaten und Positionen auf einer Seite."
    narrow
  >
    <template #actions>
      <Button @click="onCancel">Zurück</Button>
    </template>

    <InvoiceEditor
      :invoice-id="invoiceId"
      :time-draft-key="timeDraftKey"
      @saved="onSaved"
      @cancel="onCancel"
    />
  </PageShell>
</template>
