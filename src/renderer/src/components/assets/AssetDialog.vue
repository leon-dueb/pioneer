<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { PhFile, PhFolderOpen, PhX } from '@phosphor-icons/vue'
import type { Asset } from '../../../../shared/types'
import Modal from '../ui/Modal.vue'
import Button from '../ui/button/Button.vue'
import InputField from '../ui/InputField.vue'
import Input from '../ui/input/Input.vue'
import Textarea from '../ui/Textarea.vue'
import DropZone from '../ui/DropZone.vue'
import { formatCurrency } from '../../lib/formatters'

interface Props {
  open: boolean
  asset: Asset | null
}

interface Emits {
  (e: 'close'): void
  (e: 'save', asset: Asset): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const name = ref('')
const purchasePrice = ref<string>('')
const purchaseDate = ref('')
const usefulLifeYears = ref<string>('')
const businessUsePercent = ref<string>('100')
const description = ref('')
const selectedFile = ref<File | null>(null)
const clearExistingFile = ref(false)
const errors = ref<Record<string, string>>({})
const saving = ref(false)

const isValid = computed(
  () =>
    name.value.trim().length > 0 &&
    purchasePrice.value &&
    Number(purchasePrice.value) > 0 &&
    purchaseDate.value &&
    usefulLifeYears.value &&
    Number(usefulLifeYears.value) > 0 &&
    Number(businessUsePercent.value) >= 1 &&
    Number(businessUsePercent.value) <= 100
)

// Computed annual depreciation for preview
const annualDepreciation = computed(() => {
  const price = Number(purchasePrice.value)
  const years = Number(usefulLifeYears.value)
  const bup = Number(businessUsePercent.value)
  if (!price || !years || years < 1 || !bup) return null
  return (price / years) * (bup / 100)
})

const resetForm = () => {
  name.value = ''
  purchasePrice.value = ''
  purchaseDate.value = ''
  usefulLifeYears.value = ''
  businessUsePercent.value = '100'
  description.value = ''
  selectedFile.value = null
  clearExistingFile.value = false
  errors.value = {}
}

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.split(',')[1] ?? '')
    }
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'))
    reader.readAsDataURL(file)
  })

const openExistingFile = async () => {
  if (!props.asset?.file_path) return
  try {
    await window.api.assets.openFile(props.asset.file_path)
  } catch (e) {
    errors.value._submit = (e as Error).message
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const asset = props.asset
    if (asset) {
      name.value = asset.name
      purchasePrice.value = asset.purchase_price.toString()
      purchaseDate.value = asset.purchase_date
      usefulLifeYears.value = asset.useful_life_years.toString()
      businessUsePercent.value = asset.business_use_percent.toString()
      description.value = asset.description || ''
      errors.value = {}
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

const handleClose = () => {
  resetForm()
  emit('close')
}

const handleSave = async () => {
  errors.value = {}

  if (name.value.trim().length === 0) errors.value.name = 'Bezeichnung erforderlich'

  const price = Number(purchasePrice.value)
  if (!purchasePrice.value || isNaN(price) || price <= 0)
    errors.value.purchase_price = 'Kaufpreis erforderlich (> 0)'

  if (!purchaseDate.value) errors.value.purchase_date = 'Kaufdatum erforderlich'

  const lifeyears = Number(usefulLifeYears.value)
  if (!usefulLifeYears.value || isNaN(lifeyears) || lifeyears < 1)
    errors.value.useful_life_years = 'Nutzungsdauer erforderlich (mindestens 1 Jahr)'

  const bup = Number(businessUsePercent.value)
  if (isNaN(bup) || bup < 1 || bup > 100)
    errors.value.business_use_percent = 'Muss zwischen 1 und 100 liegen'

  if (Object.keys(errors.value).length > 0) return

  saving.value = true
  try {
    // Resolve file path
    let filePath: string | null = props.asset?.file_path ?? null
    if (clearExistingFile.value) filePath = null
    if (selectedFile.value) {
      const year = new Date(purchaseDate.value).getFullYear()
      const ext =
        (selectedFile.value.name.split('.').pop() ?? 'pdf')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '') || 'pdf'
      const safeName =
        name.value
          .trim()
          .replace(/[^a-zA-Z0-9\-_ ]/g, '')
          .replace(/\s+/g, '_') || 'Anlage'
      const formatStr = `AST-${year}_${safeName}.${ext}`
      const base64 = await fileToBase64(selectedFile.value)
      filePath = await window.api.assets.saveFile(base64, year, formatStr)
    }

    const fields = {
      name: name.value.trim(),
      purchase_price: price,
      purchase_date: purchaseDate.value,
      useful_life_years: lifeyears,
      business_use_percent: bup,
      description: description.value || null,
      file_path: filePath
    }

    let saved: Asset
    if (props.asset) {
      saved = await window.api.assets.update(props.asset.id, fields)
    } else {
      saved = await window.api.assets.create(fields)
    }
    emit('save', saved)
    resetForm()
  } catch (error) {
    errors.value._submit = (error as Error).message || 'Fehler beim Speichern'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="asset ? 'Anlage bearbeiten' : 'Neue Anlage erfassen'"
    size="md"
    @close="handleClose"
  >
    <template #body>
      <div class="space-y-4">
        <div
          v-if="errors._submit"
          class="rounded-md border border-danger/30 bg-danger-bg px-3 py-2.5 text-sm text-danger"
        >
          {{ errors._submit }}
        </div>

        <!-- Intro hint for new assets -->
        <div
          v-if="!asset"
          class="rounded-md bg-bg border border-border px-3 py-2.5 text-xs text-text-secondary leading-relaxed"
        >
          Anlagen sind Gegenstände, die du dauerhaft für dein Geschäft nutzt (z.B. Laptop, Kamera,
          Fahrzeug). Sie werden nicht sofort abgezogen, sondern über ihre Nutzungsdauer
          <em>abgeschrieben</em>.
        </div>

        <InputField
          label="Bezeichnung"
          required
          :error="errors.name"
          hint="Name des Gegenstands, z.B. MacBook Pro, Schreibtisch, Firmenfahrzeug"
        >
          <Input
            v-model="name"
            placeholder="z.B. Laptop, Schreibtisch, Kamera"
            :error="!!errors.name"
            data-autofocus
          />
        </InputField>

        <div class="grid grid-cols-2 gap-3">
          <InputField
            label="Kaufpreis (CHF)"
            required
            :error="errors.purchase_price"
            hint="Bezahlter Betrag inkl. MwSt."
          >
            <Input
              v-model="purchasePrice"
              type="number"
              placeholder="0.00"
              step="0.01"
              :error="!!errors.purchase_price"
              class="font-mono"
            />
          </InputField>

          <InputField label="Kaufdatum" required :error="errors.purchase_date">
            <Input v-model="purchaseDate" type="date" :error="!!errors.purchase_date" />
          </InputField>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <InputField
            label="Nutzungsdauer (Jahre)"
            required
            :error="errors.useful_life_years"
            hint="Laptop/PC: 3–5 J. · Möbel: 5–10 J. · Fahrzeug: 5–8 J."
          >
            <Input
              v-model="usefulLifeYears"
              type="number"
              placeholder="5"
              min="1"
              :error="!!errors.useful_life_years"
            />
          </InputField>

          <InputField
            label="Geschäftlicher Anteil (%)"
            required
            :error="errors.business_use_percent"
            hint="Wie viel % nutzt du dieses Objekt für dein Geschäft? (100% = ausschliesslich geschäftlich)"
          >
            <Input
              v-model="businessUsePercent"
              type="number"
              placeholder="100"
              min="1"
              max="100"
              :error="!!errors.business_use_percent"
            />
          </InputField>
        </div>

        <!-- Live depreciation preview -->
        <div
          v-if="annualDepreciation !== null"
          class="rounded-md bg-bg border border-border px-3 py-2 text-sm flex items-center justify-between"
        >
          <span class="text-text-secondary">Jährliche Abschreibung (abzugsfähig)</span>
          <span class="font-semibold tabular-nums text-text-primary">
            {{ formatCurrency(annualDepreciation) }}
          </span>
        </div>

        <InputField label="Notizen">
          <Textarea
            v-model="description"
            placeholder="Optionale Informationen (Seriennummer, Händler, …)"
          />
        </InputField>

        <!-- File attachment -->
        <InputField
          label="Dokument (optional)"
          hint="Rechnung, Garantieschein oder Kaufbeleg als PDF oder Bild."
        >
          <!-- Existing saved file -->
          <div
            v-if="asset?.file_path && !selectedFile && !clearExistingFile"
            class="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-bg-surface border border-border text-sm mb-2"
          >
            <PhFile :size="16" class="shrink-0 text-text-muted" />
            <span class="flex-1 truncate text-text-primary">{{
              asset.file_path.split('/').pop()
            }}</span>
            <button
              type="button"
              @click="openExistingFile"
              class="flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary transition-colors"
              title="In Finder öffnen"
            >
              <PhFolderOpen :size="14" />
              Öffnen
            </button>
            <button
              type="button"
              @click="clearExistingFile = true"
              class="text-text-muted hover:text-danger transition-colors ml-1"
              title="Datei entfernen"
            >
              <PhX :size="14" />
            </button>
          </div>

          <!-- Cleared indicator -->
          <div
            v-else-if="clearExistingFile && !selectedFile"
            class="flex items-center gap-2 px-3 py-2 rounded-md bg-danger-bg border border-danger text-sm mb-2"
          >
            <span class="flex-1 text-danger text-xs">Datei wird beim Speichern entfernt.</span>
            <button
              type="button"
              @click="clearExistingFile = false"
              class="text-danger hover:text-text-primary"
            >
              <PhX :size="13" />
            </button>
          </div>

          <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png" />
        </InputField>
      </div>
    </template>
    <template #footer>
      <Button variant="ghost" @click="handleClose">Abbrechen</Button>
      <Button @click="handleSave" :disabled="!isValid" :loading="saving">
        {{ asset ? 'Speichern' : 'Anlage erfassen' }}
      </Button>
    </template>
  </Modal>
</template>
