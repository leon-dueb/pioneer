<script setup lang="ts">
// Income from a PDF: the document on the left, what Pioneer should book on the right. A new import
// goes through invoices.importPdf (SHA-256 dedup, staged file write; see income-import.ts) and
// never needs an OCR key or a customer address.
//
// With ?invoice=<id> the same form corrects an imported invoice: invoices.updateImported changes
// its metadata and keeps the PDF, or invoices.replaceImportedPdf when a new file was dropped.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { PhArrowsClockwise } from '@phosphor-icons/vue'
import type { Customer, Invoice } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useToast } from '../../composables/useToast'
import { useDialog } from '../../composables/useDialog'
import { useShortcut } from '../../composables/useShortcuts'
import { refreshTrashCount } from '../../composables/useTrashCount'
import { takePendingFile, usePendingFile } from '../../composables/usePendingFile'
import { resolveImportOutcome } from '../../lib/import-outcome'
import { formatAmount } from '../../lib/formatters'
import { todayIso } from '../../lib/dates'
import { selectableCustomers } from '../../lib/customer-options'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/Button.vue'
import Field from '../../components/ui/Field.vue'
import Input from '../../components/ui/Input.vue'
import Combobox from '../../components/ui/Combobox.vue'
import DatePicker from '../../components/ui/DatePicker.vue'
import Checkbox from '../../components/ui/Checkbox.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import DropZone from '../../components/ui/DropZone.vue'
import CustomerSheet from '../../components/customers/CustomerSheet.vue'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const toast = useToast()
const dialog = useDialog()

const saveKbd = window.appShell.platform === 'darwin' ? '⌘S' : 'Ctrl S'

const editId = computed(() => {
  const id = Number(route.query.invoice)
  return Number.isInteger(id) && id > 0 ? id : null
})
const isEditMode = computed(() => editId.value !== null)

const loading = ref(true)
const saving = ref(false)
const customers = ref<Customer[]>([])
const showCustomerModal = ref(false)
const existing = ref<Invoice | null>(null)

const selectedFile = ref<File | null>(null)
const fileUrl = ref<string | null>(null)
const storedPdfUrl = ref<string | null>(null)
const replacing = ref(false)

// Set right before a save navigates away, so the leave guard lets it through.
let leaving = false

const emptyForm = () => ({
  customer_id: null as number | null,
  description: '',
  date: todayIso(),
  due_date: '',
  amount: 0,
  external_number: '',
  foreignCurrency: false,
  chfConfirmed: false,
  alreadyPaid: false,
  paymentDate: todayIso(),
  paymentAccount: 'business' as 'business' | 'private'
})
const form = ref(emptyForm())

const isGeminiConfigured = ref(false)
const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)

const customerOptions = computed(() =>
  selectableCustomers(customers.value, existing.value?.customer_id).map((customer) => ({
    value: customer.id,
    label: customer.name
  }))
)

const readOnlyReason = computed(() => {
  if (existing.value?.status === 'paid') {
    return 'Bezahlte Rechnungen sind schreibgeschützt. Mach zuerst die Zahlung rückgängig.'
  }
  if (existing.value?.status === 'cancelled') {
    return 'Stornierte Rechnungen sind schreibgeschützt. Heb zuerst das Storno auf.'
  }
  return null
})

const canSave = computed(() => {
  if (saving.value || readOnlyReason.value) return false
  if (!isEditMode.value && !selectedFile.value) return false
  if (!form.value.customer_id || !form.value.date) return false
  if (!(Number(form.value.amount) > 0)) return false
  if (!form.value.chfConfirmed) return false
  if (!isEditMode.value && form.value.alreadyPaid && !form.value.paymentDate) return false
  return true
})

/** The document on the left: a newly chosen file, else the stored one. */
const documentUrl = computed(() => fileUrl.value ?? storedPdfUrl.value)
const showDropZone = computed(() => !documentUrl.value || replacing.value)

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      const base64 = typeof result === 'string' ? result.split(',')[1] : undefined
      if (!base64) return reject(new Error('Die Datei liess sich nicht lesen.'))
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.readAsDataURL(file)
  })
}

function reason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

function onCustomerCreated(customer: Customer): void {
  customers.value = [...customers.value, customer]
  form.value.customer_id = customer.id
  showCustomerModal.value = false
}

async function runOCR(): Promise<void> {
  if (!selectedFile.value) return
  ocrError.value = null
  ocrInfo.value = null
  isOCRScanning.value = true
  try {
    const base64 = await fileToBase64(selectedFile.value)
    const result = await window.api.ocr.scanReceiptBuffer({ base64, mimeType: 'application/pdf' })
    if (result.date) form.value.date = result.date
    if (result.amount !== null) form.value.amount = result.amount
    const description = result.description || result.vendor
    if (description) form.value.description = description
    if (result.foreignCurrency) form.value.foreignCurrency = true
    ocrInfo.value = 'Die Felder sind aus dem PDF vorgeschlagen. Prüf sie kurz.'
  } catch (error) {
    ocrError.value = `Auslesen fehlgeschlagen: ${reason(error)}`
  } finally {
    isOCRScanning.value = false
  }
}

function goToList(invoiceId: number): Promise<unknown> {
  leaving = true
  return router.push({ path: '/invoices', query: { select: `invoice-${invoiceId}` } })
}

const metadata = computed(() => ({
  customer_id: form.value.customer_id!,
  date: form.value.date,
  due_date: form.value.due_date || null,
  amount: Number(form.value.amount),
  description: form.value.description || selectedFile.value?.name || '',
  external_number: form.value.external_number || null,
  confirmedChf: form.value.chfConfirmed
}))

async function saveEdit(id: number): Promise<void> {
  if (selectedFile.value) {
    const base64 = await fileToBase64(selectedFile.value)
    await window.api.invoices.replaceImportedPdf(id, {
      ...metadata.value,
      pdf: { name: selectedFile.value.name, base64 },
      payment: null
    })
  } else {
    await window.api.invoices.updateImported(id, metadata.value)
  }
  showSuccess('Rechnung gespeichert.')
  await goToList(id)
}

async function importNew(file: File): Promise<void> {
  const base64 = await fileToBase64(file)
  const result = await window.api.invoices.importPdf({
    ...metadata.value,
    pdf: { name: file.name, base64 },
    payment: form.value.alreadyPaid
      ? { date: form.value.paymentDate, account: form.value.paymentAccount, notes: undefined }
      : null
  })

  const trashItems = await window.api.trash.list().catch(() => [])
  const outcome = resolveImportOutcome(result, trashItems)

  if (outcome.kind === 'created') {
    showSuccess('Rechnung importiert.')
    await goToList(outcome.invoiceId)
  } else if (outcome.kind === 'duplicate-active') {
    toast.info('Dieses PDF ist schon importiert. Du siehst die bestehende Rechnung.')
    await goToList(outcome.invoiceId)
  } else if (outcome.kind === 'duplicate-deleted-restorable') {
    const { invoiceId, batchId } = outcome
    toast.show('info', 'Dieses PDF ist schon importiert und liegt im Papierkorb.', {
      label: 'Wiederherstellen',
      run: async () => {
        const restored = await window.api.trash.restore(batchId)
        if (!restored.restored) throw new Error(restored.reason)
        void refreshTrashCount()
        await goToList(invoiceId)
      }
    })
  } else {
    showError(
      'Dieses PDF wurde schon importiert und danach endgültig gelöscht. Schau im Papierkorb nach.'
    )
  }
}

async function submit(): Promise<void> {
  if (!canSave.value) return
  saving.value = true
  try {
    if (editId.value !== null) await saveEdit(editId.value)
    else if (selectedFile.value) await importNew(selectedFile.value)
  } catch (error) {
    showError(
      isEditMode.value
        ? `Rechnung konnte nicht gespeichert werden: ${reason(error)}`
        : `PDF konnte nicht importiert werden: ${reason(error)}`
    )
  } finally {
    saving.value = false
  }
}

watch(selectedFile, (file) => {
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  fileUrl.value = file ? URL.createObjectURL(file) : null
  if (file) replacing.value = false
})

let unmounted = false
onBeforeUnmount(() => {
  unmounted = true
  if (fileUrl.value) URL.revokeObjectURL(fileUrl.value)
  if (storedPdfUrl.value) URL.revokeObjectURL(storedPdfUrl.value)
})

// A drop meant for a new import waits while a correction is open; the route update below
// switches to the new import and picks it up then.
usePendingFile(
  'income',
  (file) => (selectedFile.value = file),
  () => !isEditMode.value
)

let initialForm = JSON.stringify(form.value)
const hasUnsavedChanges = computed(
  () => !!selectedFile.value || JSON.stringify(form.value) !== initialForm
)

async function confirmDiscard(): Promise<boolean> {
  if (leaving || !hasUnsavedChanges.value) return true
  return await dialog.confirm({
    title: 'Änderungen verwerfen?',
    message: isEditMode.value
      ? 'Deine Korrekturen sind noch nicht gespeichert.'
      : 'Der Import ist noch nicht gespeichert.',
    confirmText: 'Verwerfen',
    cancelText: 'Weiter bearbeiten',
    variant: 'danger'
  })
}

onBeforeRouteLeave(confirmDiscard)

// /income/import?invoice=5 → /income/import (e.g. a PDF dropped on the sidebar) keeps this
// component; ask like a leave would, then start over for the new target.
onBeforeRouteUpdate(async (to, from) => {
  if (to.query.invoice === from.query.invoice) return true
  return await confirmDiscard()
})

async function loadExisting(id: number): Promise<void> {
  const invoice = await window.api.invoices.get(id)
  if (editId.value !== id) return
  if (!invoice || invoice.source !== 'imported') {
    showError('Diese importierte Rechnung gibt es nicht mehr. Vielleicht liegt sie im Papierkorb.')
    leaving = true
    await router.replace('/invoices')
    return
  }
  existing.value = invoice
  form.value = {
    ...form.value,
    customer_id: invoice.customer_id,
    description: invoice.description ?? '',
    date: invoice.date,
    due_date: invoice.due_date ?? '',
    amount: invoice.total,
    external_number: invoice.external_number ?? '',
    // It was confirmed at import; changing the amount asks again.
    chfConfirmed: true
  }
  try {
    const pdf = await window.api.documents.getInvoicePdf(id)
    if (pdf.dataUrl) {
      const bytes = Uint8Array.from(atob(pdf.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
      // The page may have closed while the PDF loaded; nothing would revoke the URL then.
      if (unmounted || editId.value !== id) URL.revokeObjectURL(url)
      else storedPdfUrl.value = url
    }
  } catch (error) {
    showError(
      `Das gespeicherte PDF fehlt: ${reason(error)} Leg eine neue Datei ab, um es zu ersetzen.`
    )
  }
}

watch(
  () => form.value.amount,
  (amount) => {
    if (existing.value && Number(amount) !== existing.value.total) form.value.chfConfirmed = false
  }
)

async function loadTarget(): Promise<void> {
  if (editId.value !== null) await loadExisting(editId.value)
  initialForm = JSON.stringify(form.value)
}

onMounted(async () => {
  try {
    const [customerList, gemini] = await Promise.all([
      window.api.customers.list(),
      window.api.settings.getGeminiKeyStatus()
    ])
    customers.value = customerList
    isGeminiConfigured.value = gemini.configured
    await loadTarget()
  } catch (error) {
    showError(`Daten konnten nicht geladen werden: ${reason(error)}`)
  } finally {
    loading.value = false
  }
})

watch(editId, async () => {
  leaving = false
  existing.value = null
  selectedFile.value = null
  replacing.value = false
  if (storedPdfUrl.value) URL.revokeObjectURL(storedPdfUrl.value)
  storedPdfUrl.value = null
  ocrError.value = null
  ocrInfo.value = null
  form.value = emptyForm()
  loading.value = true
  try {
    await loadTarget()
    // Only now, so the reset above can't clear a file dropped for this new import.
    if (!isEditMode.value) {
      const file = takePendingFile('income')
      if (file) selectedFile.value = file
    }
  } catch (error) {
    showError(`Daten konnten nicht geladen werden: ${reason(error)}`)
  } finally {
    loading.value = false
  }
})

const back = computed(() =>
  editId.value !== null
    ? { path: '/invoices', query: { select: `invoice-${editId.value}` } }
    : '/invoices'
)

const paidOptions: { value: 'open' | 'paid'; label: string }[] = [
  { value: 'open', label: 'Noch offen' },
  { value: 'paid', label: 'Schon bezahlt' }
]
const accountOptions: { value: 'business' | 'private'; label: string }[] = [
  { value: 'business', label: 'Geschäftskonto' },
  { value: 'private', label: 'Privatkonto' }
]

useShortcut('save', () => void submit())
useShortcut('back', () => void router.push(back.value))
</script>

<template>
  <PageShell
    :title="
      isEditMode
        ? `Rechnung ${existing?.external_number || existing?.number || ''}`
        : 'PDF importieren'
    "
    :back="back"
    fill
  >
    <template #actions>
      <Button
        variant="signal"
        :kbd="saveKbd"
        :disabled="!canSave"
        :loading="saving"
        @click="submit"
      >
        {{ isEditMode ? 'Speichern' : 'Rechnung importieren' }}
      </Button>
    </template>

    <p v-if="loading" class="py-6 text-small text-ink-3">Lädt…</p>

    <div v-else class="flex min-h-0 flex-1 gap-8">
      <section class="flex min-w-0 flex-1 flex-col gap-3 py-6" aria-label="Dokument">
        <div v-if="showDropZone" class="flex flex-col gap-3">
          <DropZone v-model="selectedFile" accept=".pdf" />
          <Button
            v-if="replacing"
            variant="ghost"
            size="sm"
            class="self-start"
            @click="replacing = false"
          >
            Abbrechen
          </Button>
        </div>
        <template v-else>
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 truncate text-small text-ink-2">
              {{ selectedFile?.name ?? 'Gespeichertes PDF' }}
            </p>
            <Button
              v-if="selectedFile && isGeminiConfigured"
              size="sm"
              variant="ghost"
              :loading="isOCRScanning"
              @click="runOCR"
            >
              Felder auslesen
            </Button>
            <Button
              size="sm"
              variant="ghost"
              :icon="PhArrowsClockwise"
              :disabled="!!readOnlyReason"
              @click="((selectedFile = null), (replacing = true))"
            >
              {{ isEditMode && !selectedFile ? 'PDF ersetzen' : 'Andere Datei' }}
            </Button>
          </div>
          <p v-if="ocrInfo" class="text-small text-ink-2" role="status">{{ ocrInfo }}</p>
          <p v-if="ocrError" class="text-small text-negative" role="alert">{{ ocrError }}</p>
          <div class="min-h-0 flex-1 overflow-hidden rounded-md border border-line bg-paper">
            <iframe
              :src="documentUrl ? `${documentUrl}#toolbar=0&navpanes=0` : undefined"
              class="block size-full border-0"
              title="PDF"
            />
          </div>
        </template>
      </section>

      <form
        class="flex w-sheet shrink-0 flex-col gap-4 overflow-y-auto py-6 pr-1"
        aria-label="Angaben"
        @submit.prevent="submit"
      >
        <p
          v-if="readOnlyReason"
          class="rounded-sm bg-caution-wash px-3 py-2 text-small text-caution"
          role="status"
        >
          {{ readOnlyReason }}
        </p>

        <Field label="Kunde" required>
          <Combobox
            v-model="form.customer_id"
            :options="customerOptions"
            placeholder="Kunde suchen…"
            add-label="Neuer Kunde…"
            :disabled="!!readOnlyReason"
            @add="showCustomerModal = true"
          />
        </Field>

        <Field label="Beschreibung">
          <Input
            v-model="form.description"
            placeholder="z.B. Webhosting September"
            :disabled="!!readOnlyReason"
          />
        </Field>

        <Field label="Rechnungsnummer" help="Die Nummer auf dem PDF, falls es eine hat.">
          <Input v-model="form.external_number" mono :disabled="!!readOnlyReason" />
        </Field>

        <div class="grid grid-cols-2 gap-4">
          <Field label="Rechnungsdatum" required>
            <DatePicker v-model="form.date" :disabled="!!readOnlyReason" />
          </Field>
          <Field label="Fällig am">
            <DatePicker v-model="form.due_date" clearable :disabled="!!readOnlyReason" />
          </Field>
        </div>

        <Field label="Betrag" required>
          <Input
            v-model.number="form.amount"
            amount
            type="number"
            min="0.01"
            step="0.05"
            :disabled="!!readOnlyReason"
          />
        </Field>

        <Checkbox v-model="form.foreignCurrency" :disabled="!!readOnlyReason">
          Das PDF lautet auf eine Fremdwährung. Trag oben den Betrag in CHF ein; Pioneer rechnet
          nicht um.
        </Checkbox>

        <div
          :class="
            form.foreignCurrency
              ? 'rounded-sm bg-caution-wash px-3 py-2.5 text-caution'
              : 'text-ink-2'
          "
        >
          <Checkbox v-model="form.chfConfirmed" :disabled="!!readOnlyReason">
            CHF
            <span class="font-semibold tabular">{{ formatAmount(Number(form.amount || 0)) }}</span>
            ist der richtige Betrag in Franken.
          </Checkbox>
        </div>

        <div v-if="!isEditMode" class="flex flex-col gap-3 border-t border-line-subtle pt-4">
          <Field label="Zahlung">
            <SegmentedControl
              :model-value="form.alreadyPaid ? 'paid' : 'open'"
              :options="paidOptions"
              @update:model-value="form.alreadyPaid = $event === 'paid'"
            />
          </Field>
          <div v-if="form.alreadyPaid" class="grid grid-cols-2 gap-4">
            <Field label="Eingegangen am" required>
              <DatePicker v-model="form.paymentDate" />
            </Field>
            <Field label="Konto">
              <SegmentedControl v-model="form.paymentAccount" :options="accountOptions" fill />
            </Field>
          </div>
        </div>
      </form>
    </div>

    <CustomerSheet v-model:open="showCustomerModal" @saved="onCustomerCreated" />
  </PageShell>
</template>
