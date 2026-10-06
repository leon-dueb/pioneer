<script setup lang="ts">
// Income with no Pioneer invoice behind it (a cash sale, a platform payout): the receipt on the
// left, amount, date, description and account on the right. Writes through transactions.create /
// update, the same guarded path the other transaction editors use, so it counts exactly once.
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { PhArrowsClockwise } from '@phosphor-icons/vue'
import type { Settings } from '../../../../shared/types'
import type { TransactionCreateInput } from '../../../../shared/contracts'
import { activeYear } from '../../composables/useAppState'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { useShortcut } from '../../composables/useShortcuts'
import { todayIso } from '../../lib/dates'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/Button.vue'
import Input from '../../components/ui/Input.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import Field from '../../components/ui/Field.vue'
import Textarea from '../../components/ui/Textarea.vue'
import DatePicker from '../../components/ui/DatePicker.vue'
import DropZone from '../../components/ui/DropZone.vue'
import DetailPdfPreview from '../../components/ui/DetailPdfPreview.vue'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const saveKbd = window.appShell.platform === 'darwin' ? '⌘S' : 'Ctrl S'

const loading = ref(true)
const saving = ref(false)
let leaving = false

const accounts = ref<Settings['accounts']>([])
const selectedFile = ref<File | null>(null)
const existingFilePath = ref<string | null>(null)
const previewUrl = ref<string | null>(null)
const previewLoading = ref(false)
const replacing = ref(false)

const transactionId = computed(() => {
  const id = Number(route.params.id)
  return Number.isInteger(id) && id > 0 ? id : null
})
const isEditMode = computed(() => transactionId.value !== null)

const form = ref({
  date: todayIso(),
  amount: 0,
  description: '',
  notes: '',
  account_name: '',
  account_type: 'business' as 'business' | 'private'
})

const initialSnapshot = ref('')
const snapshot = (): string => JSON.stringify(form.value)
const hasUnsavedChanges = computed(
  () => !!initialSnapshot.value && (!!selectedFile.value || snapshot() !== initialSnapshot.value)
)

const canSave = computed(
  () =>
    !saving.value &&
    !!form.value.date &&
    Number(form.value.amount) > 0 &&
    form.value.description.trim().length > 0 &&
    !!form.value.account_name
)

const accountOptions = computed(() =>
  accounts.value.map((account) => ({ value: account.name, label: account.name }))
)

const hasDocument = computed(() => !!selectedFile.value || !!existingFilePath.value)
const showDropZone = computed(() => !hasDocument.value || replacing.value)

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.onerror = () => reject(new Error('Die Datei liess sich nicht lesen.'))
    reader.readAsDataURL(file)
  })
}

function reason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

function sanitizeFilePart(value: string): string {
  return (
    value
      .trim()
      .replace(/[^a-zA-Z0-9\-_ ]/g, '')
      .replace(/\s+/g, '_') || 'Einnahme'
  )
}

async function persistAttachment(): Promise<string | null> {
  const file = selectedFile.value
  if (!file) return existingFilePath.value
  const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
  const baseName = `INC-${activeYear.value}-${String(nextNumber).padStart(3, '0')}_${sanitizeFilePart(form.value.description)}`
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  const base64 = (await readAsDataUrl(file)).split(',')[1] ?? ''
  return await window.api.transactions.saveReceiptBuffer(activeYear.value, baseName, {
    base64,
    ext
  })
}

async function save(): Promise<void> {
  if (!canSave.value) return
  saving.value = true
  try {
    const payload: TransactionCreateInput = {
      date: form.value.date,
      amount: Number(form.value.amount),
      type: 'income',
      business_use_percent: 100,
      category_name: null,
      is_deductible: 1,
      account_name: form.value.account_name || null,
      account_type: form.value.account_type,
      invoice_id: null,
      project_id: null,
      description: form.value.description || null,
      notes: form.value.notes || null,
      file_path: await persistAttachment(),
      ocr_raw: null,
      payment_status: null
    }

    let savedId = transactionId.value
    if (savedId !== null) {
      await window.api.transactions.update(savedId, payload)
      showSuccess('Einnahme gespeichert.')
    } else {
      savedId = (await window.api.transactions.create(payload)).id
      showSuccess('Einnahme erfasst.')
    }
    leaving = true
    await router.push({ path: '/invoices', query: { select: `transaction-${savedId}` } })
  } catch (error) {
    showError(`Einnahme konnte nicht gespeichert werden: ${reason(error)}`)
  } finally {
    saving.value = false
  }
}

function selectAccount(name: string): void {
  const account = accounts.value.find((entry) => entry.name === name)
  if (!account) return
  form.value.account_name = account.name
  form.value.account_type = account.type
}

watch(selectedFile, async (file) => {
  if (!file) {
    previewUrl.value = null
    if (existingFilePath.value) void loadStoredPreview(existingFilePath.value)
    return
  }
  replacing.value = false
  try {
    previewUrl.value = await readAsDataUrl(file)
  } catch {
    previewUrl.value = null
  }
})

async function loadStoredPreview(path: string): Promise<void> {
  previewLoading.value = true
  try {
    previewUrl.value = (await window.api.transactions.getReceiptPreview(path)).dataUrl
  } catch {
    previewUrl.value = null
  } finally {
    previewLoading.value = false
  }
}

async function openStored(): Promise<void> {
  if (!existingFilePath.value || selectedFile.value) return
  try {
    await window.api.transactions.openReceipt(existingFilePath.value)
  } catch (error) {
    showError(`Beleg konnte nicht geöffnet werden: ${reason(error)}`)
  }
}

const back = computed(() =>
  transactionId.value !== null
    ? { path: '/invoices', query: { select: `transaction-${transactionId.value}` } }
    : '/invoices'
)

onMounted(async () => {
  try {
    const settings = await window.api.settings.get()
    accounts.value = settings.accounts
    const defaultAccount = accounts.value.find((a) => a.is_default) || accounts.value[0]
    if (defaultAccount) selectAccount(defaultAccount.name)

    if (transactionId.value !== null) {
      const transaction = await window.api.transactions.get(transactionId.value)
      if (!transaction || transaction.type !== 'income' || transaction.invoice_id !== null) {
        showError('Diese Einnahme gibt es nicht mehr. Vielleicht liegt sie im Papierkorb.')
        leaving = true
        await router.replace('/invoices')
        return
      }
      form.value = {
        date: transaction.date,
        amount: transaction.amount,
        description: transaction.description || '',
        notes: transaction.notes || '',
        account_name: transaction.account_name || form.value.account_name,
        account_type: transaction.account_type || 'business'
      }
      existingFilePath.value = transaction.file_path
      if (transaction.file_path) void loadStoredPreview(transaction.file_path)
    }
    initialSnapshot.value = snapshot()
  } catch (error) {
    showError(`Einnahme konnte nicht geladen werden: ${reason(error)}`)
  } finally {
    loading.value = false
  }
})

onBeforeRouteLeave(async () => {
  if (leaving || saving.value || !hasUnsavedChanges.value) return true
  return await dialog.confirm({
    title: 'Änderungen verwerfen?',
    message: 'Die Einnahme ist noch nicht gespeichert.',
    confirmText: 'Verwerfen',
    cancelText: 'Weiter bearbeiten',
    variant: 'danger'
  })
})

useShortcut('save', () => void save())
useShortcut('back', () => void router.push(back.value))
</script>

<template>
  <PageShell
    :title="isEditMode ? 'Einnahme bearbeiten' : 'Einnahme erfassen'"
    subtitle="Für Einnahmen ohne Rechnung, z.B. einen Barverkauf oder eine Auszahlung."
    :back="back"
    fill
  >
    <template #actions>
      <Button variant="signal" :kbd="saveKbd" :disabled="!canSave" :loading="saving" @click="save">
        {{ isEditMode ? 'Speichern' : 'Einnahme erfassen' }}
      </Button>
    </template>

    <p v-if="loading" class="py-6 text-small text-ink-3">Lädt…</p>

    <div v-else class="flex min-h-0 flex-1 gap-8">
      <section class="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto py-6" aria-label="Beleg">
        <div v-if="showDropZone" class="flex flex-col gap-3">
          <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
          <p class="text-small text-ink-3">Ein Beleg ist freiwillig.</p>
          <Button
            v-if="replacing"
            variant="ghost"
            size="sm"
            class="self-start"
            @click="replacing = false"
          >
            Abbrechen
          </Button>
        </div>
        <template v-else>
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 truncate text-small text-ink-2">
              {{ selectedFile?.name ?? existingFilePath?.split('/').pop() }}
            </p>
            <Button
              size="sm"
              variant="ghost"
              :icon="PhArrowsClockwise"
              @click="((selectedFile = null), (replacing = true))"
            >
              {{ existingFilePath && !selectedFile ? 'Beleg ersetzen' : 'Andere Datei' }}
            </Button>
          </div>
          <DetailPdfPreview
            :loading="previewLoading"
            :data-url="previewUrl"
            :can-open="!!existingFilePath && !selectedFile"
            :hide-when-unavailable="false"
            @open="openStored"
          />
        </template>
      </section>

      <form
        class="flex w-sheet shrink-0 flex-col gap-4 overflow-y-auto py-6 pr-1"
        aria-label="Angaben"
        @submit.prevent="save"
      >
        <Field label="Beschreibung" required>
          <Input v-model="form.description" placeholder="z.B. Barverkauf Markt" />
        </Field>
        <div class="grid grid-cols-2 gap-4">
          <Field label="Datum" required>
            <DatePicker v-model="form.date" />
          </Field>
          <Field label="Betrag" required>
            <Input v-model.number="form.amount" amount type="number" min="0.01" step="0.05" />
          </Field>
        </div>
        <Field label="Konto" required>
          <SegmentedControl
            :model-value="form.account_name"
            :options="accountOptions"
            fill
            @update:model-value="selectAccount"
          />
        </Field>
        <Field label="Notizen">
          <Textarea v-model="form.notes" rows="3" />
        </Field>
      </form>
    </div>
  </PageShell>
</template>
