<script setup lang="ts">
import { ref, watch, computed, onBeforeUnmount } from 'vue'
import { FileText } from 'lucide-vue-next'
import type { Settings, Category, Project, Transaction } from '../../../../shared/types'
import Input from '../ui/input/Input.vue'
import Button from '../ui/button/Button.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import Select from '../ui/Select.vue'
import Textarea from '../ui/Textarea.vue'
import DropZone from '../ui/DropZone.vue'

const props = defineProps<{
  transaction: Partial<Transaction> | null
  accounts: Settings['accounts']
  categories: Category[]
  projects: Project[]
  activeYear: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', transactionParams: any): void
}>()

const form = ref<Partial<Transaction>>({})
const selectedFile = ref<File | null>(null)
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
const filePreviewUrl = ref<string | null>(null)
const pdfPreviewExpanded = ref(false)
const receiptNumberPreview = ref<number | null>(null)

watch(
  () => props.transaction,
  (newVal) => {
    if (newVal) {
      form.value = { ...newVal }
    } else {
      form.value = {
        type: 'expense',
        date: new Date().toISOString().split('T')[0],
        amount: 0,
        business_use_percent: 100,
        is_deductible: 1,
        account_name: props.accounts.find((a) => a.is_default)?.name || '',
        account_type: props.accounts.find((a) => a.is_default)?.type || 'business',
        category_name: '',
        project_id: null,
        description: '',
        notes: '',
        file_path: null,
      }
    }
    selectedFile.value = null
    ocrError.value = null
    ocrInfo.value = null
    ocrSuggestion.value = null
    receiptNumberPreview.value = null
  },
  { immediate: true }
)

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
      receiptNumberPreview.value = await window.api.transactions.getNextReceiptNumber(props.activeYear)
      if (!isOCRScanning.value) {
        void runOCR(true)
      }
    } else {
      receiptNumberPreview.value = null
    }
  }
)

onBeforeUnmount(() => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
  }
})

const isExpense = computed(() => form.value.type === 'expense')
const isIncomeOrExpense = computed(
  () => form.value.type === 'expense' || form.value.type === 'income'
)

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
  const safeDesc = sanitizeFilePart((form.value.description || '').toString() || 'Beleg')
  const seq = String(receiptNumberPreview.value).padStart(3, '0')
  const fileName = `REC-${props.activeYear}-${seq}_${safeDesc}.${ext}`
  return `${props.activeYear}/REC/${fileName}`
})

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

  const exact = props.categories.find((item) => item.name.trim().toLowerCase() === normalized)
  if (exact) return exact.name

  const fuzzy = props.categories.find((item) => {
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
  () => form.value.account_name,
  (newAccount) => {
    const account = props.accounts.find((a) => a.name === newAccount)
    if (account) {
      form.value.account_type = account.type
    }
  }
)

watch(
  () => form.value.category_name,
  (newCat) => {
    if (newCat) {
      const cat = props.categories.find((c) => c.name === newCat)
      form.value.is_deductible = cat?.is_deductible ? 1 : 0
    }
  }
)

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
    ocrError.value = 'Bitte zuerst einen Beleg auswaehlen oder einen vorhandenen Beleg speichern.'
    return
  }

  ocrError.value = null
  ocrInfo.value = null
  ocrSuggestion.value = null
  isOCRScanning.value = true

  try {
    let result
    const selected = selectedFile.value
    const localPath = selectedFile.value
      ? ((selectedFile.value as any).path as string | undefined)
      : undefined
    const categoryOptions = props.categories.map((item) => item.name)

    if (localPath && selected) {
      // Unsaved local files may be outside the accounting folder.
      // Use buffer OCR to keep the main-process path trust boundary strict.
      const base64 = await fileToBase64(selected)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selected.type || 'application/octet-stream',
        categoryOptions,
      })
    } else if (form.value.file_path) {
      result = await window.api.ocr.scanReceipt(form.value.file_path, categoryOptions)
    } else if (selectedFile.value) {
      const base64 = await fileToBase64(selectedFile.value)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selectedFile.value.type || 'application/octet-stream',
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

const save = async () => {
  const params: any = { ...form.value }

  if (selectedFile.value) {
    const filePath = (selectedFile.value as any).path as string | undefined
    params._filePathToSave = filePath || null
    params._fileNameToSave = selectedFile.value.name
    if (!filePath) {
      params._fileBase64ToSave = await fileToBase64(selectedFile.value)
    }
  }

  if (form.value.type !== 'expense') {
    params.business_use_percent = 100
  }
  if (!isIncomeOrExpense.value) {
    params.category_name = null
    params.is_deductible = 1
  }

  if (params.project_id === '') {
    params.project_id = null
  }

  params.amount = Number(params.amount)
  params.business_use_percent = Number(params.business_use_percent)

  emit('save', params)
}
</script>

<template>
  <Modal
    :open="true"
    :title="props.transaction?.id ? 'Buchung bearbeiten' : 'Neue Buchung erfassen'"
    size="lg"
    @close="emit('close')"
  >
    <template #body>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <!-- Left column -->
        <div class="space-y-4">
          <InputField label="Buchungstyp">
            <Select v-model="form.type" data-autofocus>
              <option value="income">Einnahme</option>
              <option value="expense">Ausgabe</option>
              <option value="capital_expenditure">Investition (Anlagevermögen)</option>
              <option value="private_einlage">Privateinlage</option>
              <option value="private_entnahme">Privatentnahme</option>
            </Select>
          </InputField>

          <div class="grid grid-cols-2 gap-4">
            <InputField label="Datum">
              <Input type="date" v-model="form.date" required class="w-full" />
            </InputField>
            <InputField label="Betrag (CHF)">
              <Input type="number" step="0.05" min="0" v-model="form.amount" required class="w-full" />
            </InputField>
          </div>

          <InputField
            v-if="isExpense"
            label="Geschäftlicher Anteil (%)"
            hint="Nur der geschäftliche Teil wird berücksichtigt."
          >
            <Input type="number" min="1" max="100" v-model="form.business_use_percent" class="w-full" />
          </InputField>

          <InputField v-if="isIncomeOrExpense" label="Kategorie">
            <Select v-model="form.category_name">
              <option disabled value="">Kategorie wählen…</option>
              <option v-for="cat in props.categories" :key="cat.name" :value="cat.name">
                {{ cat.name }}
              </option>
            </Select>
          </InputField>

          <InputField label="Bankkonto">
            <Select v-model="form.account_name">
              <option v-for="acc in props.accounts" :key="acc.name" :value="acc.name">
                {{ acc.name }} ({{ acc.type === 'business' ? 'Geschäftlich' : 'Privat' }})
              </option>
            </Select>
          </InputField>

          <InputField label="Projekt (optional)">
            <Select v-model="form.project_id">
              <option value="">Kein Projekt</option>
              <option
                v-for="p in props.projects.filter((p) => !p.is_archived || p.id === form.project_id)"
                :key="p.id"
                :value="p.id"
              >
                {{ p.name }}
              </option>
            </Select>
          </InputField>
        </div>

        <!-- Right column -->
        <div class="space-y-4">
          <InputField label="Beschreibung">
            <Input
              type="text"
              v-model="form.description"
              required
              placeholder="Digitec Galaxus AG"
              class="w-full"
            />
          </InputField>

          <InputField label="Interne Notizen">
            <Textarea v-model="form.notes" placeholder="Zusätzliche Infos…" rows="2" />
          </InputField>

          <!-- Receipt upload -->
          <InputField label="Beleg / Quittung">
            <!-- Existing saved receipt indicator -->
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

          <div
            v-if="plannedReceiptPath"
            class="rounded-md border border-border-subtle bg-bg px-3 py-2 text-sm"
          >
            <div class="text-xs uppercase tracking-wide text-text-muted">Speicherort beim Speichern</div>
            <div class="mt-1 font-medium text-text-primary break-all">{{ plannedReceiptPath }}</div>
          </div>

          <div
            v-if="selectedFile && filePreviewUrl"
            class="rounded-md border border-border-subtle bg-bg-elevated p-3 space-y-2"
          >
            <div class="text-xs font-semibold text-text-secondary uppercase tracking-wider">
              Beleg-Vorschau
            </div>
            <div class="text-xs text-text-muted">
              {{ selectedFile.name }}
            </div>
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
            <p v-else class="text-xs text-text-muted">
              Für diesen Dateityp ist keine Inline-Vorschau verfügbar.
            </p>
          </div>

          <div
            v-if="ocrError"
            class="rounded-md border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
          >
            {{ ocrError }}
          </div>

          <div
            v-if="ocrInfo && !ocrSuggestion"
            class="rounded-md border border-[var(--info)] bg-info-bg px-3 py-2 text-sm text-info"
          >
            {{ ocrInfo }}
          </div>

          <div
            v-if="ocrSuggestion"
            class="rounded-md border border-border bg-bg-elevated p-3 space-y-3"
          >
            <div class="text-xs font-semibold text-text-secondary uppercase tracking-wider">
              OCR Vorschlag
            </div>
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
              <Button type="button" variant="ghost" size="sm" @click="ocrSuggestion = null">
                Verwerfen
              </Button>
              <Button type="button" variant="secondary" size="sm" @click="applyOCRSuggestion">
                Übernehmen
              </Button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <Button
        v-if="props.transaction?.id"
        variant="danger"
        size="sm"
        @click="emit('save', { action: 'delete', id: props.transaction.id })"
        type="button"
      >
        Löschen
      </Button>
      <div v-else class="flex-1" />
      <Button variant="ghost" @click="emit('close')" type="button">Abbrechen</Button>
      <Button
        variant="primary"
        @click="save"
        :disabled="!form.amount || !form.description || (isIncomeOrExpense && !form.category_name)"
      >
        Buchung speichern
      </Button>
    </template>
  </Modal>
</template>
