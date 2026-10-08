<script setup lang="ts">
// Create or edit an asset in a side sheet. Assets bought through an expense take price, date and
// business share from that booking, so those stay read-only here.
import { computed, ref, useId, watch } from 'vue'
import { PhFolderOpen, PhX } from '@phosphor-icons/vue'
import type { Asset } from '../../../../shared/types'
import { useToast } from '../../composables/useToast'
import { errorMessage } from '../../lib/error-message'
import { formatAmount, formatDate } from '../../lib/formatters'
import { parseChf } from '../../lib/assets'
import Sheet from '../ui/Sheet.vue'
import Button from '../ui/Button.vue'
import IconButton from '../ui/IconButton.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import DatePicker from '../ui/DatePicker.vue'
import Textarea from '../ui/Textarea.vue'
import DropZone from '../ui/DropZone.vue'

const props = defineProps<{
  open: boolean
  /** The asset to edit; null creates a new one. */
  asset: Asset | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  saved: [asset: Asset]
}>()

const toast = useToast()
const formId = useId()

const name = ref('')
const price = ref('')
const purchaseDate = ref('')
const lifeYears = ref('')
const share = ref('100')
const description = ref('')
const file = ref<File | null>(null)
const removeFile = ref(false)
const errors = ref<Record<string, string>>({})
const saving = ref(false)

const fromPurchase = computed(() => Boolean(props.asset?.purchase_transaction_id))

// The fields as the sheet opened with them; closing changed fields asks first.
const baseline = ref<string | null>(null)
const snapshot = (): string =>
  JSON.stringify([
    name.value,
    price.value,
    purchaseDate.value,
    lifeYears.value,
    share.value,
    description.value,
    file.value?.name ?? null,
    removeFile.value
  ])
const dirty = computed(() => baseline.value !== null && snapshot() !== baseline.value)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const asset = props.asset
    name.value = asset?.name ?? ''
    price.value = asset ? formatAmount(asset.purchase_price) : ''
    purchaseDate.value = asset?.purchase_date ?? ''
    lifeYears.value = asset ? String(asset.useful_life_years) : ''
    share.value = asset ? String(asset.business_use_percent) : '100'
    description.value = asset?.description ?? ''
    file.value = null
    removeFile.value = false
    errors.value = {}
    baseline.value = snapshot()
  },
  { immediate: true }
)

function wholeNumber(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : null
}

const annualPreview = computed(() => {
  const amount = parseChf(price.value)
  const years = wholeNumber(lifeYears.value)
  const percent = wholeNumber(share.value)
  if (!amount || !years || !percent || percent > 100) return null
  return Math.round(((amount * percent) / 100 / years) * 100) / 100
})

function validate(): boolean {
  const next: Record<string, string> = {}
  if (!name.value.trim()) next.name = 'Gib der Anlage einen Namen, z.B. MacBook Pro.'
  const amount = parseChf(price.value)
  if (amount === null || amount <= 0) {
    next.price = 'Gib den Kaufpreis als Betrag über 0 ein, z.B. 2’400.00.'
  }
  if (!purchaseDate.value) next.purchaseDate = 'Wähle das Kaufdatum.'
  const years = wholeNumber(lifeYears.value)
  if (years === null || years < 1) next.lifeYears = 'Gib die Nutzungsdauer in ganzen Jahren ein.'
  const percent = wholeNumber(share.value)
  if (percent === null || percent < 1 || percent > 100) {
    next.share = 'Gib eine ganze Zahl von 1 bis 100 ein.'
  }
  errors.value = next
  return Object.keys(next).length === 0
}

function readBase64(source: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.readAsDataURL(source)
  })
}

async function storeFile(source: File): Promise<string> {
  const year = Number(purchaseDate.value.slice(0, 4))
  const ext = (source.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'
  const safeName =
    name.value
      .trim()
      .replace(/[^a-zA-Z0-9\-_ ]/g, '')
      .replace(/\s+/g, '_') || 'Anlage'
  return window.api.assets.saveFile(
    await readBase64(source),
    year,
    `AST-${year}_${safeName}.${ext}`
  )
}

async function save(): Promise<void> {
  if (saving.value || !validate()) return
  saving.value = true
  try {
    let filePath = removeFile.value ? null : (props.asset?.file_path ?? null)
    if (file.value) filePath = await storeFile(file.value)
    const fields = {
      name: name.value.trim(),
      purchase_price: parseChf(price.value) ?? 0,
      purchase_date: purchaseDate.value,
      useful_life_years: Number(lifeYears.value),
      business_use_percent: Number(share.value),
      description: description.value.trim() || null,
      file_path: filePath
    }
    const saved = props.asset
      ? await window.api.assets.update(props.asset.id, fields)
      : await window.api.assets.create(fields)
    toast.success(props.asset ? 'Anlage gespeichert.' : 'Anlage erfasst.')
    emit('saved', saved)
    emit('update:open', false)
  } catch (error) {
    toast.error(`Anlage nicht gespeichert: ${errorMessage(error)}`)
  } finally {
    saving.value = false
  }
}

async function showFile(): Promise<void> {
  if (!props.asset?.file_path) return
  try {
    await window.api.assets.openFile(props.asset.file_path)
  } catch (error) {
    toast.error(`Beleg nicht gefunden: ${errorMessage(error)}`)
  }
}
</script>

<template>
  <Sheet
    :open="open"
    :dirty="dirty"
    :title="asset ? 'Anlage bearbeiten' : 'Anlage erfassen'"
    :description="
      asset
        ? undefined
        : 'Für Geräte, Möbel oder Fahrzeuge, die du mehrere Jahre geschäftlich nutzt.'
    "
    @update:open="emit('update:open', $event)"
  >
    <form :id="formId" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <Field label="Bezeichnung" required :error="errors.name">
        <Input v-model="name" placeholder="z.B. MacBook Pro" data-autofocus />
      </Field>

      <template v-if="fromPurchase && asset">
        <p class="text-small text-ink-2">
          Kaufpreis, Kaufdatum und Geschäftsanteil kommen aus der Ausgabe vom
          {{ formatDate(asset.purchase_date) }}. Ändere sie dort.
        </p>
      </template>
      <div v-else class="grid grid-cols-2 gap-3">
        <Field label="Kaufpreis" required :error="errors.price" help="Inkl. MWST.">
          <Input v-model="price" amount inputmode="decimal" placeholder="0.00" />
        </Field>
        <Field label="Kaufdatum" required :error="errors.purchaseDate">
          <DatePicker v-model="purchaseDate" />
        </Field>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <Field
          label="Nutzungsdauer in Jahren"
          required
          :error="errors.lifeYears"
          help="Computer 3, Möbel 8, Fahrzeug 5"
        >
          <Input v-model="lifeYears" inputmode="numeric" placeholder="3" class="tabular" />
        </Field>
        <Field
          v-if="!fromPurchase"
          label="Geschäftsanteil in %"
          required
          :error="errors.share"
          help="100 = nur geschäftlich"
        >
          <Input v-model="share" inputmode="numeric" placeholder="100" class="tabular" />
        </Field>
      </div>

      <p v-if="annualPreview !== null" class="flex items-baseline justify-between text-small">
        <span class="text-ink-2">Abschreibung pro Jahr</span>
        <span class="tabular text-ink">CHF {{ formatAmount(annualPreview) }}</span>
      </p>

      <Field label="Notizen">
        <Textarea v-model="description" placeholder="Seriennummer, Händler, Garantie" />
      </Field>

      <Field label="Beleg" help="Rechnung oder Garantieschein als PDF oder Bild.">
        <div
          v-if="asset?.file_path && !file && !removeFile"
          class="mb-2 flex items-center gap-2 rounded-sm border border-line px-3 py-2 text-small"
        >
          <span class="min-w-0 flex-1 truncate text-ink">{{
            asset.file_path.split('/').pop()
          }}</span>
          <IconButton :icon="PhFolderOpen" label="Im Ordner zeigen" size="sm" @click="showFile" />
          <IconButton :icon="PhX" label="Beleg entfernen" size="sm" @click="removeFile = true" />
        </div>
        <p
          v-else-if="removeFile && !file"
          class="mb-2 flex items-center gap-2 text-small text-ink-2"
        >
          Der Beleg wird beim Speichern entfernt.
          <Button variant="ghost" size="sm" @click="removeFile = false">Behalten</Button>
        </p>
        <DropZone v-model="file" accept=".pdf,.jpg,.jpeg,.png" />
      </Field>
    </form>

    <template #footer>
      <Button variant="ghost" @click="emit('update:open', false)">Abbrechen</Button>
      <Button variant="signal" type="submit" :form="formId" :loading="saving">
        {{ asset ? 'Anlage speichern' : 'Anlage erfassen' }}
      </Button>
    </template>
  </Sheet>
</template>
