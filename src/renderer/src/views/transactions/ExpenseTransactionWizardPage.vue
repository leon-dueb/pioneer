<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Category, PaymentStatus, Project, Settings, Transaction } from '../../../../shared/types'
import { activeYear } from '../../composables/useAppState'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import Button from '../../components/ui/button/Button.vue'
import PageHeader from '../../components/PageHeader.vue'
import WizardProgressStepper from '../../components/ui/WizardProgressStepper.vue'
import DropZone from '../../components/ui/DropZone.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const loading = ref(false)
const saving = ref(false)
const stepIndex = ref(0)
const maxReachable = ref(0)

const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

const selectedFile = ref<File | null>(null)
const filePreviewUrl = ref<string | null>(null)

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
const showRawOCR = ref(false)

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: 0,
  description: '',
  category_name: '',
  project_id: '',
  account_name: '',
  account_type: 'business' as 'business' | 'private',
  notes: '',
  payment_status: 'to_pay' as PaymentStatus,
  business_use_percent: 100,
  is_deductible: 1,
  ocr_raw: null as string | null,
})

const steps = [
  { id: 'receipt', label: 'Beleg' },
  { id: 'details', label: 'Details' },
  { id: 'allocation', label: 'Zuordnung' },
  { id: 'review', label: 'Überprüfung' },
]

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'invoices') return '/invoices'
  if (source.value === 'transactions') return '/transactions'
  if (source.value === 'dashboard') return '/dashboard'
  return '/expenses'
})

const canContinue = computed(() => {
  if (stepIndex.value === 0) return true
  if (stepIndex.value === 1) {
    return !!form.value.date && Number(form.value.amount) > 0 && !!form.value.description.trim() && !!form.value.category_name
  }
  if (stepIndex.value === 2) {
    return !!form.value.account_name
  }
  return true
})

const hasUnsavedChanges = computed(() => {
  return (
    stepIndex.value > 0 ||
    !!selectedFile.value ||
    form.value.description.trim().length > 0 ||
    Number(form.value.amount) > 0 ||
    form.value.notes.trim().length > 0
  )
})

const confidenceLabel = (value: number | null) => {
  if (value === null) return 'Unbekannt'
  if (value >= 0.75) return 'Hoch'
  if (value >= 0.45) return 'Mittel'
  return 'Niedrig'
}

const confidenceClass = (value: number | null) => {
  if (value === null) return 'bg-bg-active'
  if (value >= 0.75) return 'bg-success'
  if (value >= 0.45) return 'bg-warning'
  return 'bg-danger'
}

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
  const exact = categories.value.find((c) => c.name.trim().toLowerCase() === normalized)
  if (exact) return exact.name
  const fuzzy = categories.value.find((c) => {
    const cand = c.name.trim().toLowerCase()
    return cand.includes(normalized) || normalized.includes(cand)
  })
  return fuzzy?.name || null
}

const applyOCRSuggestion = () => {
  if (!ocrSuggestion.value) return

  if (ocrSuggestion.value.date) form.value.date = ocrSuggestion.value.date
  if (ocrSuggestion.value.amount !== null) form.value.amount = ocrSuggestion.value.amount
  const bestDesc = ocrSuggestion.value.description || ocrSuggestion.value.vendor
  if (bestDesc) form.value.description = bestDesc

  const mapped = findSuggestedCategory(ocrSuggestion.value.category_suggestion)
  if (mapped) form.value.category_name = mapped

  form.value.ocr_raw = ocrSuggestion.value.rawResponse
  ocrInfo.value = 'OCR-Vorschlag wurde in die Felder übernommen.'
}

const runOCR = async () => {
  if (!selectedFile.value) {
    ocrError.value = 'Bitte zuerst einen Beleg auswählen.'
    return
  }

  ocrError.value = null
  ocrInfo.value = null
  isOCRScanning.value = true

  try {
    const base64 = await fileToBase64(selectedFile.value)
    const result = await window.api.ocr.scanReceiptBuffer({
      base64,
      mimeType: selectedFile.value.type || 'application/octet-stream',
      categoryOptions: categories.value.map((category) => category.name),
    })

    ocrSuggestion.value = result
    form.value.ocr_raw = result.rawResponse
    ocrInfo.value = 'OCR abgeschlossen. Übernimm die Vorschläge oder passe manuell an.'
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    ocrError.value = `OCR fehlgeschlagen: ${message}`
  } finally {
    isOCRScanning.value = false
  }
}

const sanitizeFilePart = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

const persistReceiptIfNeeded = async (): Promise<string | null> => {
  if (!selectedFile.value) return null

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

const goNext = () => {
  if (!canContinue.value) {
    showError('Bitte vervollständige die Pflichtfelder für diesen Schritt.')
    return
  }
  if (stepIndex.value < steps.length - 1) {
    stepIndex.value += 1
    maxReachable.value = Math.max(maxReachable.value, stepIndex.value)
  }
}

const goBack = () => {
  if (stepIndex.value > 0) {
    stepIndex.value -= 1
    return
  }
  router.push(backTarget.value)
}

const save = async () => {
  if (!canContinue.value || saving.value) return

  try {
    saving.value = true
    const receiptPath = await persistReceiptIfNeeded()

    const payload: Omit<Transaction, 'id' | 'created_at' | 'deleted_at'> = {
      date: form.value.date,
      amount: Number(form.value.amount),
      type: 'expense',
      business_use_percent: Number(form.value.business_use_percent),
      category_name: form.value.category_name || null,
      is_deductible: form.value.is_deductible,
      account_name: form.value.account_name || null,
      account_type: form.value.account_type,
      invoice_id: null,
      project_id: form.value.project_id || null,
      description: form.value.description || null,
      notes: form.value.notes || null,
      file_path: receiptPath,
      ocr_raw: form.value.ocr_raw,
      payment_status: form.value.payment_status,
    }

    await window.api.transactions.create(payload)
    showSuccess('Ausgabenbuchung gespeichert.')
    await router.push(backTarget.value)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Ausgabenbuchung konnte nicht gespeichert werden: ${message}`)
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

watch(
  () => form.value.account_name,
  (newValue) => {
    const account = accounts.value.find((item) => item.name === newValue)
    if (account) form.value.account_type = account.type
  }
)

watch(
  () => form.value.category_name,
  (newValue) => {
    const category = categories.value.find((item) => item.name === newValue)
    if (category) form.value.is_deductible = category.is_deductible ? 1 : 0
  }
)

onBeforeUnmount(() => {
  if (filePreviewUrl.value) URL.revokeObjectURL(filePreviewUrl.value)
})

const loadDependencies = async () => {
  loading.value = true
  try {
    const settings = await window.api.settings.get()
    accounts.value = settings.accounts
    categories.value = await window.api.settings.getActiveCategories()
    projects.value = await window.api.settings.getActiveProjects()

    const defaultAccount = accounts.value.find((item) => item.is_default) || accounts.value[0]
    if (defaultAccount) {
      form.value.account_name = defaultAccount.name
      form.value.account_type = defaultAccount.type
    }
  } finally {
    loading.value = false
  }
}

loadDependencies()

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger',
  })
})
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      title="Ausgabenbuchung"
      subtitle="Beleg-gestützter 4-Schritte-Ablauf mit OCR, Zuordnung und finaler Prüfung."
    >
      <template #actions>
        <Button variant="secondary" @click="goBack">Zurück</Button>
      </template>
    </PageHeader>

    <section v-if="loading" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-muted">Daten werden geladen…</p>
    </section>

    <template v-else>
      <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
        <WizardProgressStepper
          :steps="steps"
          :current-index="stepIndex"
          :max-reachable-index="maxReachable"
          @go-to="(index) => { if (index <= maxReachable) stepIndex = index }"
        />
      </section>

      <section v-if="stepIndex === 0" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 1: Beleg & OCR</h2>

        <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />

        <div class="flex items-center gap-2">
          <Button variant="secondary" :disabled="!selectedFile || isOCRScanning" @click="runOCR">
            {{ isOCRScanning ? 'Analysiert…' : 'Beleg analysieren (OCR)' }}
          </Button>
          <Button v-if="ocrSuggestion" variant="primary" @click="applyOCRSuggestion">Vorschlag übernehmen</Button>
        </div>

        <p v-if="ocrInfo" class="text-sm text-success">{{ ocrInfo }}</p>
        <p v-if="ocrError" class="text-sm text-danger">{{ ocrError }}</p>

        <div v-if="ocrSuggestion" class="rounded-lg border border-border-subtle bg-bg p-3 space-y-2">
          <p class="text-sm font-semibold text-text-primary">OCR Konfidenz</p>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full" :class="confidenceClass(ocrSuggestion.date_confidence)" />
              Datum: {{ confidenceLabel(ocrSuggestion.date_confidence) }}
            </div>
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full" :class="confidenceClass(ocrSuggestion.amount_confidence)" />
              Betrag: {{ confidenceLabel(ocrSuggestion.amount_confidence) }}
            </div>
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full" :class="confidenceClass(ocrSuggestion.vendor_confidence)" />
              Lieferant: {{ confidenceLabel(ocrSuggestion.vendor_confidence) }}
            </div>
          </div>
        </div>
      </section>

      <section v-else-if="stepIndex === 1" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 2: Details</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label class="space-y-1.5">
            <span class="text-sm text-text-secondary">Datum</span>
            <input v-model="form.date" type="date" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
          </label>

          <label class="space-y-1.5">
            <span class="text-sm text-text-secondary">Betrag (CHF)</span>
            <input v-model.number="form.amount" type="number" min="0.01" step="0.05" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
          </label>
        </div>

        <label class="space-y-1.5 block">
          <span class="text-sm text-text-secondary">Beschreibung *</span>
          <input v-model="form.description" type="text" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
        </label>

        <label class="space-y-1.5 block">
          <span class="text-sm text-text-secondary">Kategorie *</span>
          <select v-model="form.category_name" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
            <option value="">Kategorie wählen</option>
            <option v-for="category in categories" :key="category.name" :value="category.name">{{ category.name }}</option>
          </select>
        </label>
      </section>

      <section v-else-if="stepIndex === 2" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 3: Zuordnung</h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label class="space-y-1.5">
            <span class="text-sm text-text-secondary">Konto</span>
            <select v-model="form.account_name" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
              <option value="">Konto wählen</option>
              <option v-for="account in accounts" :key="account.name" :value="account.name">{{ account.name }}</option>
            </select>
          </label>

          <label class="space-y-1.5">
            <span class="text-sm text-text-secondary">Projekt (optional)</span>
            <select v-model="form.project_id" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
              <option value="">Kein Projekt</option>
              <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
            </select>
          </label>
        </div>

        <label class="space-y-1.5 block">
          <span class="text-sm text-text-secondary">Zahlungsstatus</span>
          <select v-model="form.payment_status" class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent">
            <option value="to_pay">Zu bezahlen</option>
            <option value="overdue">Überfällig</option>
            <option value="paid">Bezahlt</option>
          </select>
        </label>

        <label class="space-y-1.5 block">
          <span class="text-sm text-text-secondary">Notiz (optional)</span>
          <textarea v-model="form.notes" rows="3" class="w-full rounded-lg border border-border-subtle bg-bg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent" />
        </label>
      </section>

      <section v-else class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-text-primary">Schritt 4: Überprüfung</h2>

        <dl class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Beschreibung</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ form.description }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Betrag</dt>
            <dd class="mt-1 font-medium text-text-primary">CHF {{ Number(form.amount || 0).toFixed(2) }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Kategorie</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ form.category_name || '—' }}</dd>
          </div>
          <div class="rounded-lg border border-border-subtle bg-bg p-3">
            <dt class="text-text-muted">Konto</dt>
            <dd class="mt-1 font-medium text-text-primary">{{ form.account_name || '—' }}</dd>
          </div>
        </dl>

        <div v-if="ocrSuggestion" class="rounded-lg border border-border-subtle bg-bg p-3 space-y-2">
          <div class="flex items-center justify-between">
            <p class="text-sm font-semibold text-text-primary">OCR Rohdaten</p>
            <button type="button" class="text-xs text-accent" @click="showRawOCR = !showRawOCR">{{ showRawOCR ? 'Ausblenden' : 'Einblenden' }}</button>
          </div>
          <pre v-if="showRawOCR" class="text-xs text-text-secondary whitespace-pre-wrap">{{ form.ocr_raw }}</pre>
        </div>

        <div v-if="filePreviewUrl" class="rounded-lg border border-border-subtle bg-bg p-3">
          <p class="text-xs uppercase tracking-wide text-text-muted mb-2">Beleg Vorschau</p>
          <iframe
            v-if="selectedFile?.type === 'application/pdf'"
            :src="filePreviewUrl"
            class="w-full rounded-lg border border-border-subtle bg-white"
            style="aspect-ratio: 210/297"
            title="Beleg Vorschau"
          />
          <img
            v-else
            :src="filePreviewUrl"
            alt="Beleg Vorschau"
            class="w-full object-contain rounded-lg border border-border-subtle bg-white"
            style="aspect-ratio: 210/297"
          >
        </div>
      </section>

      <section class="flex items-center justify-between gap-3">
        <Button variant="secondary" @click="goBack">Zurück</Button>
        <div class="flex items-center gap-2">
          <Button variant="secondary" @click="router.push(backTarget)">Abbrechen</Button>
          <Button v-if="stepIndex < steps.length - 1" :disabled="!canContinue" @click="goNext">Weiter</Button>
          <Button v-else :disabled="saving" @click="save">{{ saving ? 'Speichert…' : 'Speichern' }}</Button>
        </div>
      </section>
    </template>
  </div>
</template>
