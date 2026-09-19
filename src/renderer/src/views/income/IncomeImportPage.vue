<script setup lang="ts">
// Task 9 (Pioneer refinement): PDF import for income ("PDF hinzufügen" in Invoices.vue / the
// mockup's Einnahmen screen). Drop/pick a PDF, review a short form beside the original document,
// optionally mark it already paid, and save through invoices.importPdf (the atomic
// createIncomeImportService — SHA-256 dedup + staged file write, see income-import.ts). Plain
// import never requires an OCR key or a customer address (CustomerCreateModal.vue's only
// required field is the name).
//
// Not wired: this page's route is not yet in router.ts (lead-owned — see this task's final
// report for the exact entry needed). Also intentionally NOT reading the shared
// `pendingDropFile` ref (composables/usePendingFile.ts): Sidebar.vue is its only writer today and
// routes drops to the expense wizard; consuming the same ref from a second, not-yet-reachable
// page would silently steal drops meant for expenses. This page has its own independent DropZone.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { Customer } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useToast } from '../../composables/useToast'
import { resolveImportOutcome } from '../../lib/import-outcome'
import { formatCurrency } from '../../lib/formatters'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/button/Button.vue'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import CustomSelect from '../../components/ui/CustomSelect.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import DropZone from '../../components/ui/DropZone.vue'
import CustomerCreateModal from '../../components/invoices/CustomerCreateModal.vue'
import type { SelectOption } from '../../components/ui/CustomSelect.vue'

const router = useRouter()
const { showError, showSuccess } = useFeedback()
const toast = useToast()

const loading = ref(true)
const saving = ref(false)

const customers = ref<Customer[]>([])
const showCustomerModal = ref(false)

const selectedFile = ref<File | null>(null)
const filePreviewUrl = ref<string | null>(null)

const form = ref({
  customer_id: null as number | null,
  description: '',
  date: new Date().toISOString().split('T')[0],
  due_date: '',
  amount: 0,
  external_number: '',
  foreignCurrency: false,
  chfConfirmed: false,
  alreadyPaid: false,
  paymentDate: new Date().toISOString().split('T')[0],
  paymentAccount: 'business' as 'business' | 'private'
})

const isGeminiConfigured = ref(false)
const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)

const customerOptions = computed<SelectOption[]>(() =>
  customers.value.map((customer) => ({ value: customer.id, label: customer.name }))
)

const canSave = computed(() => {
  if (!selectedFile.value) return false
  if (!form.value.customer_id) return false
  if (!form.value.date) return false
  if (!(Number(form.value.amount) > 0)) return false
  if (!form.value.chfConfirmed) return false
  if (form.value.alreadyPaid && !form.value.paymentDate) return false
  return true
})

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string') return reject(new Error('Lesefehler'))
      const b64 = result.split(',')[1]
      if (!b64) return reject(new Error('Base64-Fehler'))
      resolve(b64)
    }
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'))
    reader.readAsDataURL(file)
  })

const onCustomerCreated = (customer: Customer) => {
  customers.value = [...customers.value, customer]
  form.value.customer_id = customer.id
  showCustomerModal.value = false
}

const runOCR = async () => {
  if (!selectedFile.value) return
  ocrError.value = null
  ocrInfo.value = null
  isOCRScanning.value = true
  try {
    const base64 = await fileToBase64(selectedFile.value)
    const result = await window.api.ocr.scanReceiptBuffer({
      base64,
      mimeType: 'application/pdf'
    })
    if (result.date) form.value.date = result.date
    if (result.amount !== null) form.value.amount = result.amount
    const bestDesc = result.description || result.vendor
    if (bestDesc) form.value.description = bestDesc
    if (result.foreignCurrency) form.value.foreignCurrency = true
    ocrInfo.value = 'OCR-Vorschlag wurde in die Felder übernommen. Bitte prüfen.'
  } catch (error) {
    ocrError.value = `OCR fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    isOCRScanning.value = false
  }
}

async function submit(): Promise<void> {
  if (!canSave.value || !selectedFile.value || saving.value) return

  saving.value = true
  try {
    const base64 = await fileToBase64(selectedFile.value)
    const result = await window.api.invoices.importPdf({
      customer_id: form.value.customer_id!,
      date: form.value.date,
      due_date: form.value.due_date || null,
      amount: Number(form.value.amount),
      description: form.value.description || selectedFile.value.name,
      external_number: form.value.external_number || null,
      pdf: { name: selectedFile.value.name, base64 },
      payment: form.value.alreadyPaid
        ? { date: form.value.paymentDate, account: form.value.paymentAccount, notes: undefined }
        : null,
      confirmedChf: form.value.chfConfirmed
    })

    const trashItems = await window.api.trash.list().catch(() => [])
    const outcome = resolveImportOutcome(result, trashItems)

    if (outcome.kind === 'created') {
      showSuccess('Rechnung importiert.')
      router.push({ path: '/invoices', query: { select: `invoice-${outcome.invoiceId}` } })
      return
    }

    if (outcome.kind === 'duplicate-active') {
      toast.info('Dieses Dokument wurde bereits importiert. Die bestehende Rechnung wird geöffnet.')
      router.push({ path: '/invoices', query: { select: `invoice-${outcome.invoiceId}` } })
      return
    }

    if (outcome.kind === 'duplicate-deleted-restorable') {
      const invoiceId = outcome.invoiceId
      const batchId = outcome.batchId
      toast.show(
        'info',
        'Dieses Dokument wurde bereits importiert und danach in den Papierkorb verschoben.',
        8000,
        {
          label: 'Wiederherstellen',
          run: async () => {
            const restoreResult = await window.api.trash.restore(batchId)
            if (!restoreResult.restored) {
              throw new Error(restoreResult.reason)
            }
            await router.push({ path: '/invoices', query: { select: `invoice-${invoiceId}` } })
          }
        }
      )
      return
    }

    // duplicate-deleted-unrestorable
    showError(
      'Dieses Dokument wurde bereits importiert und danach gelöscht (kein automatisches Wiederherstellen möglich). Bitte im Papierkorb prüfen.'
    )
  } catch (error) {
    showError(
      `PDF konnte nicht importiert werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    saving.value = false
  }
}

watch(selectedFile, (file) => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  if (file) filePreviewUrl.value = URL.createObjectURL(file)
})

onBeforeUnmount(() => {
  if (filePreviewUrl.value) URL.revokeObjectURL(filePreviewUrl.value)
})
onMounted(async () => {
  loading.value = true
  try {
    customers.value = await window.api.customers.list()
    const geminiStatus = await window.api.settings.getGeminiKeyStatus()
    isGeminiConfigured.value = geminiStatus.configured
  } catch (error) {
    showError(
      `Daten konnten nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    loading.value = false
  }
})

const onCancel = () => router.push('/invoices')
</script>

<template>
  <PageShell
    title="PDF importieren"
    subtitle="Rechnung als PDF importieren und als Einnahme erfassen."
    narrow
  >
    <template #actions>
      <Button variant="secondary" @click="onCancel">Zurück</Button>
    </template>

    <div v-if="loading" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-muted">Daten werden geladen…</p>
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-sm font-semibold text-text-primary">Original-PDF</h2>

        <DropZone v-model="selectedFile" accept=".pdf" />

        <div class="flex items-center gap-2">
          <Button
            v-if="isGeminiConfigured"
            variant="secondary"
            size="sm"
            :disabled="!selectedFile || isOCRScanning"
            @click="runOCR"
          >
            {{ isOCRScanning ? 'Analysiert…' : 'Mit OCR auslesen (optional)' }}
          </Button>
        </div>
        <p v-if="ocrInfo" class="text-sm text-success">{{ ocrInfo }}</p>
        <p v-if="ocrError" class="text-sm text-danger">{{ ocrError }}</p>

        <div
          v-if="filePreviewUrl"
          class="rounded-lg border border-border-subtle bg-white overflow-hidden"
          style="aspect-ratio: 210/297"
        >
          <iframe :src="filePreviewUrl" class="w-full h-full border-0" title="PDF Vorschau" />
        </div>
      </section>

      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-sm font-semibold text-text-primary">Angaben</h2>

        <InputField label="Kunde / Name" required>
          <CustomSelect
            v-model="form.customer_id"
            :options="customerOptions"
            placeholder="Kunde auswählen…"
            :searchable="customerOptions.length > 5"
            add-label="Neuer Kunde…"
            @add="showCustomerModal = true"
          />
        </InputField>

        <InputField label="Beschreibung">
          <Input
            v-model="form.description"
            placeholder="z.B. Webhosting September"
            class="w-full"
          />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Dokumentdatum" required>
            <CustomDatePicker v-model="form.date" />
          </InputField>
          <InputField label="Fällig am (optional)">
            <CustomDatePicker v-model="form.due_date" clearable />
          </InputField>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Betrag CHF" required>
            <Input
              v-model.number="form.amount"
              type="number"
              min="0.01"
              step="0.05"
              class="w-full"
            />
          </InputField>
          <InputField label="Externe Rechnungsnummer (optional)">
            <Input v-model="form.external_number" class="w-full" />
          </InputField>
        </div>

        <label class="flex items-start gap-2 text-sm text-text-secondary">
          <input v-model="form.foreignCurrency" type="checkbox" class="mt-0.5" />
          <span
            >Original-Betrag ist in einer Fremdwährung (kein automatischer Wechselkurs — CHF-Betrag
            oben manuell eintragen).</span
          >
        </label>

        <label
          class="flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
          :class="
            form.foreignCurrency
              ? 'border-warning bg-warning-bg text-warning'
              : 'border-border-subtle bg-bg text-text-secondary'
          "
        >
          <input v-model="form.chfConfirmed" type="checkbox" class="mt-0.5" />
          <span>
            Ich bestätige, dass <strong>{{ formatCurrency(Number(form.amount || 0)) }}</strong> der
            korrekte Betrag in Schweizer Franken ist.
          </span>
        </label>

        <div class="border-t border-border-subtle pt-4 space-y-3">
          <div
            class="flex rounded-lg border border-border overflow-hidden h-10 bg-bg-surface p-0.5 gap-1 w-fit"
          >
            <button
              type="button"
              class="px-4 rounded-md text-sm font-medium transition-colors"
              :class="
                !form.alreadyPaid
                  ? 'bg-accent text-accent-ink'
                  : 'text-text-secondary hover:text-text-primary'
              "
              @click="form.alreadyPaid = false"
            >
              Noch offen
            </button>
            <button
              type="button"
              class="px-4 rounded-md text-sm font-medium transition-colors"
              :class="
                form.alreadyPaid
                  ? 'bg-accent text-accent-ink'
                  : 'text-text-secondary hover:text-text-primary'
              "
              @click="form.alreadyPaid = true"
            >
              Bereits bezahlt
            </button>
          </div>

          <div v-if="form.alreadyPaid" class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="Zahlungsdatum" required>
              <CustomDatePicker v-model="form.paymentDate" />
            </InputField>
            <InputField label="Konto">
              <div
                class="flex rounded-lg border border-border overflow-hidden h-10 bg-bg-surface p-0.5 gap-1"
              >
                <button
                  type="button"
                  class="flex-1 rounded-md text-sm font-medium transition-colors"
                  :class="
                    form.paymentAccount === 'business'
                      ? 'bg-accent text-accent-ink'
                      : 'border border-border-subtle text-text-secondary hover:text-text-primary'
                  "
                  @click="form.paymentAccount = 'business'"
                >
                  Geschäftskonto
                </button>
                <button
                  type="button"
                  class="flex-1 rounded-md text-sm font-medium transition-colors"
                  :class="
                    form.paymentAccount === 'private'
                      ? 'bg-accent text-accent-ink'
                      : 'border border-border-subtle text-text-secondary hover:text-text-primary'
                  "
                  @click="form.paymentAccount = 'private'"
                >
                  Privatkonto
                </button>
              </div>
            </InputField>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" @click="onCancel">Abbrechen</Button>
          <Button :disabled="!canSave || saving" @click="submit">{{
            saving ? 'Importiert…' : 'Importieren'
          }}</Button>
        </div>
      </section>
    </div>

    <CustomerCreateModal
      :open="showCustomerModal"
      @close="showCustomerModal = false"
      @created="onCustomerCreated"
    />
  </PageShell>
</template>
