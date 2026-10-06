<script setup lang="ts">
// The expense form, receipt on the left and details on the right (stacked in a narrow window).
// Every write goes through transactions.saveExpense/recordPayment/undoPayment, the service the
// rest of the app uses, so is_deductible, atomicity and the period guards behave the same
// everywhere.
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type {
  AccountType,
  Category,
  OCRScanResult,
  Project,
  Settings,
  Transaction
} from '../../../../shared/types'
import type { PdfUpload } from '../../../../shared/contracts'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { usePendingFile } from '../../composables/usePendingFile'
import { todayIso } from '../../lib/dates'
import { resolveDefaultBusinessAccountType } from '../../lib/defaultAccount'
import { buildSaveExpenseInput, type ExpenseFormState } from '../../lib/expenseForm'
import { formatDate, paymentStatusPill } from '../../lib/formatters'
import { getPaymentDisplayStatus } from '../../lib/due-status'
import ExpenseReceipt from './ExpenseReceipt.vue'
import PaymentFields from './PaymentFields.vue'
import Button from '../ui/Button.vue'
import Checkbox from '../ui/Checkbox.vue'
import Combobox from '../ui/Combobox.vue'
import DatePicker from '../ui/DatePicker.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import Select from '../ui/Select.vue'
import StatusPill from '../ui/StatusPill.vue'
import Textarea from '../ui/Textarea.vue'

const props = defineProps<{
  mode: 'create' | 'edit'
  /** Required in edit mode; ignored in create mode. */
  transaction?: Transaction | null
  accounts: Settings['accounts']
  categories: Category[]
  projects: Project[]
}>()

const emit = defineEmits<{
  saved: [transaction: Transaction]
}>()

const router = useRouter()
const { showSuccess, showError, showInfo, showMilestone } = useFeedback()
const dialog = useDialog()

function defaultsForCreate(): ExpenseFormState {
  return {
    documentDate: todayIso(),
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
    paymentDate: todayIso(),
    paymentAccount: resolveDefaultBusinessAccountType(props.accounts),
    dueDate: null
  }
}

function formFromTransaction(t: Transaction): ExpenseFormState {
  return {
    id: t.id,
    // Legacy rows can have a null document_date; the booking date is the only fallback.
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
    // Edit mode never saves these (payments change through the actions below); they only
    // mirror the row.
    paymentStatus: t.payment_status === 'paid' || t.payment_status === null ? 'paid' : 'to_pay',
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
    initialSnapshot = JSON.stringify(form)
  }
)

let initialSnapshot = JSON.stringify(form)

// Archived categories and projects stay selectable while the expense still uses them.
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

const categoryNames = computed(() => props.categories.map((c) => c.name))

const kindLabel = computed(() => (form.isAsset ? 'Investition' : 'Ausgabe'))
const descriptionPlaceholder = computed(() =>
  form.isAsset ? 'z. B. MacBook Pro M4, Kamera Nikon Z6' : 'z. B. Digitec Galaxus AG'
)

function setCategory(value: string | number | null): void {
  form.categoryName = value === null ? '' : String(value)
}

function setProject(value: string | number | null): void {
  form.projectId = value === null || value === '' ? null : String(value)
}

function toNumber(value: string): number {
  return value === '' ? 0 : Number(value)
}

// ─── Receipt ───────────────────────────────────────────────────────

const selectedFile = ref<File | null>(null)

if (props.mode === 'create') {
  usePendingFile('expense', (file) => (selectedFile.value = file))
}

function findSuggestedCategory(suggestion: string | null): string | null {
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

function applySuggestion(suggestion: OCRScanResult): void {
  if (suggestion.date) form.documentDate = suggestion.date
  if (suggestion.amount !== null) form.amount = suggestion.amount
  const description = suggestion.description || suggestion.vendor
  if (description) form.description = description
  if (!form.isAsset) {
    const category = findSuggestedCategory(suggestion.category_suggestion)
    if (category) form.categoryName = category
  }
  showInfo('Vorschlag übernommen. Prüf die Felder kurz.')
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined
      if (base64) resolve(base64)
      else reject(new Error('Die Datei liess sich nicht lesen.'))
    }
    reader.onerror = () => reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.readAsDataURL(file)
  })
}

function sanitizeFilePart(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

/** saveExpense's edit path never writes file_path, so a replaced receipt is stored with
 * saveReceiptBuffer and linked with transactions.update. It is filed under the document year,
 * like saveReceipt does, so a January edit of a December bill lands next to its siblings. */
async function persistReceiptForEdit(file: File): Promise<string> {
  const year = Number(form.documentDate.slice(0, 4))
  const nextNumber = await window.api.transactions.getNextReceiptNumber(year)
  const seq = String(nextNumber).padStart(3, '0')
  const baseName = `REC-${year}-${seq}_${sanitizeFilePart(form.description || 'Beleg')}`
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  return window.api.transactions.saveReceiptBuffer(year, baseName, {
    base64: await fileToBase64(file),
    ext
  })
}

// ─── Payment in edit mode: explicit actions, never form fields ─────

const showRecordPayment = ref(false)
const recordingPayment = ref(false)
const undoingPayment = ref(false)
const recordPaymentDate = ref(todayIso())
const recordPaymentAccount = ref<AccountType>('business')

const isLegacyPaid = computed(() => localTransaction.value?.payment_status === null)
const isPaid = computed(() => (localTransaction.value?.payment_status ?? 'paid') === 'paid')
const paymentPill = computed(() =>
  paymentStatusPill(
    getPaymentDisplayStatus(localTransaction.value ?? {}),
    localTransaction.value?.type ?? null
  )
)
const paymentSummary = computed(() => {
  const t = localTransaction.value
  if (!t) return null
  if (isLegacyPaid.value) return 'Altbestand ohne Zahlungsdetails. Gilt als bezahlt.'
  if (isPaid.value) {
    return `Bezahlt am ${formatDate(t.date)}${t.account_name ? ` über ${t.account_name}` : ''}.`
  }
  return t.due_date ? `Fällig am ${formatDate(t.due_date)}.` : null
})

function openRecordPayment(): void {
  recordPaymentDate.value = todayIso()
  recordPaymentAccount.value = resolveDefaultBusinessAccountType(props.accounts)
  showRecordPayment.value = true
}

async function confirmRecordPayment(): Promise<void> {
  if (!localTransaction.value) return
  recordingPayment.value = true
  try {
    const updated = await window.api.transactions.recordPayment(localTransaction.value.id, {
      date: recordPaymentDate.value,
      account: recordPaymentAccount.value
    })
    localTransaction.value = updated
    showRecordPayment.value = false
    showMilestone('Bezahlt. So soll es sein.')
    emit('saved', updated)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Die Zahlung liess sich nicht erfassen.')
  } finally {
    recordingPayment.value = false
  }
}

async function confirmUndoPayment(): Promise<void> {
  if (!localTransaction.value) return
  const proceed = await dialog.confirm({
    title: 'Zahlung rückgängig machen?',
    message: 'Die Ausgabe gilt danach wieder als offen; Zahlungsdatum und Konto werden entfernt.',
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
      error instanceof Error ? error.message : 'Die Zahlung liess sich nicht rückgängig machen.'
    )
  } finally {
    undoingPayment.value = false
  }
}

// ─── Save: the one saveExpense call ────────────────────────────────

const saving = ref(false)
const isDirty = computed(() => JSON.stringify(form) !== initialSnapshot || !!selectedFile.value)

async function save(): Promise<Transaction | null> {
  if (saving.value) return null

  const checked = buildSaveExpenseInput(form, props.mode)
  if (!checked.ok) {
    showError(checked.error)
    return null
  }

  saving.value = true
  try {
    let receipt: PdfUpload | undefined
    if (props.mode === 'create' && selectedFile.value) {
      receipt = { name: selectedFile.value.name, base64: await fileToBase64(selectedFile.value) }
    }
    const result = buildSaveExpenseInput(form, props.mode, receipt)
    if (!result.ok) throw new Error(result.error)

    let saved = await window.api.transactions.saveExpense(result.input)
    if (props.mode === 'edit' && selectedFile.value) {
      const relativePath = await persistReceiptForEdit(selectedFile.value)
      saved = await window.api.transactions.update(saved.id, { file_path: relativePath })
    }

    localTransaction.value = saved
    selectedFile.value = null
    initialSnapshot = JSON.stringify(form)
    showSuccess(`${kindLabel.value} gespeichert.`)
    emit('saved', saved)
    return saved
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.')
    return null
  } finally {
    saving.value = false
  }
}

// Getters rather than refs: a parent reading an exposed computed from its <script> would get
// the ref object, not its value.
defineExpose({
  save,
  isDirty: () => isDirty.value,
  kindLabel: () => kindLabel.value
})
</script>

<template>
  <div class="@container">
    <div class="grid grid-cols-1 gap-8 @3xl:grid-cols-5">
      <div class="@3xl:sticky @3xl:top-0 @3xl:col-span-2 @3xl:self-start">
        <ExpenseReceipt
          v-model:file="selectedFile"
          :existing-path="mode === 'edit' ? (localTransaction?.file_path ?? null) : null"
          :category-names="categoryNames"
          @apply="applySuggestion"
        />
      </div>

      <div class="flex flex-col gap-8 @3xl:col-span-3">
        <section class="flex flex-col gap-4" aria-labelledby="expense-details-heading">
          <h2 id="expense-details-heading" class="text-heading font-semibold text-ink">
            {{ kindLabel }}
          </h2>

          <Checkbox v-if="mode === 'create'" v-model="form.isAsset">
            Als Anlage erfassen (Investition über CHF 1’000, wird abgeschrieben statt sofort
            abgezogen)
          </Checkbox>

          <div
            v-else-if="localTransaction?.type === 'capital_expenditure'"
            class="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5"
          >
            <p class="text-small text-ink-2">
              Als Anlage erfasst. Sie wird abgeschrieben und zählt nicht zusätzlich als Ausgabe.
            </p>
            <Button variant="ghost" size="sm" @click="router.push('/assets')">
              Zu den Anlagen
            </Button>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <Field label="Belegdatum" required>
              <DatePicker v-model="form.documentDate" />
            </Field>
            <Field label="Betrag" required>
              <Input
                amount
                :model-value="form.amount || ''"
                type="number"
                min="0.01"
                step="0.05"
                inputmode="decimal"
                @update:model-value="form.amount = toNumber($event)"
              />
            </Field>
          </div>

          <Field label="Beschreibung" required>
            <Input v-model="form.description" type="text" :placeholder="descriptionPlaceholder" />
          </Field>

          <div class="grid grid-cols-2 gap-4">
            <Field v-if="!form.isAsset" label="Kategorie" required>
              <Combobox
                :model-value="form.categoryName || null"
                :options="categoryOptions"
                placeholder="Kategorie wählen…"
                @update:model-value="setCategory"
              />
            </Field>
            <Field
              label="Geschäftsanteil %"
              help="Nur dieser Teil ist abziehbar oder wird abgeschrieben."
              required
            >
              <Input
                :model-value="form.businessUsePercent"
                type="number"
                min="1"
                max="100"
                class="tabular"
                @update:model-value="form.businessUsePercent = toNumber($event)"
              />
            </Field>
          </div>

          <div v-if="mode === 'create' && form.isAsset" class="grid grid-cols-2 gap-4">
            <Field label="Name der Anlage" required>
              <Input v-model="form.assetName" type="text" placeholder="z. B. MacBook Pro M4" />
            </Field>
            <Field label="Nutzungsdauer in Jahren" required>
              <Input
                :model-value="form.assetUsefulLifeYears"
                type="number"
                min="1"
                step="1"
                class="tabular"
                @update:model-value="
                  form.assetUsefulLifeYears = $event === '' ? null : Number($event)
                "
              />
            </Field>
          </div>

          <Field label="Projekt">
            <Select
              :model-value="form.projectId"
              :options="projectOptions"
              @update:model-value="setProject"
            />
          </Field>

          <Field label="Notizen">
            <Textarea v-model="form.notes" rows="2" placeholder="Zusätzliche Infos…" />
          </Field>
        </section>

        <section class="flex flex-col gap-4" aria-labelledby="expense-payment-heading">
          <h2 id="expense-payment-heading" class="text-heading font-semibold text-ink">Zahlung</h2>

          <PaymentFields
            v-if="mode === 'create'"
            v-model:status="form.paymentStatus"
            v-model:payment-date="form.paymentDate"
            v-model:account="form.paymentAccount"
            v-model:due-date="form.dueDate"
            :accounts="accounts"
          />

          <template v-else>
            <div class="flex flex-wrap items-center gap-3">
              <StatusPill :variant="paymentPill.variant">{{ paymentPill.label }}</StatusPill>
              <p v-if="paymentSummary" class="text-small text-ink-2 tabular">
                {{ paymentSummary }}
              </p>
            </div>

            <div v-if="isPaid && !isLegacyPaid">
              <Button size="sm" :loading="undoingPayment" @click="confirmUndoPayment">
                Zahlung rückgängig machen
              </Button>
            </div>

            <template v-else-if="!isPaid">
              <div v-if="!showRecordPayment">
                <Button size="sm" @click="openRecordPayment">Zahlung erfassen</Button>
              </div>
              <div v-else class="flex flex-col gap-4 rounded-md border border-line p-4">
                <PaymentFields
                  status="paid"
                  :show-status-toggle="false"
                  :payment-date="recordPaymentDate"
                  :account="recordPaymentAccount"
                  :due-date="null"
                  :accounts="accounts"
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
                  <Button size="sm" :loading="recordingPayment" @click="confirmRecordPayment">
                    Zahlung erfassen
                  </Button>
                </div>
              </div>
            </template>
          </template>
        </section>
      </div>
    </div>
  </div>
</template>
