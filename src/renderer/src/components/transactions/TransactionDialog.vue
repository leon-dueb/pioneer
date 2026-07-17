<script setup lang="ts">
import { ref, watch, computed, onBeforeUnmount } from 'vue'
import { PhFile, PhArrowsClockwise } from '@phosphor-icons/vue'
import type { Settings, Category, Project, Transaction } from '../../../../shared/types'
import Input from '../ui/input/Input.vue'
import Button from '../ui/button/Button.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import CustomSelect from '../ui/CustomSelect.vue'
import Textarea from '../ui/Textarea.vue'
import DropZone from '../ui/DropZone.vue'
import { PAYMENT_STATUS_OPTIONS } from '../../lib/formatters'

const TYPE_META = [
  {
    value: 'expense' as const,
    label: 'Ausgabe',
    description: 'Betriebliche Kosten wie Miete, Software, Lizenzen — steuerlich abziehbar.',
  },
  {
    value: 'income' as const,
    label: 'Einnahme',
    description: 'Zahlungseingang für eine erbrachte Leistung oder Rechnung.',
  },
  {
    value: 'capital_expenditure' as const,
    label: 'Investition',
    description: 'Anschaffung über CHF 1\'000 (Laptop, Gerät) — wird über mehrere Jahre abgeschrieben, nicht sofort abgezogen.',
  },
  {
    value: 'private_einlage' as const,
    label: 'Privateinlage',
    description: 'Eigenes Geld ins Geschäft einlegen — z.B. Startkapital oder Überbrückung. Steuerlich neutral.',
  },
  {
    value: 'private_entnahme' as const,
    label: 'Privatentnahme',
    description: 'Geld aus dem Geschäft entnehmen — z.B. als Lohn oder Auszahlung. Steuerlich neutral.',
  },
]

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

const categoryOptions = computed(() =>
  props.categories.map((cat) => ({ value: cat.name, label: cat.name }))
)

const categoryOptionsWithNone = computed(() => [
  { value: null, label: 'Keine Kategorie' },
  ...categoryOptions.value,
])

// Archived projects stay listed while they're the one already assigned, so
// editing an old booking never silently drops its project.
const projectOptions = computed(() => [
  { value: null, label: 'Kein Projekt' },
  ...props.projects
    .filter((p) => !p.is_archived || p.id === form.value.project_id)
    .map((p) => ({ value: p.id, label: p.name })),
])

// CustomSelect emits the widened `string | number | null`; narrow back to the
// shapes Partial<Transaction> actually declares.
//
// Note the templates bind `form.category_name || null`, not `?? null`: the form
// initialises category_name to '', and '' must map onto the { value: null }
// "Keine Kategorie" option. `??` would pass '' straight through, matching no
// option and falling back to the generic placeholder.
const setCategory = (value: string | number | null) => {
  form.value.category_name = value === null ? null : String(value)
}

const setProject = (value: string | number | null) => {
  // Project.id is a string; '' (the old native-select "none" value) means null.
  form.value.project_id = value === null || value === '' ? null : String(value)
}

const selectedFile = ref<File | null>(null)
const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)

const setAccount = (type: 'business' | 'private') => {
  if (type === 'business') {
    const biz = props.accounts.find((a) => a.type === 'business' && a.is_default)
      || props.accounts.find((a) => a.type === 'business')
    form.value.account_name = biz?.name || 'Geschäftskonto'
    form.value.account_type = 'business'
  } else {
    form.value.account_name = 'Privatkonto'
    form.value.account_type = 'private'
  }
}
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
const receiptNumberPreview = ref<number | null>(null)

const currentTypeMeta = computed(
  () => TYPE_META.find((t) => t.value === form.value.type) ?? TYPE_META[0]
)

const isEditing = computed(() => !!props.transaction?.id)
const isIncomeOrExpense = computed(
  () => form.value.type === 'expense' || form.value.type === 'income'
)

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
        payment_status: 'to_pay',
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

watch(selectedFile, async (file) => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  if (file) {
    filePreviewUrl.value = URL.createObjectURL(file)
    receiptNumberPreview.value = await window.api.transactions.getNextReceiptNumber(props.activeYear)
    // No auto-OCR — user clicks "Analysieren" manually
  } else {
    receiptNumberPreview.value = null
  }
})

onBeforeUnmount(() => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
  }
})

const setType = (type: string) => {
  form.value.type = type as Transaction['type']
  if (type !== 'expense') {
    form.value.business_use_percent = 100
    selectedFile.value = null
    ocrSuggestion.value = null
    ocrError.value = null
    ocrInfo.value = null
  }
  if (type !== 'expense' && type !== 'income') {
    form.value.category_name = null
    form.value.is_deductible = 1
  }
  // Private types always use the business account
  if (type === 'private_einlage' || type === 'private_entnahme') {
    setAccount('business')
  }
}

const canSave = computed(() => {
  const amount = Number(form.value.amount)
  if (!amount || amount <= 0) return false
  if (form.value.type === 'expense') {
    return !!(form.value.description?.trim() && form.value.category_name?.trim())
  }
  if (form.value.type === 'income' || form.value.type === 'capital_expenditure') {
    return !!form.value.description?.trim()
  }
  return true // private types only require amount
})

const previewMime = computed(() => selectedFile.value?.type || '')
const isPdfPreview = computed(() => previewMime.value === 'application/pdf')
const isImagePreview = computed(() => previewMime.value.startsWith('image/'))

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
      ? `OCR übernommen: Beschreibung und Kategorie „${mappedCategory}" gesetzt.`
      : 'OCR übernommen: Beschreibung und Betrag aktualisiert.'
  }
}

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
    const localPath = selectedFile.value
      ? ((selectedFile.value as any).path as string | undefined)
      : undefined
    const categoryOptions = props.categories.map((item) => item.name)

    if (localPath && selected) {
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

const openReceiptInFinder = async () => {
  if (form.value.file_path) {
    await window.api.transactions.openReceipt(form.value.file_path)
  } else if (filePreviewUrl.value) {
    window.open(filePreviewUrl.value, '_blank')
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
  if (form.value.type !== 'expense' && form.value.type !== 'capital_expenditure') {
    params.payment_status = null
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
    :title="isEditing ? 'Buchung bearbeiten' : 'Buchung erfassen'"
    size="lg"
    @close="emit('close')"
  >
    <template #body>
      <!-- Type tabs — full bleed across modal body -->
      <div class="-mx-6 -mt-5 mb-5 border-b border-border overflow-x-auto">
        <div class="flex">
          <button
            v-for="tab in TYPE_META"
            :key="tab.value"
            type="button"
            @click="setType(tab.value)"
            class="flex-shrink-0 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap"
            :class="
              form.type === tab.value
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            "
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <!-- Type description -->
      <p class="mb-5 text-sm text-text-secondary bg-bg-surface border border-border-subtle rounded-lg px-3.5 py-2.5 leading-relaxed">
        {{ currentTypeMeta.description }}
      </p>

      <!-- ===== EXPENSE form ===== -->
      <div v-if="form.type === 'expense'" class="grid grid-cols-2 gap-6">
        <!-- Left column -->
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <InputField label="Datum">
              <Input type="date" v-model="form.date" required class="w-full" />
            </InputField>
            <InputField label="Betrag (CHF)">
              <Input
                type="number"
                step="0.05"
                min="0"
                v-model="form.amount"
                data-autofocus
                class="w-full"
              />
            </InputField>
          </div>

          <InputField
            label="Geschäftlicher Anteil (%)"
            hint="Nur der geschäftliche Teil ist steuerlich abziehbar."
          >
            <Input type="number" min="1" max="100" v-model="form.business_use_percent" class="w-full" />
          </InputField>

          <InputField label="Kategorie">
            <CustomSelect
              :model-value="form.category_name || null"
              :options="categoryOptions"
              placeholder="Kategorie wählen…"
              searchable
              @update:model-value="setCategory"
            />
          </InputField>

          <InputField label="Status">
            <div class="flex rounded-lg border border-border overflow-hidden h-9">
              <button
                v-for="opt in PAYMENT_STATUS_OPTIONS"
                :key="opt.value"
                type="button"
                class="flex-1 text-sm font-medium transition-colors"
                :class="form.payment_status === opt.value
                  ? opt.value === 'paid' ? 'bg-success text-white'
                    : opt.value === 'open' ? 'bg-bg-active text-text-primary'
                    : opt.value === 'to_pay' ? 'bg-warning text-white'
                    : 'bg-danger text-white'
                  : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
                @click="form.payment_status = opt.value as any"
              >
                {{ opt.label }}
              </button>
            </div>
          </InputField>

          <InputField label="Konto">
            <div class="flex rounded-lg border border-border overflow-hidden h-9">
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors"
                :class="form.account_type === 'business' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
                @click="setAccount('business')"
              >Geschäft</button>
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors border-l border-border"
                :class="form.account_type === 'private' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
                @click="setAccount('private')"
              >Privat</button>
            </div>
          </InputField>

          <InputField label="Projekt (optional)">
            <CustomSelect
              :model-value="form.project_id || null"
              :options="projectOptions"
              @update:model-value="setProject"
            />
          </InputField>
        </div>

        <!-- Right column -->
        <div class="space-y-4">
          <InputField label="Beschreibung">
            <Input
              type="text"
              v-model="form.description"
              placeholder="Digitec Galaxus AG"
              class="w-full"
            />
          </InputField>

          <InputField label="Notizen (optional)">
            <Textarea v-model="form.notes" placeholder="Zusätzliche Infos…" rows="2" />
          </InputField>

          <InputField label="Beleg / Quittung">
            <div
              v-if="form.file_path && !selectedFile"
              class="mb-2 flex items-center gap-2 px-3 py-2 rounded-md bg-bg-hover text-sm text-text-secondary"
            >
              <PhFile :size="15" class="shrink-0 text-text-muted" aria-hidden="true" />
              <span class="truncate flex-1">{{ form.file_path.split('/').pop() }}</span>
              <span class="text-xs text-text-muted shrink-0">gespeichert</span>
            </div>
            <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
          </InputField>

          <!-- Planned receipt path -->
          <div
            v-if="plannedReceiptPath"
            class="rounded-md border border-border-subtle bg-bg px-3 py-2 text-sm"
          >
            <div class="text-xs text-text-muted mb-0.5">Speicherort</div>
            <div class="font-medium text-text-primary break-all text-xs">{{ plannedReceiptPath }}</div>
          </div>

          <!-- OCR button (manual trigger only) -->
          <Button
            v-if="(selectedFile || form.file_path) && !isOCRScanning"
            variant="secondary"
            type="button"
            @click="runOCR(false)"
            class="w-full justify-center"
          >
            <PhArrowsClockwise :size="15" class="mr-1.5" />
            {{ ocrSuggestion ? 'Neu analysieren' : 'Beleg analysieren (OCR)' }}
          </Button>
          <Button
            v-else-if="isOCRScanning"
            variant="secondary"
            type="button"
            disabled
            class="w-full justify-center"
          >
            <PhArrowsClockwise :size="15" class="mr-1.5 animate-spin" />
            Analysiere…
          </Button>

          <!-- File preview -->
          <div
            v-if="(selectedFile && filePreviewUrl) || form.file_path"
            class="rounded-md border border-border-subtle bg-bg-elevated p-3 space-y-2"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-text-secondary truncate max-w-[180px]">
                {{ selectedFile?.name || form.file_path?.split('/').pop() }}
              </span>
              <Button type="button" variant="ghost" size="sm" @click="openReceiptInFinder">
                Öffnen
              </Button>
            </div>
            <iframe
              v-if="isPdfPreview && filePreviewUrl"
              :src="`${filePreviewUrl}#toolbar=0&zoom=page-width`"
              class="w-full h-[55vh] rounded border border-border-subtle bg-white"
              title="PDF Vorschau"
            />
            <img
              v-else-if="isImagePreview && filePreviewUrl"
              :src="filePreviewUrl"
              alt="Beleg Vorschau"
              class="w-full max-h-[55vh] object-contain rounded border border-border-subtle bg-white"
            />
            <p v-else-if="!filePreviewUrl" class="text-xs text-text-muted py-2 text-center">
              Gespeicherter Beleg — klicke «Öffnen» zum Anzeigen.
            </p>
            <p v-else class="text-xs text-text-muted">
              Keine Inline-Vorschau für diesen Dateityp verfügbar.
            </p>
          </div>

          <!-- OCR error -->
          <div
            v-if="ocrError"
            class="rounded-md border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
          >
            {{ ocrError }}
          </div>

          <!-- OCR info (no suggestion) -->
          <div
            v-if="ocrInfo && !ocrSuggestion"
            class="rounded-md border border-[var(--info)] bg-info-bg px-3 py-2 text-sm text-info"
          >
            {{ ocrInfo }}
          </div>

          <!-- OCR suggestion -->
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
              <Button type="button" variant="ghost" size="sm" @click="ocrSuggestion = null">Verwerfen</Button>
              <Button type="button" variant="secondary" size="sm" @click="applyOCRSuggestion">Übernehmen</Button>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== INCOME form ===== -->
      <div v-else-if="form.type === 'income'" class="grid grid-cols-2 gap-6">
        <!-- Left column -->
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <InputField label="Datum">
              <Input type="date" v-model="form.date" data-autofocus class="w-full" />
            </InputField>
            <InputField label="Betrag (CHF)">
              <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
            </InputField>
          </div>

          <InputField label="Kategorie (optional)">
            <CustomSelect
              :model-value="form.category_name || null"
              :options="categoryOptionsWithNone"
              searchable
              @update:model-value="setCategory"
            />
          </InputField>

          <InputField label="Konto">
            <div class="flex rounded-lg border border-border overflow-hidden h-9">
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors"
                :class="form.account_type === 'business' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
                @click="setAccount('business')"
              >Geschäft</button>
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors border-l border-border"
                :class="form.account_type === 'private' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
                @click="setAccount('private')"
              >Privat</button>
            </div>
          </InputField>

          <InputField label="Projekt (optional)">
            <CustomSelect
              :model-value="form.project_id || null"
              :options="projectOptions"
              @update:model-value="setProject"
            />
          </InputField>
        </div>

        <!-- Right column -->
        <div class="space-y-4">
          <InputField label="Beschreibung">
            <Input
              type="text"
              v-model="form.description"
              placeholder="Beschreibung der Einnahme"
              class="w-full"
            />
          </InputField>
          <InputField label="Notizen (optional)">
            <Textarea v-model="form.notes" rows="4" placeholder="Zusätzliche Infos…" />
          </InputField>
        </div>
      </div>

      <!-- ===== CAPITAL EXPENDITURE form ===== -->
      <div v-else-if="form.type === 'capital_expenditure'" class="max-w-md mx-auto space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <InputField label="Datum">
            <Input type="date" v-model="form.date" data-autofocus class="w-full" />
          </InputField>
          <InputField label="Betrag (CHF)">
            <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
          </InputField>
        </div>

        <InputField label="Konto">
          <div class="flex rounded-lg border border-border overflow-hidden h-9">
            <button
              type="button"
              class="flex-1 text-sm font-medium transition-colors"
              :class="form.account_type === 'business' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
              @click="setAccount('business')"
            >Geschäft</button>
            <button
              type="button"
              class="flex-1 text-sm font-medium transition-colors border-l border-border"
              :class="form.account_type === 'private' ? 'bg-accent text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary'"
              @click="setAccount('private')"
            >Privat</button>
          </div>
        </InputField>

        <InputField label="Beschreibung">
          <Input
            type="text"
            v-model="form.description"
            placeholder="z.B. MacBook Pro M4, Kamera Nikon Z6"
            class="w-full"
          />
        </InputField>

        <InputField label="Notizen (optional)">
          <Textarea v-model="form.notes" rows="2" placeholder="Zusätzliche Infos…" />
        </InputField>

        <div class="rounded-lg bg-info-bg border border-[var(--info)] px-3.5 py-3 text-sm text-info leading-relaxed">
          <strong class="font-medium">Tipp:</strong> Für die jährliche Abschreibungsverfolgung (Buchwert, AfA) diese Anlage zusätzlich in der <strong>Anlagen</strong>-Ansicht erfassen.
        </div>
      </div>

      <!-- ===== PRIVATE EINLAGE / ENTNAHME form ===== -->
      <div v-else class="max-w-sm mx-auto space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <InputField label="Datum">
            <Input type="date" v-model="form.date" data-autofocus class="w-full" />
          </InputField>
          <InputField label="Betrag (CHF)">
            <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
          </InputField>
        </div>

        <div
          class="rounded-md border border-border-subtle bg-bg px-3.5 py-3 text-sm text-text-secondary leading-relaxed"
        >
          {{ form.type === 'private_einlage'
            ? 'Dein eigenes Geld fliesst auf das Geschäftskonto ein.'
            : 'Das Geld wird vom Geschäftskonto entnommen und geht zu dir privat.' }}
        </div>

        <InputField label="Notizen (optional)">
          <Textarea v-model="form.notes" rows="3" placeholder="Zweck oder Anmerkung…" />
        </InputField>
      </div>
    </template>

    <template #footer>
      <Button
        v-if="isEditing"
        variant="danger"
        size="sm"
        type="button"
        @click="emit('save', { action: 'delete', id: props.transaction!.id })"
      >
        Löschen
      </Button>
      <div v-else class="flex-1" />
      <Button variant="ghost" type="button" @click="emit('close')">Abbrechen</Button>
      <Button variant="primary" type="button" @click="save" :disabled="!canSave">
        Buchung speichern
      </Button>
    </template>
  </Modal>
</template>
