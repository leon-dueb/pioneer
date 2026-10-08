<script setup lang="ts">
// The Einnahmen inspector for an invoice: one main action per state (create a draft, record the
// payment of an open one, open the PDF of a paid one), everything else in the "…" menu. Only the
// project is edited inline; the status changes through those actions.
import { computed, ref } from 'vue'
import {
  PhArrowCounterClockwise,
  PhDotsThree,
  PhPencilSimple,
  PhProhibit,
  PhTrash
} from '@phosphor-icons/vue'
import type { Invoice, Project } from '../../../../shared/types'
import { formatAmount, formatDate } from '../../lib/formatters'
import { incomeStatusPill, type IncomeRow } from '../../lib/income-list'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import Inspector from '../ui/Inspector.vue'
import InspectorSection from '../ui/InspectorSection.vue'
import Facts, { type Fact } from '../ui/Facts.vue'
import Menu, { type MenuEntry } from '../ui/Menu.vue'
import IconButton from '../ui/IconButton.vue'
import Button from '../ui/Button.vue'
import StatusPill from '../ui/StatusPill.vue'
import CopyText from '../ui/CopyText.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import PaymentDialog from './PaymentDialog.vue'
import InvoiceItemsSummary from './InvoiceItemsSummary.vue'
import InvoicePdfPreview from './InvoicePdfPreview.vue'
import { useInvoiceDocuments } from './invoice-documents'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  row: IncomeRow & { invoice: Invoice }
  projects: Project[]
  /** Date of the recorded payment, when there is one. */
  paidOn: string | null
}>()

const emit = defineEmits<{
  close: []
  updated: [invoice: Invoice]
  /** Open the editor (generated) or the import form (imported). */
  edit: []
  delete: []
}>()

const dialog = useDialog()
const { showError, showSuccess, showMilestone } = useFeedback()
const documents = useInvoiceDocuments()

const busy = ref(false)
const showPayment = ref(false)
const menuOpen = ref(false)

const invoice = computed(() => props.row.invoice)
const status = computed(() => props.row.status)
const isOpen = computed(() => ['sent', 'due_soon', 'overdue'].includes(status.value))
const pill = computed(() => incomeStatusPill(status.value, invoice.value.due_date))

/** Matches what the services allow: paid and cancelled invoices are read-only. */
const canEdit = computed(() => status.value !== 'paid' && status.value !== 'cancelled')
/** The trash takes drafts and cancelled invoices; sent ones must be cancelled first. */
const canDelete = computed(() => status.value === 'draft' || status.value === 'cancelled')

const projectOptions = computed<InlineSelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...props.projects.map((project) => ({ value: project.id, label: project.name }))
])

const facts = computed<Fact[]>(() => [
  { label: 'Kunde', value: props.row.customer },
  { label: 'Datum', value: formatDate(invoice.value.date), numeric: true },
  { label: 'Fällig am', value: formatDate(invoice.value.due_date), numeric: true },
  ...(props.paidOn
    ? [{ label: 'Bezahlt am', value: formatDate(props.paidOn), numeric: true }]
    : []),
  ...(props.row.imported && invoice.value.external_number
    ? [{ label: 'Pioneer-Nr.', value: invoice.value.number, mono: true }]
    : []),
  { key: 'project', label: 'Projekt' }
])

async function run(task: () => Promise<Invoice>, done: string): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    emit('updated', await task())
    showSuccess(done)
  } catch (error) {
    showError(errorMessage(error))
  } finally {
    busy.value = false
  }
}

// An imported invoice keeps its own PDF; finalising it only reopens it (e.g. after an undone
// storno), so it must not promise a generated PDF with QR-Rechnung.
const finaliseLabel = computed(() =>
  props.row.imported ? 'Als offen markieren' : 'Rechnung erstellen'
)

async function finalise(): Promise<void> {
  const ok = await dialog.confirm(
    props.row.imported
      ? {
          title: 'Als offen markieren?',
          message:
            'Die Rechnung gilt danach wieder als versendet und zählt zu deinen Einnahmen. Das importierte PDF bleibt, wie es ist.',
          confirmText: 'Als offen markieren',
          cancelText: 'Abbrechen'
        }
      : {
          title: 'Rechnung erstellen?',
          message:
            'Pioneer erzeugt das PDF mit QR-Rechnung und markiert die Rechnung als versendet. Danach zählt sie zu deinen Einnahmen.',
          confirmText: 'Rechnung erstellen',
          cancelText: 'Abbrechen'
        }
  )
  if (!ok) return
  await run(
    () => window.api.invoices.markSent(invoice.value.id),
    props.row.imported
      ? `Rechnung ${invoice.value.number} ist wieder offen.`
      : `Rechnung ${invoice.value.number} erstellt.`
  )
}

async function cancelInvoice(): Promise<void> {
  const ok = await dialog.confirm({
    title: `Rechnung ${props.row.number} stornieren?`,
    message:
      'Sie zählt danach nicht mehr zu deinen Einnahmen. Mit «Storno aufheben» wird sie wieder zum Entwurf.',
    confirmText: 'Stornieren',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return
  await run(() => window.api.invoices.cancel(invoice.value.id), 'Rechnung storniert.')
}

async function undoPayment(): Promise<void> {
  const ok = await dialog.confirm({
    title: 'Zahlung rückgängig machen?',
    message: 'Die Zahlungsbuchung wird entfernt und die Rechnung ist wieder offen.',
    confirmText: 'Zahlung rückgängig machen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!ok) return
  await run(() => window.api.invoices.undoPayment(invoice.value.id), 'Zahlung rückgängig gemacht.')
}

async function recordPayment(payload: {
  date: string
  account: 'business' | 'private'
  notes: string | null
}): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    const result = await window.api.invoices.markPaid(invoice.value.id, {
      date: payload.date,
      account: payload.account,
      notes: payload.notes ?? undefined
    })
    showPayment.value = false
    emit('updated', result.invoice)
    showMilestone('Bezahlt. So soll es sein.')
  } catch (error) {
    showError(`Zahlung konnte nicht erfasst werden: ${errorMessage(error)}`)
  } finally {
    busy.value = false
  }
}

const projectSaving = ref(false)
async function updateProject(value: string): Promise<void> {
  if (projectSaving.value) return
  projectSaving.value = true
  try {
    emit(
      'updated',
      await window.api.invoices.update(invoice.value.id, { project_id: value || null })
    )
  } catch (error) {
    showError(`Projekt konnte nicht gespeichert werden: ${errorMessage(error)}`)
  } finally {
    projectSaving.value = false
  }
}

const menuItems = computed<MenuEntry[]>(() => {
  const entries: MenuEntry[] = []
  if (canEdit.value) {
    entries.push({ label: 'Bearbeiten', icon: PhPencilSimple, onSelect: () => emit('edit') })
  }
  if (status.value === 'paid') {
    entries.push({
      label: 'Zahlung rückgängig machen',
      icon: PhArrowCounterClockwise,
      onSelect: () => void undoPayment()
    })
  }
  if (status.value === 'draft' || isOpen.value) {
    entries.push({ label: 'Stornieren', icon: PhProhibit, onSelect: () => void cancelInvoice() })
  }
  if (status.value === 'cancelled') {
    entries.push({
      label: 'Storno aufheben',
      icon: PhArrowCounterClockwise,
      onSelect: () =>
        void run(() => window.api.invoices.uncancel(invoice.value.id), 'Storno aufgehoben.')
    })
  }
  if (entries.length > 0) entries.push({ separator: true })
  entries.push(...documents.menuEntries(invoice.value.id))
  if (canDelete.value) {
    entries.push(
      { separator: true },
      {
        label: 'Löschen',
        icon: PhTrash,
        danger: true,
        shortcut: '⌫',
        onSelect: () => emit('delete')
      }
    )
  }
  return entries
})
</script>

<template>
  <Inspector :title="`Rechnung ${row.number}`" @close="emit('close')">
    <template #title>
      <span class="block truncate">{{ row.customer || 'Ohne Kunde' }}</span>
      <span class="block text-label font-normal text-ink-2">
        <CopyText :text="row.number" label="Rechnungsnummer kopieren" />
      </span>
    </template>

    <template #primary>
      <Button v-if="status === 'draft'" :loading="busy" @click="finalise">
        {{ finaliseLabel }}
      </Button>
      <Button v-else-if="isOpen" :disabled="busy" @click="showPayment = true">
        Zahlung erfassen
      </Button>
      <Button v-else-if="status === 'paid'" @click="documents.openPdf(invoice.id)">
        PDF öffnen
      </Button>
    </template>

    <template #actions>
      <Menu v-model:open="menuOpen" :items="menuItems" align="end">
        <template #trigger>
          <IconButton :icon="PhDotsThree" label="Weitere Aktionen" size="sm" />
        </template>
      </Menu>
    </template>

    <InspectorSection>
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-figure font-medium text-ink tabular">
          <span class="text-heading font-normal text-ink-3">CHF</span>
          {{ formatAmount(invoice.total) }}
        </p>
        <StatusPill :variant="pill.variant">{{ pill.label }}</StatusPill>
      </div>
      <p v-if="row.description" class="mt-2 text-body text-ink-2">{{ row.description }}</p>
    </InspectorSection>

    <InspectorSection>
      <Facts :items="facts">
        <template #value-project>
          <InlineSelect
            :model-value="invoice.project_id ?? ''"
            :options="projectOptions"
            align="end"
            :disabled="projectSaving || status === 'paid'"
            @update:model-value="updateProject"
          />
        </template>
      </Facts>
    </InspectorSection>

    <InspectorSection v-if="!row.imported" title="Positionen">
      <InvoiceItemsSummary :invoice-id="invoice.id" :revision="invoice.content_revision" />
    </InspectorSection>

    <InspectorSection v-if="invoice.notes" title="Notizen">
      <p class="text-small whitespace-pre-line text-ink-2">{{ invoice.notes }}</p>
    </InspectorSection>

    <InspectorSection>
      <InvoicePdfPreview
        :invoice-id="invoice.id"
        :revision="invoice.content_revision"
        @open="documents.openPdf(invoice.id)"
      />
    </InspectorSection>

    <PaymentDialog
      v-if="showPayment"
      :number="row.number"
      :customer="row.customer"
      :amount="invoice.total"
      :saving="busy"
      @close="showPayment = false"
      @save="recordPayment"
    />
  </Inspector>
</template>
