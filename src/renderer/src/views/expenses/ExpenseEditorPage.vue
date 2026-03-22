<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { FileText, List, Save, Trash2 } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import type { Category, Project, Settings } from '../../../../shared/types'
import { activeYear } from '../../composables/useAppState'
import { useDialog } from '../../composables/useDialog'
import { useFeedback } from '../../composables/useFeedback'
import InputField from '../../components/ui/InputField.vue'
import Select from '../../components/ui/Select.vue'
import Input from '../../components/ui/input/Input.vue'
import Textarea from '../../components/ui/Textarea.vue'
import Button from '../../components/ui/button/Button.vue'
import DropZone from '../../components/ui/DropZone.vue'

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
const pdfPreviewExpanded = ref(false)
const receiptNumberPreview = ref<number | null>(null)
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

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: 0,
  business_use_percent: 100,
  category_name: '',
  account_name: '',
  account_type: 'business' as 'business' | 'private',
  project_id: '',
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

const sanitizeFilePart = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

const plannedReceiptPath = computed(() => {
  if (!selectedFile.value || !receiptNumberPreview.value) return null
  const extPart = selectedFile.value.name.split('.').pop() || 'bin'
  const ext = extPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  const safeDesc = sanitizeFilePart(form.value.description || 'Beleg')
  const seq = String(receiptNumberPreview.value).padStart(3, '0')
  const fileName = `REC-${activeYear.value}-${seq}_${safeDesc}.${ext}`
  return `${activeYear.value}/REC/${fileName}`
})

const canSave = computed(() =>
  form.value.amount > 0 && !!form.value.description.trim() && !!form.value.category_name
)

const confidenceClass = (value: number | null) => {
  if (value === null) return 'text-text-muted'
  if (value >= 0.8) return 'text-success'
  if (value >= 0.5) return 'text-warning'
  return 'text-danger'
}

const confidenceLabel = (value: number | null) => {
  if (value === null) return 'Unbekannt'
  if (value >= 0.8) return 'Hoch'
  if (value >= 0.5) return 'Mittel'
  return 'Niedrig'
}

const confidenceDotClass = (value: number | null) => {
  if (value === null) return 'bg-bg-active'
  if (value >= 0.8) return 'bg-success'
  if (value >= 0.5) return 'bg-warning'
  return 'bg-danger'
}

const findSuggestedCategory = (suggestion: string | null): string | null => {
  if (!suggestion) return null
  const normalized = suggestion.trim().toLowerCase()
  if (!normalized) return null

  const exact = categories.value.find((item) => item.name.trim().toLowerCase() === normalized)
  if (exact) return exact.name

  const fuzzy = categories.value.find((item) => {
    const candidate = item.name.trim().toLowerCase()
    return candidate.includes(normalized) || normalized.includes(candidate)
  })
  return fuzzy?.name || null
}

const togglePdfPreviewSize = () => {
  pdfPreviewExpanded.value = !pdfPreviewExpanded.value
}

const openPreviewInWindow = () => {
  if (!filePreviewUrl.value) return
  window.open(filePreviewUrl.value, '_blank')
}

watch(
  selectedFile,
  async (file) => {
    if (filePreviewUrl.value) {
      URL.revokeObjectURL(filePreviewUrl.value)
      filePreviewUrl.value = null
    }

    if (file) {
      pdfPreviewExpanded.value = false
      filePreviewUrl.value = URL.createObjectURL(file)
      receiptNumberPreview.value = await window.api.transactions.getNextReceiptNumber(activeYear.value)
      if (!isOCRScanning.value) {
        void runOCR(true)
      }
    } else {
      receiptNumberPreview.value = null
    }
  }
)

watch(
  () => form.value.account_name,
  (accountName) => {
    const account = accounts.value.find((item) => item.name === accountName)
    if (account) {
      form.value.account_type = account.type
    }
  }
)

watch(
  () => form.value.category_name,
  (categoryName) => {
    const category = categories.value.find((item) => item.name === categoryName)
    if (category) {
      form.value.is_deductible = category.is_deductible ? 1 : 0
    }
  }
)

onBeforeUnmount(() => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
  }
})

const fileToBase64 = async (file: File): Promise<string> => {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string') {
        reject(new Error('Datei konnte nicht gelesen werden.'))
        return
      }
      const base64 = result.split(',')[1]
      if (!base64) {
        reject(new Error('Datei konnte nicht als Base64 verarbeitet werden.'))
        return
      }
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'))
    reader.readAsDataURL(file)
  })
}

const applyOCRSuggestion = () => {
  if (!ocrSuggestion.value) return
  if (ocrSuggestion.value.date) form.value.date = ocrSuggestion.value.date
  if (ocrSuggestion.value.amount !== null) form.value.amount = ocrSuggestion.value.amount
  const bestDescription = ocrSuggestion.value.description || ocrSuggestion.value.vendor
  if (bestDescription) form.value.description = bestDescription
  const mappedCategory = findSuggestedCategory(ocrSuggestion.value.category_suggestion)
  if (mappedCategory) form.value.category_name = mappedCategory
  form.value.ocr_raw = ocrSuggestion.value.rawResponse

  if (ocrSuggestion.value.foreignCurrency) {
    ocrInfo.value = `Fremdwährung erkannt (${ocrSuggestion.value.currency || 'N/A'}). Bitte CHF-Betrag manuell prüfen.`
  } else {
    ocrInfo.value = mappedCategory
      ? `OCR übernommen: Beschreibung und Kategorie „${mappedCategory}“ gesetzt.`
      : 'OCR übernommen: Beschreibung und Betrag aktualisiert.'
  }
}

const runOCR = async (isAuto = false) => {
  if (!selectedFile.value && !form.value.file_path) {
    ocrError.value = 'Bitte zuerst einen Beleg auswählen oder vorhandenen Beleg verwenden.'
    return
  }

  ocrError.value = null
  ocrInfo.value = null
  ocrSuggestion.value = null
  isOCRScanning.value = true

  try {
    let result
    const selected = selectedFile.value
    const localPath = selected ? ((selected as any).path as string | undefined) : undefined
    const categoryOptions = categories.value.map((item) => item.name)

    if (localPath && selected) {
      const base64 = await fileToBase64(selected)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selected.type || 'application/octet-stream',
        categoryOptions,
      })
    } else if (form.value.file_path) {
      result = await window.api.ocr.scanReceipt(form.value.file_path, categoryOptions)
    } else if (selected) {
      const base64 = await fileToBase64(selected)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selected.type || 'application/octet-stream',
        categoryOptions,
      })
    } else {
      throw new Error('Kein gültiger OCR-Eingang verfügbar.')
    }

    ocrSuggestion.value = result
    if (isAuto) {
      applyOCRSuggestion()
      ocrInfo.value = 'OCR automatisch übernommen. Bitte kurz prüfen.'
    } else {
      ocrInfo.value = 'OCR-Vorschlag gefunden. Bitte prüfen und übernehmen.'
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

  const defaultAccount = accounts.value.find((item) => item.is_default) || accounts.value[0]
  if (defaultAccount) {
    form.value.account_name = defaultAccount.name
    form.value.account_type = defaultAccount.type
  }
}

const loadExpense = async () => {
  if (!expenseId.value) return
  const allTransactions = await window.api.transactions.list(activeYear.value)
  const expense = allTransactions.find((entry) => entry.id === expenseId.value)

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
    account_name: expense.account_name || '',
    account_type: expense.account_type || 'business',
    project_id: expense.project_id || '',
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

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (isEditMode.value) {
      await loadExpense()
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
  <div class="h-full flex flex-col p-8 pb-20 max-w-6xl mx-auto space-y-6">
    <div class="flex items-center justify-between gap-4">
      <div>
        <p class="text-xs uppercase tracking-[0.14em] text-text-muted">Primärbereich</p>
        <h1 class="mt-1 text-2xl font-semibold text-text-primary">
          {{ isEditMode ? 'Ausgabe bearbeiten' : 'Neue Ausgabe' }}
        </h1>
        <p class="text-sm text-text-secondary mt-2">
          {{ isEditMode ? 'Details anpassen und speichern.' : 'Ausgabe mit Beleg und OCR in einem Ablauf erfassen.' }}
        </p>
      </div>
      <Button variant="secondary" @click="router.push('/expenses')">
        <List class="w-4 h-4" aria-hidden="true" />
        Zur Ausgabenliste
      </Button>
    </div>

    <div v-if="loading" class="h-72 rounded-lg bg-bg-hover animate-pulse" />

    <div v-else class="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-6">
      <section class="rounded-lg border border-border-subtle bg-bg-surface p-6 space-y-5">
        <h2 class="text-base font-semibold text-text-primary">Buchungsdaten</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Datum">
            <Input type="date" v-model="form.date" class="w-full" />
          </InputField>
          <InputField label="Betrag (CHF)">
            <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
          </InputField>
        </div>

        <InputField label="Beschreibung">
          <Input type="text" v-model="form.description" placeholder="z. B. Mietkosten März" class="w-full" />
        </InputField>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Kategorie">
            <Select v-model="form.category_name">
              <option disabled value="">Kategorie wählen…</option>
              <option v-for="category in categories" :key="category.name" :value="category.name">
                {{ category.name }}
              </option>
            </Select>
          </InputField>

          <InputField label="Projekt (optional)">
            <Select v-model="form.project_id">
              <option value="">Kein Projekt</option>
              <option
                v-for="project in projects.filter((p) => !p.is_archived || p.id === form.project_id)"
                :key="project.id"
                :value="project.id"
              >
                {{ project.name }}
              </option>
            </Select>
          </InputField>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputField label="Bankkonto">
            <Select v-model="form.account_name">
              <option v-for="account in accounts" :key="account.name" :value="account.name">
                {{ account.name }} ({{ account.type === 'business' ? 'Geschäftlich' : 'Privat' }})
              </option>
            </Select>
          </InputField>

          <InputField label="Geschäftlicher Anteil (%)" hint="Nur der geschäftliche Teil wird berücksichtigt.">
            <Input type="number" min="1" max="100" v-model="form.business_use_percent" class="w-full" />
          </InputField>
        </div>

        <InputField label="Interne Notizen">
          <Textarea v-model="form.notes" rows="3" placeholder="Zusätzliche Informationen…" />
        </InputField>
      </section>

      <section class="rounded-lg border border-border-subtle bg-bg-surface p-6 space-y-4">
        <h2 class="text-base font-semibold text-text-primary">Beleg & OCR</h2>

        <InputField label="Beleg / Quittung">
          <div
            v-if="form.file_path && !selectedFile"
            class="mb-2 flex items-center gap-2 px-3 py-2 rounded-md bg-bg-hover text-sm text-text-secondary"
          >
            <FileText class="w-4 h-4 shrink-0 text-text-muted" aria-hidden="true" />
            <span class="truncate flex-1">{{ form.file_path.split('/').pop() }}</span>
            <span class="text-xs text-text-muted shrink-0">gespeichert</span>
          </div>
          <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
        </InputField>

        <div v-if="plannedReceiptPath" class="rounded-md border border-border-subtle bg-bg px-3 py-2 text-sm">
          <div class="text-xs uppercase tracking-wide text-text-muted">Speicherort beim Speichern</div>
          <div class="mt-1 font-medium text-text-primary break-all">{{ plannedReceiptPath }}</div>
        </div>

        <div
          v-if="selectedFile && filePreviewUrl"
          class="rounded-md border border-border-subtle bg-bg-elevated p-3 space-y-2"
        >
          <div class="text-xs font-semibold text-text-secondary uppercase tracking-wider">Beleg-Vorschau</div>
          <div class="text-xs text-text-muted">{{ selectedFile.name }}</div>
          <div class="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" @click="togglePdfPreviewSize">
              {{ pdfPreviewExpanded ? 'Kompakter' : 'Größer' }}
            </Button>
            <Button type="button" variant="ghost" size="sm" @click="openPreviewInWindow">
              Neues Fenster
            </Button>
          </div>
          <iframe
            v-if="isPdfPreview"
            :src="pdfPreviewSrc || filePreviewUrl"
            class="w-full rounded border border-border-subtle bg-white"
            :class="pdfPreviewExpanded ? 'h-[78vh]' : 'h-[60vh]'"
            title="PDF Vorschau"
          />
          <img
            v-else-if="isImagePreview"
            :src="filePreviewUrl"
            alt="Beleg Vorschau"
            class="w-full max-h-56 object-contain rounded border border-border-subtle bg-white"
          />
          <p v-else class="text-xs text-text-muted">Für diesen Dateityp ist keine Inline-Vorschau verfügbar.</p>
        </div>

        <div v-if="ocrError" class="rounded-md border border-danger bg-danger-bg px-3 py-2 text-sm text-danger">
          {{ ocrError }}
        </div>

        <div
          v-if="ocrInfo && !ocrSuggestion"
          class="rounded-md border border-[var(--info)] bg-info-bg px-3 py-2 text-sm text-info"
        >
          {{ ocrInfo }}
        </div>

        <div v-if="ocrSuggestion" class="rounded-md border border-border bg-bg-elevated p-3 space-y-3">
          <div class="text-xs font-semibold text-text-secondary uppercase tracking-wider">OCR Vorschlag</div>
          <div class="grid grid-cols-2 gap-2 text-sm">
            <div class="text-text-secondary">Datum</div>
            <div class="text-text-primary flex items-center justify-between gap-2">
              <span>{{ ocrSuggestion.date || '—' }}</span>
              <span class="text-xs inline-flex items-center gap-1" :class="confidenceClass(ocrSuggestion.date_confidence)">
                <span class="w-2 h-2 rounded-full" :class="confidenceDotClass(ocrSuggestion.date_confidence)" />
                {{ confidenceLabel(ocrSuggestion.date_confidence) }}
              </span>
            </div>

            <div class="text-text-secondary">Betrag</div>
            <div class="text-text-primary tabular-nums flex items-center justify-between gap-2">
              <span>{{ ocrSuggestion.amount ?? '—' }}</span>
              <span class="text-xs inline-flex items-center gap-1" :class="confidenceClass(ocrSuggestion.amount_confidence)">
                <span class="w-2 h-2 rounded-full" :class="confidenceDotClass(ocrSuggestion.amount_confidence)" />
                {{ confidenceLabel(ocrSuggestion.amount_confidence) }}
              </span>
            </div>

            <div class="text-text-secondary">Anbieter</div>
            <div class="text-text-primary flex items-center justify-between gap-2">
              <span>{{ ocrSuggestion.vendor || '—' }}</span>
              <span class="text-xs inline-flex items-center gap-1" :class="confidenceClass(ocrSuggestion.vendor_confidence)">
                <span class="w-2 h-2 rounded-full" :class="confidenceDotClass(ocrSuggestion.vendor_confidence)" />
                {{ confidenceLabel(ocrSuggestion.vendor_confidence) }}
              </span>
            </div>

            <div class="text-text-secondary">Beschreibung</div>
            <div class="text-text-primary">{{ ocrSuggestion.description || ocrSuggestion.vendor || '—' }}</div>

            <div class="text-text-secondary">Kategorie</div>
            <div class="text-text-primary">{{ ocrSuggestion.category_suggestion || '—' }}</div>

            <div class="text-text-secondary">Währung</div>
            <div class="text-text-primary">{{ ocrSuggestion.currency || '—' }}</div>
          </div>
          <div class="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" @click="ocrSuggestion = null">Verwerfen</Button>
            <Button type="button" variant="secondary" size="sm" @click="applyOCRSuggestion">Übernehmen</Button>
          </div>
        </div>
      </section>
    </div>

    <div class="flex items-center justify-between gap-3">
      <Button v-if="isEditMode" variant="danger" :disabled="deleting" @click="deleteExpense">
        <Trash2 class="w-4 h-4" aria-hidden="true" />
        Löschen
      </Button>
      <div v-else class="flex-1" />

      <div class="flex items-center gap-3">
        <Button variant="ghost" @click="router.push('/expenses')">Abbrechen</Button>
        <Button variant="primary" :disabled="!canSave || saving" @click="saveExpense">
          <Save class="w-4 h-4" aria-hidden="true" />
          {{ saving ? 'Speichert…' : 'Ausgabe speichern' }}
        </Button>
      </div>
    </div>
  </div>
</template>
