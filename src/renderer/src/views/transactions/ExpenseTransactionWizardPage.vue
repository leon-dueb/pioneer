<script setup lang="ts">
// Route host for /expenses/new and /expenses/:id/edit. The form, receipt and OCR live in
// components/expenses/ExpenseEditor.vue; this page loads what it needs, wires save and cancel,
// and returns to the list given by ?source=.
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { PhFloppyDisk } from '@phosphor-icons/vue'
import type { Category, Project, Settings, Transaction } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { useShortcut } from '../../composables/useShortcuts'
import { setPendingReceipt, takePendingReceipt } from '../../composables/usePendingReceipt'
import Button from '../../components/ui/Button.vue'
import PageShell from '../../components/ui/PageShell.vue'
import ExpenseEditor from '../../components/expenses/ExpenseEditor.vue'
import { errorMessage } from '../../lib/error-message'

type SourceType = 'transactions' | 'invoices' | 'expenses'

const route = useRoute()
const router = useRouter()
const { showError } = useFeedback()
const dialog = useDialog()

const loading = ref(true)
const saving = ref(false)
const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])
const transaction = ref<Transaction | null>(null)
const editorRef = ref<InstanceType<typeof ExpenseEditor> | null>(null)
let leavingAfterSave = false

const transactionId = computed(() => {
  const raw = route.params.id
  return raw ? Number(raw) : null
})
const mode = computed<'create' | 'edit'>(() => (transactionId.value !== null ? 'edit' : 'create'))

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (mode.value === 'edit') return 'expenses'
  if (route.path.startsWith('/expenses')) return 'expenses'
  return 'transactions'
})

const back = computed(() => {
  if (source.value === 'invoices') return { to: '/invoices', label: 'Einnahmen' }
  if (source.value === 'transactions') return { to: '/transactions', label: 'Buchungen' }
  return { to: '/expenses', label: 'Ausgaben' }
})

const pageTitle = computed(() => {
  if (mode.value === 'create') return 'Neue Ausgabe'
  return `${editorRef.value?.kindLabel() ?? 'Ausgabe'} bearbeiten`
})

async function loadDependencies(): Promise<void> {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getProjects()
}

async function loadTransactionForEdit(): Promise<void> {
  if (!transactionId.value) return
  const found = await window.api.transactions.get(transactionId.value)
  // The list shows asset purchases (capital_expenditure) too, so both types open here.
  if (!found || (found.type !== 'expense' && found.type !== 'capital_expenditure')) {
    showError('Diese Ausgabe gibt es nicht mehr. Vielleicht liegt sie im Papierkorb.')
    await router.push('/expenses')
    return
  }
  transaction.value = found
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (mode.value === 'edit') await loadTransactionForEdit()
  } catch (error) {
    showError(errorMessage(error, 'Die Daten liessen sich nicht laden.'))
  } finally {
    loading.value = false
  }
})

async function cancel(): Promise<void> {
  await router.push(back.value.to)
}

// The list prints a newly captured receipt once; a receipt attached while editing only bumps
// its month's tray.
function handOverReceipt(saved: Transaction): void {
  if (!saved.file_path) return
  if (mode.value === 'create') setPendingReceipt({ kind: 'print', expense: saved })
  else if (saved.file_path !== transaction.value?.file_path)
    setPendingReceipt({ kind: 'bump', month: saved.date.slice(0, 7) })
}

async function submit(): Promise<void> {
  if (!editorRef.value || saving.value) return
  saving.value = true
  try {
    const saved = await editorRef.value.save()
    if (saved) {
      leavingAfterSave = true
      if (back.value.to === '/expenses') handOverReceipt(saved)
      // A handoff the list never received must not play on a later visit.
      if (await router.push(back.value.to)) takePendingReceipt()
    }
  } finally {
    saving.value = false
  }
}

onBeforeRouteLeave(async () => {
  if (leavingAfterSave || saving.value) return true
  if (!editorRef.value?.isDirty()) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger'
  })
})

useShortcut('save', () => void submit())
useShortcut('back', () => void cancel())
</script>

<template>
  <PageShell :title="pageTitle" :back="back.to" :back-label="back.label" narrow>
    <template #actions>
      <Button @click="cancel">Abbrechen</Button>
      <Button
        variant="signal"
        :icon="PhFloppyDisk"
        :loading="saving"
        :disabled="loading"
        @click="submit"
      >
        {{ mode === 'create' ? 'Ausgabe speichern' : 'Speichern' }}
      </Button>
    </template>

    <p v-if="loading" class="text-small text-ink-3">Lädt…</p>
    <ExpenseEditor
      v-else-if="mode === 'create' || transaction"
      ref="editorRef"
      :mode="mode"
      :transaction="transaction"
      :accounts="accounts"
      :categories="categories"
      :projects="projects"
    />
  </PageShell>
</template>
