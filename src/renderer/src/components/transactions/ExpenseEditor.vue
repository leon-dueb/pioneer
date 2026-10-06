<script setup lang="ts">
// Task 10 (Pioneer refinement): the one shared expense form — business-use % and payment account
// stay visible by default, receipt/project/notes are optional and never force a multi-step
// wizard. Used both as the body of the full-page editor (ExpenseTransactionWizardPage.vue) and
// embedded inside TransactionDialog.vue's modal for journal edits. Every write goes through
// window.api.transactions.saveExpense/recordPayment/undoPayment — the exact same service calls
// createExpenseService exposes to the whole app — so a category change, an amount edit, a new
// equipment purchase and a payment-status change all get identical is_deductible / atomicity /
// period-guard behaviour no matter which screen triggered them.
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type {
  AccountType,
  Category,
  Project,
  Settings,
  Transaction
} from '../../../../shared/types'
import type { PdfUpload } from '../../../../shared/contracts'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { resolveDefaultBusinessAccountType } from '../../lib/defaultAccount'
import { buildSaveExpenseInput, type ExpenseFormState } from '../../lib/expenseForm'
import { formatDate, paymentStatusPill } from '../../lib/formatters'
import { getPaymentDisplayStatus } from '../../lib/due-status'
import PaymentFields from './PaymentFields.vue'
import DropZone from '../ui/DropZone.vue'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'
import CustomSelect from '../ui/CustomSelect.vue'
import Select from '../ui/Select.vue'
import Textarea from '../ui/Textarea.vue'
import Button from '../ui/button/Button.vue'
import StatusPill from '../ui/StatusPill.vue'

const props = defineProps<{
  mode: 'create' | 'edit'
  /** Required in edit mode; ignored in create mode. */
  transaction?: Transaction | null
  accounts: Settings['accounts']
  categories: Category[]
  projects: Project[]
}>()

const emit = defineEmits<{
  (e: 'saved', transaction: Transaction): void
}>()

const router = useRouter()
const { showSuccess, showError } = useFeedback()
const dialog = useDialog()

const today = (): string => new Date().toISOString().slice(0, 10)

function defaultsForCreate(): ExpenseFormState {
  return {
    documentDate: today(),
    amount: 0,
    description: '',
    categoryName: '',
    businessUsePercent: 100,
    projectId: null,
    notes: '',
    isAsset: false,
    assetName: '',
    assetUsefulLifeYears: null,
    paymentStatus: 'to_pay',
    paymentDate: today(),
    paymentAccount: resolveDefaultBusinessAccountType(props.accounts),
    dueDate: null
  }
}

function formFromTransaction(t: Transaction): ExpenseFormState {
  return {
    id: t.id,
    // Legacy rows can have a null document_date (pre-migration) — the payment/booking date is
    // the only reliable fallback, matching createExpenseService's own convention elsewhere.
    documentDate: t.document_date ?? t.date,
    amount: t.amount,
    description: t.description ?? '',
    categoryName: t.category_name ?? '',
    businessUsePercent: t.business_use_percent,
    projectId: t.project_id,
    notes: t.notes ?? '',
    isAsset: t.type === 'capital_expenditure',
    assetName: '',
    assetUsefulLifeYears: null,
    // Not used for persistence in edit mode (payment changes only via the explicit actions
    // below), but PaymentFields still needs *a* status to decide what it would show if it were
    // ever surfaced — kept in sync with the real row for that reason only.
    paymentStatus:
      t.payment_status === 'to_pay' || t.payment_status === 'overdue' ? 'to_pay' : 'paid',
    paymentDate: t.date,
    paymentAccount:
      (t.account_type as AccountType | null) ?? resolveDefaultBusinessAccountType(props.accounts),
    dueDate: t.due_date
  }
}

const form = reactive<ExpenseFormState>(
  props.mode === 'edit' && props.transaction
    ? formFromTransaction(props.transaction)
    : defaultsForCreate()
)

const localTransaction = ref<Transaction | null>(props.transaction ?? null)

watch(
  () => props.transaction,
  (next) => {
    if (props.mode !== 'edit' || !next) return
    localTransaction.value = next
    Object.assign(form, formFromTransaction(next))
  }
)

let initialSnapshot = JSON.stringify(form)

// ─── Category / project options (archived-but-currently-assigned stays selectable) ───

const categoryOptions = computed(() => {
  const options = props.categories.map((c) => ({ value: c.name, label: c.name }))
  if (form.categoryName && !props.categories.some((c) => c.name === form.categoryName)) {
    options.push({ value: form.categoryName, label: `${form.categoryName} (archiviert)` })
  }
  return options
})

const projectOptions = computed(() => [
  { value: null, label: 'Kein Projekt' },
  ...props.projects
    .filter((p) => !p.is_archived || p.id === form.projectId)
    .map((p) => ({ value: p.id, label: p.name }))
])

const setCategory = (value: string | number | null) => {
  form.categoryName = value === null ? '' : String(value)
}
const setProject = (value: string | number | null) => {
  form.projectId = value === null || value === '' ? null : String(value)
}

const kindLabel = computed(() => (form.isAsset ? 'Investition' : 'Ausgabe'))
const descriptionPlaceholder = computed(() =>
  form.isAsset ? 'z. B. MacBook Pro M4, Kamera Nikon Z6' : 'z. B. Digitec Galaxus AG'
)

// ─── Receipt / OCR ─────────────────────────────────────────────────

const selectedFile = ref<File | null>(null)
const filePreviewUrl = ref<string | null>(null)
const existingReceiptPreview = ref<{ dataUrl: string; mimeType: string } | null>(null)
const replacingReceipt = ref(false)
const geminiConfigured = ref<boolean | null>(null) // null = not checked yet

const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)
const ocrSuggestion = ref<{
  date: string | null
  amount: number | null
  vendor: string | null
  description: string | null
  category_suggestion: string | null
  currency: string | null
  foreignCurrency: boolean
  date_confidence: number | null
  amount_confidence: number | null
  vendor_confidence: number | null
  rawResponse: string
} | null>(null)

const hasReceiptToScan = computed(
  () =>
    !!selectedFile.value ||
    (props.mode === 'edit' && !!localTransaction.value?.file_path && !replacingReceipt.value)
)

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

const findSuggestedCategory = (suggestion: string | null): string | null => {
  if (!suggestion) return null
  const normalized = suggestion.trim().toLowerCase()
  const exact = props.categories.find((c) => c.name.trim().toLowerCase() === normalized)
  if (exact) return exact.name
  const fuzzy = props.categories.find((c) => {
    const candidate = c.name.trim().toLowerCase()
    return candidate.includes(normalized) || normalized.includes(candidate)
  })
  return fuzzy?.name ?? null
}

const applyOCRSuggestion = () => {
  if (!ocrSuggestion.value) return
  if (ocrSuggestion.value.date) form.documentDate = ocrSuggestion.value.date
  if (ocrSuggestion.value.amount !== null) form.amount = ocrSuggestion.value.amount
  const bestDescription = ocrSuggestion.value.description || ocrSuggestion.value.vendor
  if (bestDescription) form.description = bestDescription
  if (!form.isAsset) {
    const mapped = findSuggestedCategory(ocrSuggestion.value.category_suggestion)
    if (mapped) form.categoryName = mapped
  }
  ocrInfo.value = 'OCR-Vorschlag wurde übernommen. Bitte kurz prüfen.'
}

// OCR is always an explicit click — never triggered automatically on file drop/select, and a
// manually entered receipt (no OCR run at all) saves fine without ever calling this.
const runOCR = async () => {
  if (!hasReceiptToScan.value) {
    ocrError.value = 'Bitte zuerst einen Beleg auswählen.'
    return
  }
  if (!geminiConfigured.value) {
    ocrError.value = 'Kein Gemini-API-Schlüssel hinterlegt.'
    return
  }

  ocrError.value = null
  ocrInfo.value = null
  isOCRScanning.value = true

  try {
    const categoryOptionNames = props.categories.map((c) => c.name)
    let result
    if (selectedFile.value) {
      const base64 = await fileToBase64(selectedFile.value)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selectedFile.value.type || 'application/octet-stream',
        categoryOptions: categoryOptionNames
      })
    } else if (localTransaction.value?.file_path) {
      result = await window.api.ocr.scanReceipt(
        localTransaction.value.file_path,
        categoryOptionNames
      )
    } else {
      throw new Error('Kein gültiger Beleg für die Erkennung verfügbar.')
    }

    ocrSuggestion.value = result
    if (result.foreignCurrency) {
      ocrInfo.value = null
    } else {
      ocrInfo.value = 'OCR abgeschlossen. Übernimm den Vorschlag oder passe manuell an.'
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    ocrError.value = `Beleg konnte nicht erkannt werden: ${message}`
  } finally {
    isOCRScanning.value = false
  }
}

watch(selectedFile, (file) => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  if (file) filePreviewUrl.value = URL.createObjectURL(file)
  ocrSuggestion.value = null
  ocrError.value = null
  ocrInfo.value = null
})

const sanitizeFilePart = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

/** Edit-mode-only, documented exception: createExpenseService.saveExpense's edit path never
 * writes file_path (its UPDATE statement omits the column entirely — see the Task 10 report),
 * so a receipt replacement on an existing row goes through the older
 * saveReceiptBuffer + transactions.update(file_path) pair instead of through saveExpense. Filed
 * under the doc year (matching saveReceipt's own convention server-side), not the globally
 * active year, so a January edit of a December bill files next to its siblings. */
async function persistReceiptForEdit(file: File): Promise<string> {
  const year = Number(form.documentDate.slice(0, 4))
  const safeDesc = sanitizeFilePart(form.description || 'Beleg')
  const nextNumber = await window.api.transactions.getNextReceiptNumber(year)
  const seq = String(nextNumber).padStart(3, '0')
  const baseName = `REC-${year}-${seq}_${safeDesc}`
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  const base64 = await fileToBase64(file)
  return window.api.transactions.saveReceiptBuffer(year, baseName, { base64, ext })
}

async function loadExistingReceiptPreview(relativePath: string) {
  try {
    const preview = await window.api.transactions.getReceiptPreview(relativePath)
    existingReceiptPreview.value = preview?.dataUrl ? preview : null
  } catch {
    existingReceiptPreview.value = null
  }
}

// ─── Edit-mode payment actions (never form fields — see PaymentFields.vue's own comment) ───

const showRecordPayment = ref(false)
const recordingPayment = ref(false)
const undoingPayment = ref(false)
const recordPaymentDate = ref(today())
const recordPaymentAccount = ref<AccountType>('business')

const isLegacyPaid = computed(() => localTransaction.value?.payment_status === null)
const currentPaymentStatus = computed(() => localTransaction.value?.payment_status ?? 'paid')
const paymentPill = computed(() =>
  paymentStatusPill(
    getPaymentDisplayStatus(localTransaction.value ?? {}),
    localTransaction.value?.type ?? null
  )
)

const dueDateDisplay = computed(() =>
  localTransaction.value?.due_date ? formatDate(localTransaction.value.due_date) : null
)

function openRecordPayment() {
  recordPaymentDate.value = today()
  recordPaymentAccount.value = resolveDefaultBusinessAccountType(props.accounts)
  showRecordPayment.value = true
}

async function confirmRecordPayment() {
  if (!localTransaction.value) return
  recordingPayment.value = true
  try {
    const updated = await window.api.transactions.recordPayment(localTransaction.value.id, {
      date: recordPaymentDate.value,
      account: recordPaymentAccount.value
    })
    localTransaction.value = updated
    showRecordPayment.value = false
    showSuccess('Zahlung erfasst.')
    emit('saved', updated)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Zahlung konnte nicht erfasst werden.')
  } finally {
    recordingPayment.value = false
  }
}

async function confirmUndoPayment() {
  if (!localTransaction.value) return
  const proceed = await dialog.confirm({
    title: 'Zahlung rückgängig machen',
    message:
      'Die Buchung wird wieder als offen markiert und der Zahlungseffekt entfernt. Fortfahren?',
    confirmText: 'Rückgängig machen',
    cancelText: 'Abbrechen',
    variant: 'danger'
  })
  if (!proceed) return

  undoingPayment.value = true
  try {
    const updated = await window.api.transactions.undoPayment(localTransaction.value.id)
    localTransaction.value = updated
    showSuccess('Zahlung rückgängig gemacht.')
    emit('saved', updated)
  } catch (error) {
    showError(
      error instanceof Error ? error.message : 'Zahlung konnte nicht rückgängig gemacht werden.'
    )
  } finally {
    undoingPayment.value = false
  }
}

// ─── Save (create or ordinary metadata edit) — the one saveExpense call ───

const saving = ref(false)

const validation = computed(() => buildSaveExpenseInput(form, props.mode))
const canSave = computed(() => validation.value.ok && !saving.value)
const isDirty = computed(() => JSON.stringify(form) !== initialSnapshot || !!selectedFile.value)

async function save(): Promise<Transaction | null> {
  if (saving.value) return null

  let receipt: PdfUpload | undefined
  if (props.mode === 'create' && selectedFile.value) {
    receipt = { name: selectedFile.value.name, base64: await fileToBase64(selectedFile.value) }
  }

  const result = buildSaveExpenseInput(form, props.mode, receipt)
  if (!result.ok) {
    showError(result.error)
    return null
  }

  saving.value = true
  try {
    let saved = await window.api.transactions.saveExpense(result.input)

    if (props.mode === 'edit' && selectedFile.value) {
      const relativePath = await persistReceiptForEdit(selectedFile.value)
      saved = await window.api.transactions.update(saved.id, { file_path: relativePath })
    }

    localTransaction.value = saved
    selectedFile.value = null
    replacingReceipt.value = false
    initialSnapshot = JSON.stringify(form)
    showSuccess(props.mode === 'create' ? 'Ausgabe gespeichert.' : 'Ausgabe aktualisiert.')
    emit('saved', saved)
    return saved
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.')
    return null
  } finally {
    saving.value = false
  }
}

// Exposed as plain getter functions, not the computed refs themselves: defineExpose does not
// reliably auto-unwrap nested refs for a parent reading them from its own <script> (as opposed
// to its template), so `editorRef.value.canSave` would otherwise silently hand back the
// ComputedRef object itself (always truthy) instead of its boolean value. Functions sidestep the
// ambiguity entirely for both script and template call sites.
defineExpose({
  save,
  canSave: () => canSave.value,
  isDirty: () => isDirty.value,
  kindLabel: () => kindLabel.value
})

onMounted(async () => {
  try {
    const status = await window.api.settings.getGeminiKeyStatus()
    geminiConfigured.value = status.configured
  } catch {
    geminiConfigured.value = false
  }

  if (props.mode === 'edit' && localTransaction.value?.file_path) {
    await loadExistingReceiptPreview(localTransaction.value.file_path)
  }
})
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_1fr] gap-6">
    <!-- Receipt column -->
    <section class="space-y-3">
      <h3 class="text-small font-semibold text-ink">Beleg</h3>

      <div
        v-if="
          props.mode === 'edit' && localTransaction?.file_path && !selectedFile && !replacingReceipt
        "
        class="rounded-md border border-line-subtle bg-canvas p-3 space-y-3"
      >
        <p class="text-small text-ink-2">
          Aktueller Beleg:
          <span class="font-medium text-ink">{{
            localTransaction.file_path.split('/').pop()
          }}</span>
        </p>
        <div v-if="existingReceiptPreview">
          <iframe
            v-if="existingReceiptPreview.mimeType === 'application/pdf'"
            :src="existingReceiptPreview.dataUrl"
            class="w-full rounded-md border border-line-subtle bg-paper"
            style="aspect-ratio: 210/297"
            title="Beleg Vorschau"
          />
          <img
            v-else
            :src="existingReceiptPreview.dataUrl"
            alt="Beleg Vorschau"
            class="w-full object-contain rounded-md border border-line-subtle bg-paper"
            style="aspect-ratio: 210/297"
          />
        </div>
        <Button variant="secondary" size="sm" @click="replacingReceipt = true"
          >Beleg ersetzen</Button
        >
      </div>

      <DropZone v-else v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />

      <div
        v-if="selectedFile && filePreviewUrl"
        class="rounded-md border border-line-subtle bg-canvas p-2"
      >
        <iframe
          v-if="selectedFile.type === 'application/pdf'"
          :src="filePreviewUrl"
          class="w-full rounded-sm border border-line-subtle bg-paper"
          style="aspect-ratio: 210/297"
          title="Beleg Vorschau"
        />
        <img
          v-else
          :src="filePreviewUrl"
          alt="Beleg Vorschau"
          class="w-full object-contain rounded-sm border border-line-subtle bg-paper"
          style="aspect-ratio: 210/297"
        />
      </div>

      <p
        v-if="geminiConfigured === false && hasReceiptToScan"
        class="text-label text-ink-3 rounded-md border border-line-subtle bg-canvas p-3"
      >
        Kein Gemini-API-Schlüssel hinterlegt — Belege können ohne automatische Erkennung erfasst
        werden.
        <button
          type="button"
          class="text-signal-text font-medium ml-1"
          @click="router.push('/settings')"
        >
          Zu den Einstellungen
        </button>
      </p>

      <Button
        v-if="geminiConfigured && hasReceiptToScan"
        variant="secondary"
        :disabled="isOCRScanning"
        class="w-full justify-center"
        @click="runOCR"
      >
        {{ isOCRScanning ? 'Erkennt…' : 'Beleg erkennen (OCR)' }}
      </Button>

      <p v-if="ocrError" class="text-small text-negative">{{ ocrError }}</p>
      <p v-if="ocrInfo" class="text-small text-positive">{{ ocrInfo }}</p>

      <div
        v-if="ocrSuggestion?.foreignCurrency"
        class="rounded-md border border-caution bg-caution-wash px-3 py-2 text-small text-caution"
      >
        Fremdwährung erkannt ({{ ocrSuggestion.currency || 'unbekannt' }}). Bitte den CHF-Betrag
        manuell prüfen — die Erkennung übernimmt keine Umrechnung.
      </div>

      <div
        v-if="ocrSuggestion"
        class="rounded-md border border-line-subtle bg-canvas p-3 space-y-2 text-small"
      >
        <div class="flex items-center justify-between">
          <p class="font-semibold text-ink">OCR-Vorschlag</p>
          <button type="button" class="text-label text-signal-text" @click="ocrSuggestion = null">
            Verwerfen
          </button>
        </div>
        <dl class="grid grid-cols-2 gap-1.5 text-label">
          <dt class="text-ink-3">Datum</dt>
          <dd class="text-ink">{{ ocrSuggestion.date || '—' }}</dd>
          <dt class="text-ink-3">Betrag</dt>
          <dd class="text-ink tabular-nums">{{ ocrSuggestion.amount ?? '—' }}</dd>
          <dt class="text-ink-3">Anbieter</dt>
          <dd class="text-ink">{{ ocrSuggestion.vendor || '—' }}</dd>
          <dt class="text-ink-3">Kategorie</dt>
          <dd class="text-ink">{{ ocrSuggestion.category_suggestion || '—' }}</dd>
        </dl>
        <Button
          variant="secondary"
          size="sm"
          class="w-full justify-center"
          @click="applyOCRSuggestion"
        >
          Vorschlag übernehmen
        </Button>
      </div>
    </section>

    <!-- Form column -->
    <section class="space-y-4">
      <h3 class="text-small font-semibold text-ink">{{ kindLabel }}</h3>

      <label v-if="props.mode === 'create'" class="flex items-center gap-2 text-small text-ink">
        <input
          v-model="form.isAsset"
          type="checkbox"
          class="h-4 w-4 rounded-sm border-line-subtle accent-signal"
        />
        Als Anlage erfassen (Investition über CHF 1’000 — wird abgeschrieben statt sofort abgezogen)
      </label>

      <div
        v-else-if="localTransaction?.type === 'capital_expenditure'"
        class="rounded-md border border-ink-2 bg-hover px-3.5 py-3 text-small text-ink-2 leading-relaxed flex items-center justify-between gap-3"
      >
        <span
          >Diese Buchung ist als Anlage erfasst und zählt nicht zusätzlich als abzugsfähige
          Ausgabe.</span
        >
        <Button variant="secondary" size="sm" class="shrink-0" @click="router.push('/assets')"
          >Zu den Anlagen</Button
        >
      </div>

      <div class="grid grid-cols-2 gap-3">
        <InputField label="Datum" required>
          <Input v-model="form.documentDate" type="date" class="w-full" />
        </InputField>
        <InputField label="Betrag (CHF)" required>
          <!-- Input.vue doesn't implement modelModifiers, so `.number` would be a silent no-op
               here (unlike a native <input v-model.number>) — coerce explicitly instead. -->
          <Input
            :model-value="form.amount"
            type="number"
            min="0.01"
            step="0.05"
            class="w-full"
            @update:model-value="form.amount = Number($event)"
          />
        </InputField>
      </div>

      <InputField label="Beschreibung" required>
        <Input
          v-model="form.description"
          type="text"
          :placeholder="descriptionPlaceholder"
          class="w-full"
        />
      </InputField>

      <InputField
        label="Geschäftlicher Anteil (%)"
        hint="Nur der geschäftliche Teil ist steuerlich abziehbar bzw. abschreibungsfähig."
        required
      >
        <Input
          :model-value="form.businessUsePercent"
          type="number"
          min="1"
          max="100"
          class="w-full"
          @update:model-value="form.businessUsePercent = Number($event)"
        />
      </InputField>

      <InputField v-if="!form.isAsset" label="Kategorie" required>
        <CustomSelect
          :model-value="form.categoryName || null"
          :options="categoryOptions"
          placeholder="Kategorie wählen…"
          searchable
          @update:model-value="setCategory"
        />
      </InputField>

      <template v-if="props.mode === 'create' && form.isAsset">
        <InputField label="Name der Anlage" required>
          <Input
            v-model="form.assetName"
            type="text"
            placeholder="z. B. MacBook Pro M4"
            class="w-full"
          />
        </InputField>
        <InputField label="Nutzungsdauer (Jahre)" required>
          <Input
            :model-value="form.assetUsefulLifeYears"
            type="number"
            min="1"
            step="1"
            class="w-full"
            @update:model-value="
              form.assetUsefulLifeYears = $event === '' || $event === null ? null : Number($event)
            "
          />
        </InputField>
      </template>

      <InputField label="Projekt (optional)">
        <Select
          :model-value="form.projectId"
          :options="projectOptions"
          @update:model-value="setProject"
        />
      </InputField>

      <InputField label="Notizen (optional)">
        <Textarea v-model="form.notes" rows="2" placeholder="Zusätzliche Infos…" />
      </InputField>

      <!-- Payment: create-time toggle+fields, or edit-time explicit actions -->
      <div class="rounded-md border border-line-subtle bg-canvas p-3">
        <PaymentFields
          v-if="props.mode === 'create'"
          v-model:status="form.paymentStatus"
          v-model:payment-date="form.paymentDate"
          v-model:account="form.paymentAccount"
          v-model:due-date="form.dueDate"
          :accounts="props.accounts"
        />

        <div v-else class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <StatusPill :variant="paymentPill.variant">{{ paymentPill.label }}</StatusPill>
            <span v-if="dueDateDisplay" class="text-label text-ink-3"
              >Fällig am {{ dueDateDisplay }}</span
            >
          </div>

          <p v-if="isLegacyPaid" class="text-label text-ink-3">
            Historische Buchung ohne Zahlungsdetails — gilt als bezahlt (Altbestand) und kann hier
            nicht auf offen gesetzt werden.
          </p>

          <Button
            v-else-if="currentPaymentStatus === 'paid'"
            variant="secondary"
            size="sm"
            :disabled="undoingPayment"
            @click="confirmUndoPayment"
          >
            {{ undoingPayment ? 'Wird rückgängig gemacht…' : 'Zahlung rückgängig machen' }}
          </Button>

          <template v-else>
            <Button
              v-if="!showRecordPayment"
              variant="secondary"
              size="sm"
              @click="openRecordPayment"
            >
              Zahlung erfassen
            </Button>
            <div v-else class="rounded-md border border-line-subtle bg-surface p-3 space-y-3">
              <PaymentFields
                :status="'paid'"
                :show-status-toggle="false"
                :payment-date="recordPaymentDate"
                :account="recordPaymentAccount"
                :due-date="null"
                :accounts="props.accounts"
                :disabled="recordingPayment"
                @update:payment-date="recordPaymentDate = $event"
                @update:account="recordPaymentAccount = $event"
              />
              <div class="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="recordingPayment"
                  @click="showRecordPayment = false"
                >
                  Abbrechen
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  :disabled="recordingPayment"
                  @click="confirmRecordPayment"
                >
                  {{ recordingPayment ? 'Speichert…' : 'Bestätigen' }}
                </Button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
