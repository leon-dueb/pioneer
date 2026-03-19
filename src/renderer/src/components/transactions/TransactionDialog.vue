<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { X, UploadCloud, FileText } from 'lucide-vue-next'
import type { Settings, Category, Project, Transaction } from '../../../../shared/types'
import Input from '../ui/input/Input.vue'
import Button from '../ui/button/Button.vue'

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

// File handling state
const selectedFile = ref<File | null>(null)
const isDragging = ref(false)
const isOCRScanning = ref(false)
const ocrError = ref<string | null>(null)
const ocrInfo = ref<string | null>(null)
const ocrSuggestion = ref<{ date: string | null; amount: number | null; vendor: string | null; currency: string | null; foreignCurrency: boolean; rawResponse: string } | null>(null)

// Reset form when opened
watch(() => props.transaction, (newVal) => {
  if (newVal) {
    form.value = { ...newVal }
  } else {
    // Default form
    form.value = {
      type: 'expense',
      date: new Date().toISOString().split('T')[0],
      amount: 0,
      business_use_percent: 100,
      is_deductible: 1,
      account_name: props.accounts.find(a => a.is_default)?.name || '',
      account_type: props.accounts.find(a => a.is_default)?.type || 'business',
      category_name: '',
      project_id: null,
      description: '',
      notes: '',
      file_path: null
    }
  }
  selectedFile.value = null
  ocrError.value = null
  ocrInfo.value = null
  ocrSuggestion.value = null
}, { immediate: true })

const isExpense = computed(() => form.value.type === 'expense')
const isIncomeOrExpense = computed(() => form.value.type === 'expense' || form.value.type === 'income')

// Watch account change to update account_type
watch(() => form.value.account_name, (newAccount) => {
  const account = props.accounts.find(a => a.name === newAccount)
  if (account) {
    form.value.account_type = account.type
  }
})

// Note: category is_deductible is saved correctly based on category store via backend or before save
watch(() => form.value.category_name, (newCat) => {
  if (newCat) {
    const cat = props.categories.find(c => c.name === newCat)
    form.value.is_deductible = cat?.is_deductible ? 1 : 0
  }
})

const onFileChange = (e: Event) => {
  const target = e.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    selectedFile.value = target.files[0]
    ocrError.value = null
    ocrInfo.value = null
    ocrSuggestion.value = null
  }
}

const onDrop = (e: DragEvent) => {
  isDragging.value = false
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    selectedFile.value = e.dataTransfer.files[0]
    ocrError.value = null
    ocrInfo.value = null
    ocrSuggestion.value = null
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

const applyOCRSuggestion = () => {
  if (!ocrSuggestion.value) return

  if (ocrSuggestion.value.date) {
    form.value.date = ocrSuggestion.value.date
  }
  if (ocrSuggestion.value.amount !== null) {
    form.value.amount = ocrSuggestion.value.amount
  }
  if (ocrSuggestion.value.vendor) {
    form.value.description = ocrSuggestion.value.vendor
  }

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

    const localPath = selectedFile.value ? ((selectedFile.value as any).path as string | undefined) : undefined

    if (localPath) {
      result = await window.api.ocr.scanReceipt(localPath)
    } else if (form.value.file_path) {
      result = await window.api.ocr.scanReceipt(form.value.file_path)
    } else if (selectedFile.value) {
      const base64 = await fileToBase64(selectedFile.value)
      result = await window.api.ocr.scanReceiptBuffer({
        base64,
        mimeType: selectedFile.value.type || 'application/octet-stream'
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
  
  // Set type-specific forced values
  if (form.value.type !== 'expense') {
    params.business_use_percent = 100
  }
  if (!isIncomeOrExpense.value) {
    params.category_name = null
    params.is_deductible = 1
  }

  // Convert empty project string to null
  if (params.project_id === '') {
    params.project_id = null
  }

  // Ensure types
  params.amount = Number(params.amount)
  params.business_use_percent = Number(params.business_use_percent)

  emit('save', params)
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden" @click.stop>
      <!-- Header -->
      <div class="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-900/50">
        <h2 class="text-xl font-semibold text-white">
          {{ props.transaction?.id ? 'Buchung bearbeiten' : 'Neue Buchung erfassen' }}
        </h2>
        <button @click="emit('close')" class="text-neutral-500 hover:text-white transition-colors focus:outline-none rounded-full p-1 hover:bg-neutral-800">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Scrollable Body -->
      <div class="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        <!-- Two columns: Left for basic info, Right for details -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="space-y-4">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Buchungstyp</label>
              <select v-model="form.type" class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors">
                <option value="income">Einnahme</option>
                <option value="expense">Ausgabe</option>
                <option value="capital_expenditure">Investition (Anlagevermögen)</option>
                <option value="private_einlage">Privateinlage</option>
                <option value="private_entnahme">Privatentnahme</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Datum</label>
                <Input type="date" v-model="form.date" required class="w-full" />
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Betrag (CHF)</label>
                <Input type="number" step="0.05" min="0" v-model="form.amount" required class="w-full" />
              </div>
            </div>

            <div v-if="isExpense" class="space-y-1.5 animate-in slide-in-from-top-2">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Geschäftlicher Anteil (%)</label>
              <Input type="number" min="1" max="100" v-model="form.business_use_percent" class="w-full" />
              <p class="text-[11px] text-neutral-500 mt-1">Nur der geschäftliche Teil wird berücksichtigt.</p>
            </div>

            <div v-if="isIncomeOrExpense" class="space-y-1.5 animate-in slide-in-from-top-2">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Kategorie</label>
              <select v-model="form.category_name" required class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors">
                <option disabled value="">Kategorie wählen...</option>
                <option v-for="cat in props.categories" :key="cat.name" :value="cat.name">{{ cat.name }}</option>
              </select>
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Bankkonto</label>
              <select v-model="form.account_name" required class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors">
                <option v-for="acc in props.accounts" :key="acc.name" :value="acc.name">{{ acc.name }} ({{ acc.type === 'business' ? 'Geschäftlich' : 'Privat' }})</option>
              </select>
            </div>
            
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Projekt (Optional)</label>
              <select v-model="form.project_id" class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors text-neutral-300">
                <option value="">Kein Projekt</option>
                <option v-for="p in props.projects.filter(p => !p.is_archived || p.id === form.project_id)" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
          </div>

          <div class="space-y-4">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Beschreibung</label>
              <Input type="text" v-model="form.description" required placeholder="Digitec Galaxus AG" class="w-full" />
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Interne Notizen</label>
              <textarea v-model="form.notes" rows="2" placeholder="Zusätzliche Infos..." class="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors resize-none"></textarea>
            </div>

            <!-- Drag & Drop Zone -->
            <div class="space-y-1.5 mt-2">
              <label class="text-xs font-semibold text-neutral-400 uppercase tracking-wider">Beleg / Quittung</label>
              
              <div 
                class="border-2 border-dashed rounded-xl p-6 transition-colors text-center relative flex flex-col items-center justify-center gap-2 group cursor-pointer h-32"
                :class="isDragging ? 'border-blue-500 bg-blue-500/5' : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-900'"
                @dragover.prevent="isDragging = true"
                @dragleave.prevent="isDragging = false"
                @drop.prevent="onDrop"
              >
                <input type="file" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" @change="onFileChange" />
                
                <template v-if="selectedFile || form.file_path">
                  <FileText class="w-8 h-8 text-blue-500 mb-1" />
                  <p class="text-sm font-medium text-blue-400 truncate w-full px-2">
                    {{ selectedFile ? selectedFile.name : form.file_path?.split('/').pop() }}
                  </p>
                  <p class="text-xs text-neutral-500">Klicken zum Ändern</p>
                </template>
                <template v-else>
                  <UploadCloud class="w-8 h-8 text-neutral-600 mb-1 group-hover:text-neutral-500 transition-colors" />
                  <p class="text-sm font-medium text-neutral-300">Datei hierher ziehen</p>
                  <p class="text-xs text-neutral-500">oder klicken zum Auswählen (PDF/Bild)</p>
                </template>
              </div>

              <div class="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  :disabled="isOCRScanning || (!selectedFile && !form.file_path)"
                  @click="runOCR"
                >
                  {{ isOCRScanning ? 'OCR scannt...' : 'OCR scannen' }}
                </Button>
              </div>

              <div v-if="ocrError" class="rounded-lg border border-red-800/60 bg-red-950/20 px-3 py-2 text-sm text-red-300">
                {{ ocrError }}
              </div>

              <div v-if="ocrInfo" class="rounded-lg border border-blue-800/60 bg-blue-950/20 px-3 py-2 text-sm text-blue-300">
                {{ ocrInfo }}
              </div>

              <div v-if="ocrSuggestion" class="rounded-lg border border-neutral-700 bg-neutral-950/80 p-3 space-y-3">
                <div class="text-xs uppercase tracking-wider text-neutral-400 font-semibold">OCR Vorschlag</div>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <div class="text-neutral-400">Datum</div>
                  <div class="text-neutral-100">{{ ocrSuggestion.date || '-' }}</div>
                  <div class="text-neutral-400">Betrag</div>
                  <div class="text-neutral-100">{{ ocrSuggestion.amount ?? '-' }}</div>
                  <div class="text-neutral-400">Anbieter</div>
                  <div class="text-neutral-100">{{ ocrSuggestion.vendor || '-' }}</div>
                  <div class="text-neutral-400">Waehrung</div>
                  <div class="text-neutral-100">{{ ocrSuggestion.currency || '-' }}</div>
                </div>
                <div class="flex justify-end gap-2">
                  <Button type="button" variant="outline" @click="ocrSuggestion = null">Verwerfen</Button>
                  <Button type="button" @click="applyOCRSuggestion">Uebernehmen</Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-6 py-4 border-t border-neutral-800 bg-neutral-950/80 flex justify-between items-center gap-3">
        <Button v-if="props.transaction?.id" variant="destructive" @click="emit('save', { action: 'delete', id: props.transaction.id })" type="button" size="sm">
          Löschen
        </Button>
        <div v-else></div> <!-- Spacer -->
        <div class="flex items-center gap-3">
          <Button variant="outline" @click="emit('close')" type="button">Abbrechen</Button>
          <Button @click="save" :disabled="!form.amount || !form.description || (isIncomeOrExpense && !form.category_name)">
            Buchung speichern
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
