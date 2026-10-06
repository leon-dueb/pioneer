<script setup lang="ts">
// The expense editor's receipt column: the current receipt or a drop zone, its preview, and the
// OCR scan. OCR runs only on an explicit click; a receipt saves fine without it.
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PhScan } from '@phosphor-icons/vue'
import type { OCRScanResult } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { formatAmount, formatDate } from '../../lib/formatters'
import Button from '../ui/Button.vue'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import DropZone from '../ui/DropZone.vue'
import Facts from '../ui/Facts.vue'

const props = defineProps<{
  /** The saved receipt's path (edit mode), if there is one. */
  existingPath: string | null
  /** Category names, so the scan can suggest one of them. */
  categoryNames: string[]
}>()

/** A newly chosen file: the receipt for a new expense, or the replacement in edit mode. */
const file = defineModel<File | null>('file', { required: true })

const emit = defineEmits<{
  apply: [suggestion: OCRScanResult]
}>()

const router = useRouter()
const { showError } = useFeedback()

const replacing = ref(false)
const showsExisting = computed(() => !!props.existingPath && !file.value && !replacing.value)

const existingPreview = ref<string | null>(null)
const filePreview = ref<string | null>(null)
const previewLoading = ref(false)

const geminiConfigured = ref<boolean | null>(null)
const scanning = ref(false)
const scanError = ref<string | null>(null)
const suggestion = ref<OCRScanResult | null>(null)

const canScan = computed(() => !!file.value || showsExisting.value)

const suggestionFacts = computed(() => {
  const value = suggestion.value
  if (!value) return []
  return [
    { label: 'Datum', value: value.date ? formatDate(value.date) : null, numeric: true },
    {
      label: 'Betrag',
      value: value.amount !== null ? formatAmount(value.amount) : null,
      numeric: true
    },
    { label: 'Anbieter', value: value.vendor },
    { label: 'Kategorie', value: value.category_suggestion }
  ]
})

function readDataUrl(source: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.onerror = () => reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.readAsDataURL(source)
  })
}

watch(
  () => props.existingPath,
  async (path) => {
    replacing.value = false
    existingPreview.value = null
    if (!path) return
    previewLoading.value = true
    try {
      // The handler returns { error } instead of throwing when the file can't be read.
      const result: { dataUrl?: string } = await window.api.transactions.getReceiptPreview(path)
      if (props.existingPath === path) existingPreview.value = result.dataUrl ?? null
    } catch {
      existingPreview.value = null
    } finally {
      previewLoading.value = false
    }
  },
  { immediate: true }
)

watch(
  file,
  async (next) => {
    filePreview.value = null
    suggestion.value = null
    scanError.value = null
    if (!next) return
    try {
      const dataUrl = await readDataUrl(next)
      if (file.value === next) filePreview.value = dataUrl
    } catch {
      filePreview.value = null
    }
  },
  { immediate: true }
)

async function scan(): Promise<void> {
  if (!canScan.value || !geminiConfigured.value) return
  scanning.value = true
  scanError.value = null
  suggestion.value = null
  try {
    if (file.value) {
      const dataUrl = filePreview.value ?? (await readDataUrl(file.value))
      suggestion.value = await window.api.ocr.scanReceiptBuffer({
        base64: dataUrl.split(',')[1] ?? '',
        mimeType: file.value.type || 'application/octet-stream',
        categoryOptions: props.categoryNames
      })
    } else if (props.existingPath) {
      suggestion.value = await window.api.ocr.scanReceipt(props.existingPath, props.categoryNames)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    scanError.value = `Der Beleg liess sich nicht erkennen: ${message}`
  } finally {
    scanning.value = false
  }
}

function applySuggestion(): void {
  if (!suggestion.value) return
  emit('apply', suggestion.value)
  suggestion.value = null
}

async function openExisting(): Promise<void> {
  if (!props.existingPath) return
  try {
    await window.api.transactions.openReceiptFile(props.existingPath)
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Der Beleg liess sich nicht öffnen.')
  }
}

onMounted(async () => {
  try {
    geminiConfigured.value = (await window.api.settings.getGeminiKeyStatus()).configured
  } catch {
    geminiConfigured.value = false
  }
})
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="expense-receipt-heading">
    <h2 id="expense-receipt-heading" class="text-heading font-semibold text-ink">Beleg</h2>

    <template v-if="showsExisting">
      <DetailPdfPreview
        :loading="previewLoading"
        :data-url="existingPreview"
        :can-open="true"
        :hide-when-unavailable="false"
        :title="existingPath?.split('/').pop() ?? ''"
        empty-label="Keine Vorschau für diesen Beleg."
        @open="openExisting"
      />
      <div>
        <Button size="sm" @click="replacing = true">Beleg ersetzen</Button>
      </div>
    </template>

    <template v-else>
      <DropZone v-model="file" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
      <DetailPdfPreview
        v-if="file"
        :loading="!filePreview"
        :data-url="filePreview"
        :can-open="false"
        title="Vorschau"
      />
      <div v-if="replacing && !file">
        <Button variant="ghost" size="sm" @click="replacing = false">
          Aktuellen Beleg behalten
        </Button>
      </div>
    </template>

    <template v-if="canScan">
      <div
        v-if="geminiConfigured === false"
        class="flex flex-col items-start gap-2 rounded-md border border-line p-3"
      >
        <p class="text-small text-ink-2">
          Ohne Gemini-API-Schlüssel erfasst du den Beleg von Hand. Mit Schlüssel liest Pioneer
          Datum, Betrag und Anbieter selbst.
        </p>
        <Button variant="ghost" size="sm" @click="router.push('/settings?tab=api')">
          Schlüssel hinterlegen
        </Button>
      </div>

      <Button v-else-if="geminiConfigured" :icon="PhScan" :loading="scanning" @click="scan">
        Beleg erkennen
      </Button>
    </template>

    <p v-if="scanError" class="text-small text-negative" role="alert">{{ scanError }}</p>

    <div v-if="suggestion" class="flex flex-col gap-3 rounded-md border border-line p-3">
      <h3 class="text-small font-semibold text-ink">Vorschlag aus dem Beleg</h3>
      <p
        v-if="suggestion.foreignCurrency"
        class="rounded-sm bg-caution-wash px-3 py-2 text-small text-caution"
      >
        Fremdwährung erkannt ({{ suggestion.currency || 'unbekannt' }}). Prüf den Betrag in CHF, die
        Erkennung rechnet nicht um.
      </p>
      <Facts :items="suggestionFacts" />
      <div class="flex gap-2">
        <Button size="sm" @click="applySuggestion">Vorschlag übernehmen</Button>
        <Button variant="ghost" size="sm" @click="suggestion = null">Verwerfen</Button>
      </div>
    </div>
  </section>
</template>
