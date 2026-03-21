<script setup lang="ts">
import { ref, watch, computed } from 'vue'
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
  currency: string | null
  foreignCurrency: boolean
  rawResponse: string
} | null>(null)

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
  },
  { immediate: true }
)

const isExpense = computed(() => form.value.type === 'expense')
const isIncomeOrExpense = computed(
  () => form.value.type === 'expense' || form.value.type === 'income'
)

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
  if (ocrSuggestion.value.vendor) form.value.description = ocrSuggestion.value.vendor
  form.value.ocr_raw = ocrSuggestion.value.rawResponse
  if (ocrSuggestion.value.foreignCurrency) {
    ocrInfo.value = `Fremdwaehrung erkannt (${ocrSuggestion.value.currency || 'N/A'}). Bitte CHF-Betrag manuell pruefen.`
  } else {
    ocrInfo.value = 'OCR-Daten wurden ins Formular uebernommen.'
  }
}

const runOCR = async () => {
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

    if (localPath && selected) {
      // Unsaved local files may be outside the accounting folder.
      // Use buffer OCR to keep the main-process path trust boundary strict.
      const base64 = await fileToBase64(selected)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selected.type || 'application/octet-stream',
      })
    } else if (form.value.file_path) {
      result = await window.api.ocr.scanReceipt(form.value.file_path)
    } else if (selectedFile.value) {
      const base64 = await fileToBase64(selectedFile.value)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selectedFile.value.type || 'application/octet-stream',
      })
    } else {
      throw new Error('Kein gueltiger OCR-Eingang verfuegbar.')
    }

    ocrSuggestion.value = result
    ocrInfo.value = 'OCR-Vorschlag gefunden. Bitte pruefen und uebernehmen.'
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

          <div class="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              :loading="isOCRScanning"
              :disabled="isOCRScanning || (!selectedFile && !form.file_path)"
              @click="runOCR"
            >
              {{ isOCRScanning ? 'Scannt…' : 'OCR scannen' }}
            </Button>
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
              <div class="text-text-primary">{{ ocrSuggestion.date || '—' }}</div>
              <div class="text-text-secondary">Betrag</div>
              <div class="text-text-primary tabular-nums">{{ ocrSuggestion.amount ?? '—' }}</div>
              <div class="text-text-secondary">Anbieter</div>
              <div class="text-text-primary">{{ ocrSuggestion.vendor || '—' }}</div>
              <div class="text-text-secondary">Waehrung</div>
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
