<script setup lang="ts">
// Task 9 (Pioneer refinement): direct income entry for standalone income that has no Pioneer
// invoice behind it (e.g. a cash sale, a platform payout) — amount/date/description/account plus
// an optional attachment. Creates through the one real, guarded transaction-creation path
// (transactions.create/update — same IPC the expense/private wizards use), so it appears exactly
// once in any totals: this is the only write path, there is no second parallel one.
//
// Not wired: this page's route is not yet in router.ts (lead-owned — see this task's final
// report for the exact entries needed, including the :id/edit variant this component also
// handles).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Settings } from '../../../../shared/types'
import type { TransactionCreateInput } from '../../../../shared/contracts'
import { activeYear } from '../../composables/useAppState'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import PageShell from '../../components/ui/PageShell.vue'
import Button from '../../components/ui/button/Button.vue'
import Input from '../../components/ui/input/Input.vue'
import InputField from '../../components/ui/InputField.vue'
import Textarea from '../../components/ui/Textarea.vue'
import CustomDatePicker from '../../components/ui/CustomDatePicker.vue'
import DropZone from '../../components/ui/DropZone.vue'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const loading = ref(true)
const saving = ref(false)

const accounts = ref<Settings['accounts']>([])
const selectedFile = ref<File | null>(null)
const filePreviewUrl = ref<string | null>(null)
const existingFilePath = ref<string | null>(null)

const transactionId = computed(() => {
  const raw = route.params.id
  return raw ? Number(raw) : null
})
const isEditMode = computed(() => transactionId.value !== null)

const form = ref({
  date: new Date().toISOString().split('T')[0],
  amount: 0,
  description: '',
  notes: '',
  account_name: '',
  account_type: 'business' as 'business' | 'private'
})

let initialSnapshot = ''
const captureSnapshot = () => JSON.stringify(form.value)
const hasUnsavedChanges = computed(() => {
  if (!initialSnapshot) return false
  if (selectedFile.value) return true
  return captureSnapshot() !== initialSnapshot
})

const canSave = computed(
  () =>
    !!form.value.date &&
    Number(form.value.amount) > 0 &&
    form.value.description.trim().length > 0 &&
    !!form.value.account_name
)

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

const sanitizeFilePart = (value: string) =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_') || 'Einnahme'

const persistAttachmentIfNeeded = async (): Promise<string | null> => {
  if (!selectedFile.value) return existingFilePath.value

  const safeDesc = sanitizeFilePart(form.value.description || 'Einnahme')
  const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
  const seq = String(nextNumber).padStart(3, '0')
  const baseName = `INC-${activeYear.value}-${seq}_${safeDesc}`
  const ext = (selectedFile.value.name.split('.').pop() || 'bin').toLowerCase()

  const base64 = await fileToBase64(selectedFile.value)
  return await window.api.transactions.saveReceiptBuffer(activeYear.value, baseName, {
    base64,
    ext
  })
}

const save = async () => {
  if (!canSave.value || saving.value) return

  saving.value = true
  try {
    const filePath = await persistAttachmentIfNeeded()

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
      file_path: filePath,
      ocr_raw: null,
      payment_status: null
    }

    let savedId = transactionId.value
    if (isEditMode.value && transactionId.value) {
      await window.api.transactions.update(transactionId.value, payload)
      showSuccess('Einnahme aktualisiert.')
    } else {
      const created = await window.api.transactions.create(payload)
      savedId = created.id
      showSuccess('Einnahme erfasst.')
    }

    initialSnapshot = captureSnapshot()
    await router.push({ path: '/invoices', query: { select: `transaction-${savedId}` } })
  } catch (error) {
    showError(
      `Einnahme konnte nicht gespeichert werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    saving.value = false
  }
}

const onCancel = () => router.push('/invoices')

watch(selectedFile, (file) => {
  if (filePreviewUrl.value) {
    URL.revokeObjectURL(filePreviewUrl.value)
    filePreviewUrl.value = null
  }
  if (file) filePreviewUrl.value = URL.createObjectURL(file)
})

onBeforeUnmount(() => {
  if (filePreviewUrl.value) URL.revokeObjectURL(filePreviewUrl.value)
})

function selectAccount(account: (typeof accounts.value)[number]): void {
  form.value.account_name = account.name
  form.value.account_type = account.type
}

onMounted(async () => {
  loading.value = true
  try {
    const settings = await window.api.settings.get()
    accounts.value = settings.accounts
    const defaultAccount = accounts.value.find((a) => a.is_default) || accounts.value[0]
    if (defaultAccount) {
      form.value.account_name = defaultAccount.name
      form.value.account_type = defaultAccount.type
    }

    if (isEditMode.value && transactionId.value) {
      const transaction = await window.api.transactions.get(transactionId.value)
      if (!transaction || transaction.type !== 'income' || transaction.invoice_id !== null) {
        showError('Diese Einnahme wurde nicht gefunden.')
        await router.push('/invoices')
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
    }

    initialSnapshot = captureSnapshot()
  } catch (error) {
    showError(
      `Einnahme konnte nicht geladen werden: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    loading.value = false
  }
})

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger'
  })
})
</script>

<template>
  <PageShell
    :title="isEditMode ? 'Einnahme bearbeiten' : 'Direkte Einnahme'"
    subtitle="Für Einnahmen ohne Pioneer-Rechnung — z.B. Barverkauf oder Auszahlung einer Plattform."
    narrow
  >
    <template #actions>
      <Button variant="secondary" @click="onCancel">Zurück</Button>
    </template>

    <div v-if="loading" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <p class="text-sm text-text-muted">Daten werden geladen…</p>
    </div>

    <section
      v-else
      class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4"
    >
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InputField label="Datum" required>
          <CustomDatePicker v-model="form.date" />
        </InputField>
        <InputField label="Betrag CHF" required>
          <Input v-model.number="form.amount" type="number" min="0.01" step="0.05" class="w-full" />
        </InputField>
      </div>

      <InputField label="Beschreibung" required>
        <Input v-model="form.description" placeholder="z.B. Barverkauf Markt" class="w-full" />
      </InputField>

      <InputField label="Konto" required>
        <div
          class="flex rounded-lg border border-border overflow-hidden h-10 bg-bg-surface p-0.5 gap-1 w-fit"
        >
          <button
            v-for="account in accounts"
            :key="account.name"
            type="button"
            class="px-4 rounded-md text-sm font-medium transition-colors"
            :class="
              form.account_name === account.name
                ? 'bg-accent text-accent-ink'
                : 'text-text-secondary hover:text-text-primary'
            "
            @click="selectAccount(account)"
          >
            {{ account.name }}
          </button>
        </div>
      </InputField>

      <InputField label="Notizen (optional)">
        <Textarea v-model="form.notes" rows="3" />
      </InputField>

      <InputField label="Beleg (optional)">
        <div
          v-if="isEditMode && existingFilePath && !selectedFile"
          class="rounded-lg border border-border-subtle bg-bg p-3 text-sm text-text-secondary"
        >
          Aktueller Beleg:
          <span class="font-medium text-text-primary">{{ existingFilePath.split('/').pop() }}</span>
        </div>
        <DropZone v-model="selectedFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" />
      </InputField>

      <div class="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
        <Button variant="secondary" @click="onCancel">Abbrechen</Button>
        <Button :disabled="!canSave || saving" @click="save">{{
          saving ? 'Speichert…' : 'Speichern'
        }}</Button>
      </div>
    </section>
  </PageShell>
</template>
