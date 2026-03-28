<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  PhFilePdf,
  PhImage,
  PhX,
  PhArrowsClockwise,
  PhInfo,
  PhCaretDown,
  PhFloppyDisk,
  PhTrash,
} from '@phosphor-icons/vue'
import { useRoute, useRouter } from 'vue-router'
import type { Category, Project, Settings } from '../../../../shared/types'
import { activeYear } from '../../composables/useAppState'
import { pendingDropFile } from '../../composables/usePendingFile'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import InputField from '../../components/ui/InputField.vue'
import Input from '../../components/ui/input/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import Button from '../../components/ui/button/Button.vue'
import DropZone from '../../components/ui/DropZone.vue'
import PageHeader from '../../components/PageHeader.vue'
import CustomSelect from '../../components/ui/CustomSelect.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import Modal from '../../components/ui/Modal.vue'
import type { SelectOption } from '../../components/ui/CustomSelect.vue'

const route = useRoute()
const router = useRouter()
const dialog = useDialog()
const { showError, showInfo, showSuccess } = useFeedback()

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const loading = ref(false)
const saving = ref(false)
const deleting = ref(false)
const selectedFile = ref<File | null>(null)
const filePreviewUrl = ref<string | null>(null)
const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)
const showOcrDetails = ref(false)

const confidenceLabel = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return ''
  if (value >= 0.75) return 'Hohe Konfidenz'
  if (value >= 0.45) return 'Mittlere Konfidenz'
  return 'Niedrige Konfidenz — bitte prüfen'
}
const showNewCategoryModal = ref(false)
const showNewProjectModal = ref(false)
const newCategoryName = ref('')
const newProjectName = ref('')
const savingCategory = ref(false)
const savingProject = ref(false)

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

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: 0,
  business_use_percent: 100,
  category_name: '',
  project_id: '' as string,
  account_name: '',
  account_type: 'business' as 'business' | 'private',
  description: '',
  notes: '',
  file_path: null as string | null,
  is_deductible: 1,
  ocr_raw: null as string | null,
})

const expenseId = computed(() => {
  const raw = route.params.id
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
})

const isEditMode = computed(() => expenseId.value !== null)

const previewMime = computed(() => selectedFile.value?.type || '')
const isPdfPreview = computed(() => previewMime.value === 'application/pdf')
const isImagePreview = computed(() => previewMime.value.startsWith('image/'))
const pdfPreviewSrc = computed(() => (filePreviewUrl.value ? `${filePreviewUrl.value}#zoom=page-width` : null))

const fileName = computed(() => selectedFile.value?.name || form.value.file_path?.split('/').pop() || '')
const fileSize = computed(() => {
  if (!selectedFile.value) return ''
  const bytes = selectedFile.value.size
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
})

const sanitizeFilePart = (value: string) =>
  value.trim().replace(/[^a-zA-Z0-9\-_ ]/g, '').replace(/\s+/g, '_') || 'Beleg'

const canSave = computed(
  () => form.value.amount > 0 && !!form.value.description.trim() && !!form.value.category_name
)

const categoryOptions = computed<SelectOption[]>(() =>
  categories.value.map((c) => ({
    value: c.name,
    label: c.name,
    description: c.is_deductible ? 'abziehbar' : 'nicht abziehbar',
  }))
)

const projectOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Kein Projekt' },
  ...projects.value.filter((p) => !p.is_archived || p.id === form.value.project_id).map((p) => ({
    value: p.id,
    label: p.name,
  })),
])

const accountOptions = computed<SelectOption[]>(() =>
  accounts.value.map((a) => ({
    value: a.name,
    label: `${a.name} (${a.type === 'business' ? 'Geschäftlich' : 'Privat'})`,
  }))
)

const effectiveAmount = computed(() =>
  ((form.value.amount * form.value.business_use_percent) / 100).toFixed(2)
)

const privateAmount = computed(() =>
  (form.value.amount - Number(effectiveAmount.value)).toFixed(2)
)

const findSuggestedCategory = (suggestion: string | null): string | null => {
  if (!suggestion) return null
  const normalized = suggestion.trim().toLowerCase()
  const exact = categories.value.find((c) => c.name.trim().toLowerCase() === normalized)
  if (exact) return exact.name
  const fuzzy = categories.value.find((c) => {
    const cand = c.name.trim().toLowerCase()
    return cand.includes(normalized) || normalized.includes(cand)
  })
  return fuzzy?.name || null
}

// File handling
const removeFile = () => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  selectedFile.value = null
  form.value.file_path = null
}

watch(selectedFile, async (file) => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  if (file) {
    filePreviewUrl.value = URL.createObjectURL(file)
  }
})

watch(() => form.value.account_name, (accountName) => {
  const account = accounts.value.find((a) => a.name === accountName)
  if (account) form.value.account_type = account.type
})

watch(() => form.value.category_name, (categoryName) => {
  const category = categories.value.find((c) => c.name === categoryName)
  if (category) form.value.is_deductible = category.is_deductible ? 1 : 0
})

onBeforeUnmount(() => {
  if (filePreviewUrl.value) URL.revokeObjectURL(filePreviewUrl.value)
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

const applyOCRSuggestion = () => {
  if (!ocrSuggestion.value) return
  if (ocrSuggestion.value.date) form.value.date = ocrSuggestion.value.date
  if (ocrSuggestion.value.amount !== null) form.value.amount = ocrSuggestion.value.amount
  const bestDesc = ocrSuggestion.value.description || ocrSuggestion.value.vendor
  if (bestDesc) form.value.description = bestDesc
  const mapped = findSuggestedCategory(ocrSuggestion.value.category_suggestion)
  if (mapped) form.value.category_name = mapped
  form.value.ocr_raw = ocrSuggestion.value.rawResponse

  if (ocrSuggestion.value.foreignCurrency) {
    ocrInfo.value = `Fremdwährung erkannt (${ocrSuggestion.value.currency || 'N/A'}). CHF-Betrag bitte manuell prüfen.`
  } else {
    ocrInfo.value = mapped
      ? `OCR übernommen — Kategorie „${mapped}" gesetzt.`
      : 'OCR übernommen. Bitte prüfen.'
  }
}

const runOCR = async (isAuto = false) => {
  if (!selectedFile.value && !form.value.file_path) {
    ocrError.value = 'Bitte zuerst einen Beleg auswählen.'
    return
  }

  ocrError.value = null
  ocrInfo.value = null
  ocrSuggestion.value = null
  isOCRScanning.value = true

  try {
    let result
    const selected = selectedFile.value
    const categoryOptions = categories.value.map((c) => c.name)

    if (selected) {
      const base64 = await fileToBase64(selected)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selected.type || 'application/octet-stream',
        categoryOptions,
      })
    } else if (form.value.file_path) {
      result = await window.api.ocr.scanReceipt(form.value.file_path, categoryOptions)
    } else {
      throw new Error('Kein gültiger OCR-Eingang.')
    }

    ocrSuggestion.value = result
    if (isAuto) {
      applyOCRSuggestion()
      ocrInfo.value = 'Felder aus Beleg ausgefüllt — bitte kurz prüfen.'
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    ocrError.value = `OCR fehlgeschlagen: ${message}`
  } finally {
    isOCRScanning.value = false
  }
}

const loadDependencies = async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()

  const defaultAccount = accounts.value.find((a) => a.is_default) || accounts.value[0]
  if (defaultAccount) {
    form.value.account_name = defaultAccount.name
    form.value.account_type = defaultAccount.type
  }
}

const loadExpense = async () => {
  if (!expenseId.value) return
  const allTransactions = await window.api.transactions.list(activeYear.value)
  const expense = allTransactions.find((e: any) => e.id === expenseId.value)

  if (!expense || expense.type !== 'expense') {
    showError('Ausgabe wurde nicht gefunden.')
    await router.push('/expenses')
    return
  }

  form.value = {
    date: expense.date,
    amount: expense.amount,
    business_use_percent: expense.business_use_percent,
    category_name: expense.category_name || '',
    project_id: expense.project_id || '',
    account_name: expense.account_name || '',
    account_type: expense.account_type || 'business',
    description: expense.description || '',
    notes: expense.notes || '',
    file_path: expense.file_path,
    is_deductible: expense.is_deductible,
    ocr_raw: expense.ocr_raw,
  }
}

const persistReceiptIfNeeded = async (): Promise<string | null> => {
  if (!selectedFile.value) return form.value.file_path

  const extSource = ((selectedFile.value as any).path as string | undefined) || selectedFile.value.name
  const extPart = extSource.split('.').pop() || 'bin'
  const ext = extPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  const safeDesc = sanitizeFilePart(form.value.description || 'Beleg')
  const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
  const seq = String(nextNumber).padStart(3, '0')
  const formatStr = `REC-${activeYear.value}-${seq}_${safeDesc}.${ext}`

  const pathFromElectron = (selectedFile.value as any).path as string | undefined
  if (pathFromElectron) {
    return await window.api.transactions.saveReceipt(pathFromElectron, activeYear.value, formatStr)
  }

  const base64 = await fileToBase64(selectedFile.value)
  return await window.api.transactions.saveReceiptBuffer(base64, activeYear.value, formatStr)
}

const saveExpense = async () => {
  if (!canSave.value || saving.value) return

  saving.value = true
  try {
    const filePath = await persistReceiptIfNeeded()
    const payload = {
      date: form.value.date,
      amount: Number(form.value.amount),
      type: 'expense' as const,
      business_use_percent: Number(form.value.business_use_percent),
      category_name: form.value.category_name || null,
      is_deductible: form.value.is_deductible,
      account_name: form.value.account_name || null,
      account_type: form.value.account_type,
      description: form.value.description || null,
      notes: form.value.notes || null,
      file_path: filePath,
      invoice_id: null,
      project_id: form.value.project_id || null,
      ocr_raw: form.value.ocr_raw,
    }

    if (expenseId.value) {
      await window.api.transactions.update(expenseId.value, payload)
      showSuccess('Ausgabe gespeichert.')
    } else {
      await window.api.transactions.create(payload as any)
      showSuccess('Ausgabe erfasst.')
    }

    await router.push('/expenses')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Ausgabe konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

const deleteExpense = async () => {
  if (!expenseId.value || deleting.value) return

  const shouldDelete = await dialog.confirm({
    title: 'Ausgabe löschen',
    message: 'Möchtest du diese Ausgabe wirklich löschen?',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    variant: 'danger',
  })
  if (!shouldDelete) return

  deleting.value = true
  try {
    await window.api.transactions.softDelete(expenseId.value)
    showInfo('Ausgabe wurde gelöscht.')
    await router.push('/expenses')
  } finally {
    deleting.value = false
  }
}

// Inline category creation
const createCategory = async () => {
  if (!newCategoryName.value.trim()) return
  savingCategory.value = true
  try {
    const all = await window.api.settings.getActiveCategories()
    const newCat = { name: newCategoryName.value.trim(), is_deductible: true, is_archived: false }
    await window.api.settings.setCategories([...all, newCat])
    categories.value = await window.api.settings.getActiveCategories()
    form.value.category_name = newCategoryName.value.trim()
    newCategoryName.value = ''
    showNewCategoryModal.value = false
  } catch (error) {
    showError('Kategorie konnte nicht erstellt werden.')
  } finally {
    savingCategory.value = false
  }
}

// Inline project creation
const createProject = async () => {
  if (!newProjectName.value.trim()) return
  savingProject.value = true
  try {
    const all = await window.api.settings.getProjects()
    const allList = (all as any).projects || all || []
    const newProj = { id: crypto.randomUUID(), name: newProjectName.value.trim(), is_archived: false }
    await window.api.settings.setProjects([...allList, newProj])
    projects.value = await window.api.settings.getActiveProjects()
    form.value.project_id = newProj.id
    newProjectName.value = ''
    showNewProjectModal.value = false
  } catch (error) {
    showError('Projekt konnte nicht erstellt werden.')
  } finally {
    savingProject.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (isEditMode.value) {
      await loadExpense()
    } else if (pendingDropFile.value) {
      selectedFile.value = pendingDropFile.value
      pendingDropFile.value = null
      await runOCR(true)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Ausgabe konnte nicht geladen werden: ${message}`)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="h-full overflow-y-auto">
    <div class="p-6 max-w-5xl mx-auto w-full space-y-6 pb-20">
      <!-- Header -->
      <PageHeader
        :title="isEditMode ? 'Ausgabe bearbeiten' : 'Neue Ausgabe'"
        :show-back="true"
        back-label="Ausgaben"
        @back="router.push('/expenses')"
      >
        <template #actions>
          <Button
            v-if="isEditMode"
            variant="ghost"
            size="sm"
            :disabled="deleting"
            @click="deleteExpense"
            class="text-danger hover:bg-danger-bg"
          >
            <PhTrash :size="15" class="mr-1" />
            Löschen
          </Button>
          <Button variant="primary" :disabled="!canSave || saving" :loading="saving" @click="saveExpense">
            <PhFloppyDisk :size="15" class="mr-1" />
            {{ saving ? 'Speichert…' : 'Ausgabe speichern' }}
          </Button>
        </template>
      </PageHeader>

      <div v-if="loading" class="h-72 rounded-lg bg-bg-hover animate-pulse" />

      <div v-else class="grid grid-cols-1 xl:grid-cols-[1.1fr_1fr] gap-6">

        <!-- Left: Booking data -->
        <section class="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-4">
          <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide">Buchungsdaten</h2>

          <!-- Date + Amount -->
          <div class="grid grid-cols-2 gap-3">
            <InputField>
              <template #label>
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-medium text-text-secondary">Datum</span>
                  <span
                    v-if="ocrSuggestion?.date_confidence !== undefined && ocrSuggestion?.date_confidence !== null"
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="{
                      'bg-success': ocrSuggestion.date_confidence >= 0.75,
                      'bg-warning': ocrSuggestion.date_confidence >= 0.45 && ocrSuggestion.date_confidence < 0.75,
                      'bg-danger': ocrSuggestion.date_confidence < 0.45,
                    }"
                    :title="confidenceLabel(ocrSuggestion.date_confidence)"
                  />
                </div>
              </template>
              <CustomDatePicker v-model="form.date" />
            </InputField>
            <InputField>
              <template #label>
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-medium text-text-secondary">Betrag (CHF)</span>
                  <span
                    v-if="ocrSuggestion?.amount_confidence !== undefined && ocrSuggestion?.amount_confidence !== null"
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="{
                      'bg-success': ocrSuggestion.amount_confidence >= 0.75,
                      'bg-warning': ocrSuggestion.amount_confidence >= 0.45 && ocrSuggestion.amount_confidence < 0.75,
                      'bg-danger': ocrSuggestion.amount_confidence < 0.45,
                    }"
                    :title="confidenceLabel(ocrSuggestion.amount_confidence)"
                  />
                </div>
              </template>
              <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
            </InputField>
          </div>

          <!-- Description -->
          <InputField>
            <template #label>
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-medium text-text-secondary">Beschreibung *</span>
                <span
                  v-if="ocrSuggestion?.vendor_confidence !== undefined && ocrSuggestion?.vendor_confidence !== null"
                  class="w-2 h-2 rounded-full shrink-0"
                  :class="{
                    'bg-success': ocrSuggestion.vendor_confidence >= 0.75,
                    'bg-warning': ocrSuggestion.vendor_confidence >= 0.45 && ocrSuggestion.vendor_confidence < 0.75,
                    'bg-danger': ocrSuggestion.vendor_confidence < 0.45,
                  }"
                  :title="confidenceLabel(ocrSuggestion.vendor_confidence)"
                />
              </div>
            </template>
            <Input
              type="text"
              v-model="form.description"
              placeholder="z.B. Mietkosten März"
              class="w-full"
            />
          </InputField>

          <!-- Category -->
          <InputField label="Kategorie *">
            <CustomSelect
              v-model="form.category_name"
              :options="categoryOptions"
              placeholder="Kategorie wählen…"
              :searchable="categoryOptions.length > 5"
              add-label="Neue Kategorie erstellen"
              @add="showNewCategoryModal = true"
            />
          </InputField>

          <!-- Project -->
          <InputField label="Projekt">
            <CustomSelect
              v-model="form.project_id"
              :options="projectOptions"
              add-label="Neues Projekt erstellen"
              @add="showNewProjectModal = true"
            />
          </InputField>

          <!-- Account + Business share -->
          <div class="grid grid-cols-2 gap-3">
            <InputField label="Konto">
              <CustomSelect
                v-model="form.account_name"
                :options="accountOptions"
              />
            </InputField>

            <InputField>
              <template #label>
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-medium text-text-secondary">Geschäftl. Anteil (%)</span>
                  <span
                    class="cursor-help text-text-muted hover:text-text-secondary"
                    title="Anteil der Ausgabe, der geschäftlich genutzt wird. Z.B. 80% = 80% abziehbar als Geschäftsausgabe, 20% Privatanteil (nicht abziehbar)."
                  >
                    <PhInfo :size="13" />
                  </span>
                </div>
              </template>
              <Input type="number" min="1" max="100" v-model="form.business_use_percent" class="w-full" />
            </InputField>
          </div>

          <!-- Amount breakdown (when partial business use) -->
          <div
            v-if="form.business_use_percent < 100 && form.amount > 0"
            class="rounded-md border border-border-subtle bg-bg px-3 py-2.5 text-sm grid grid-cols-2 gap-2"
          >
            <div class="text-text-secondary">Geschäftsanteil</div>
            <div class="text-right font-medium tabular-nums text-text-primary">
              CHF {{ effectiveAmount }}
            </div>
            <div class="text-text-secondary">Privatanteil</div>
            <div class="text-right font-medium tabular-nums text-text-muted">
              CHF {{ privateAmount }}
            </div>
          </div>

          <!-- Notes -->
          <InputField label="Notizen">
            <Textarea v-model="form.notes" rows="2" placeholder="Interne Bemerkungen…" />
          </InputField>
        </section>

        <!-- Right: Receipt + OCR -->
        <section class="rounded-lg border border-border-subtle bg-bg-surface p-5 space-y-4">
          <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wide">Beleg & OCR</h2>

          <!-- File area -->
          <div>
            <!-- Existing file (edit mode, no new file selected) -->
            <div
              v-if="form.file_path && !selectedFile"
              class="flex items-center gap-3 p-3 rounded-lg border border-border bg-bg"
            >
              <PhFilePdf :size="24" class="text-danger shrink-0" />
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-text-primary truncate">
                  {{ form.file_path.split('/').pop() }}
                </p>
                <p class="text-xs text-text-muted">Gespeicherter Beleg</p>
              </div>
              <button
                type="button"
                class="p-1 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors"
                title="Beleg entfernen"
                @click="form.file_path = null"
              >
                <PhX :size="14" />
              </button>
            </div>

            <!-- New file selected -->
            <div v-else-if="selectedFile" class="flex items-center gap-3 p-3 rounded-lg border border-border bg-bg">
              <component
                :is="isPdfPreview ? PhFilePdf : PhImage"
                :size="24"
                class="shrink-0"
                :class="isPdfPreview ? 'text-danger' : 'text-accent'"
              />
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-text-primary truncate">{{ fileName }}</p>
                <p class="text-xs text-text-muted">{{ fileSize }}</p>
              </div>
              <button
                type="button"
                class="p-1 rounded text-text-muted hover:text-danger hover:bg-danger-bg transition-colors"
                title="Datei entfernen"
                @click="removeFile"
              >
                <PhX :size="14" />
              </button>
            </div>

            <!-- Drop zone (no file) -->
            <DropZone v-else v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
          </div>

          <!-- OCR scanning indicator -->
          <div
            v-if="isOCRScanning"
            class="flex items-center gap-2 text-sm text-text-secondary"
          >
            <PhArrowsClockwise :size="15" class="animate-spin text-accent" />
            Beleg wird analysiert…
          </div>

          <!-- OCR info -->
          <div
            v-if="ocrInfo && !isOCRScanning"
            class="rounded-md bg-success-bg border border-success/40 px-3 py-2 text-sm text-success"
          >
            <p>{{ ocrInfo }}</p>
            <p v-if="ocrSuggestion" class="mt-1.5 text-xs text-success/70 flex items-center gap-3">
              <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-success inline-block" /> Hoch</span>
              <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-warning inline-block" /> Mittel</span>
              <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-danger inline-block" /> Niedrig — prüfen</span>
            </p>
          </div>

          <!-- OCR error -->
          <div
            v-if="ocrError"
            class="rounded-md bg-danger-bg border border-danger px-3 py-2 text-sm text-danger"
          >
            {{ ocrError }}
          </div>

          <!-- OCR button (manual trigger) -->
          <Button
            v-if="(selectedFile || form.file_path) && !isOCRScanning"
            variant="secondary"
            @click="runOCR(false)"
            class="w-full justify-center"
          >
            <PhArrowsClockwise :size="15" class="mr-1.5" />
            {{ ocrSuggestion ? 'Neu analysieren' : 'Beleg analysieren (OCR)' }}
          </Button>

          <!-- OCR raw details (collapsible) -->
          <div v-if="form.ocr_raw">
            <button
              type="button"
              @click="showOcrDetails = !showOcrDetails"
              class="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-secondary transition-colors"
            >
              <PhCaretDown
                :size="11"
                class="transition-transform"
                :class="showOcrDetails ? 'rotate-180' : ''"
              />
              OCR-Rohdaten
            </button>
            <div
              v-if="showOcrDetails"
              class="mt-2 rounded-md bg-bg border border-border px-3 py-2 text-xs text-text-muted font-mono leading-relaxed max-h-32 overflow-y-auto"
            >
              {{ form.ocr_raw }}
            </div>
          </div>

          <!-- File preview -->
          <div v-if="selectedFile && filePreviewUrl" class="space-y-2">
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide">Vorschau</p>
            <iframe
              v-if="isPdfPreview"
              :src="pdfPreviewSrc || filePreviewUrl"
              class="w-full rounded-lg border border-border-subtle bg-white border-0"
              style="aspect-ratio: 210/297"
              title="PDF Vorschau"
            />
            <img
              v-else-if="isImagePreview"
              :src="filePreviewUrl"
              alt="Beleg Vorschau"
              class="w-full object-contain rounded-lg border border-border-subtle bg-white"
              style="aspect-ratio: 210/297"
            />
          </div>
        </section>
      </div>
    </div>

    <!-- New Category Modal -->
    <Modal :open="showNewCategoryModal" title="Neue Kategorie" size="sm" @close="showNewCategoryModal = false">
      <template #body>
        <InputField label="Kategorienname *">
          <Input v-model="newCategoryName" placeholder="z.B. Büromaterial" autofocus />
        </InputField>
        <p class="text-xs text-text-muted mt-2">
          Neue Kategorien werden als steuerlich abziehbar angelegt. Du kannst dies in den Einstellungen ändern.
        </p>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showNewCategoryModal = false">Abbrechen</Button>
        <Button
          variant="primary"
          :disabled="!newCategoryName.trim() || savingCategory"
          :loading="savingCategory"
          @click="createCategory"
        >
          Erstellen
        </Button>
      </template>
    </Modal>

    <!-- New Project Modal -->
    <Modal :open="showNewProjectModal" title="Neues Projekt" size="sm" @close="showNewProjectModal = false">
      <template #body>
        <InputField label="Projektname *">
          <Input v-model="newProjectName" placeholder="z.B. Website Redesign" autofocus />
        </InputField>
      </template>
      <template #footer>
        <Button variant="ghost" @click="showNewProjectModal = false">Abbrechen</Button>
        <Button
          variant="primary"
          :disabled="!newProjectName.trim() || savingProject"
          :loading="savingProject"
          @click="createProject"
        >
          Erstellen
        </Button>
      </template>
    </Modal>
  </div>
</template>
