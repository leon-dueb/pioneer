<script setup lang="ts">
// Task 10 (Pioneer refinement): one-page expense entry/edit — replaces the previous 4-step
// wizard (Beleg → Details → Zuordnung → Überprüfung). All the actual form fields, receipt/OCR
// handling and persistence now live in the shared ExpenseEditor.vue; this page is just the route
// host (loads accounts/categories/projects + the transaction being edited, wires Save/Cancel,
// and preserves the ?source= back-navigation contract other pages already depend on). The
// filename and both route entries (/expenses/new, /expenses/:id/edit) are unchanged — no
// router.ts edit needed.
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Category, Project, Settings, Transaction } from '../../../../shared/types'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import Button from '../../components/ui/Button.vue'
import PageShell from '../../components/ui/PageShell.vue'
import ExpenseEditor from '../../components/transactions/ExpenseEditor.vue'
import { useShortcut } from '../../composables/useShortcuts'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'
type ExpenseEditorInstance = InstanceType<typeof ExpenseEditor>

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
const editorRef = ref<ExpenseEditorInstance | null>(null)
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
  if (querySource === 'dashboard') return 'dashboard'
  if (mode.value === 'edit') return 'expenses'
  if (route.path.startsWith('/expenses')) return 'expenses'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'invoices') return '/invoices'
  if (source.value === 'transactions') return '/transactions'
  if (source.value === 'dashboard') return '/dashboard'
  return '/expenses'
})

const pageTitle = computed(() => {
  if (mode.value === 'create') return 'Neue Ausgabe'
  return `${editorRef.value?.kindLabel() ?? 'Ausgabe'} bearbeiten`
})

const loadDependencies = async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getActiveCategories()
  projects.value = await window.api.settings.getActiveProjects()
}

const loadTransactionForEdit = async () => {
  if (!transactionId.value) return
  const found = await window.api.transactions.get(transactionId.value)
  // Accept both types the shared expense service owns — the old wizard only accepted 'expense'
  // here, which meant opening /expenses/:id/edit on a capital_expenditure row (reachable from
  // Expenses.vue's own list, which shows both types) always failed with a not-found error.
  if (!found || (found.type !== 'expense' && found.type !== 'capital_expenditure')) {
    showError('Buchung wurde nicht gefunden.')
    await router.push('/expenses')
    return
  }
  transaction.value = found
}

onMounted(async () => {
  loading.value = true
  try {
    await loadDependencies()
    if (mode.value === 'edit') {
      await loadTransactionForEdit()
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : 'Daten konnten nicht geladen werden.')
  } finally {
    loading.value = false
  }
})

const cancel = async () => {
  await router.push(backTarget.value)
}

const submit = async () => {
  if (!editorRef.value || saving.value) return
  saving.value = true
  try {
    const saved = await editorRef.value.save()
    if (saved) {
      leavingAfterSave = true
      await router.push(backTarget.value)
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
  <PageShell :title="pageTitle" subtitle="Beleg, Details und Zahlung auf einer Seite." narrow>
    <template #actions>
      <Button @click="cancel">Abbrechen</Button>
    </template>

    <div class="space-y-6">
      <section
        v-if="loading"
        class="bg-surface border border-line-subtle rounded-md rounded-md p-6"
      >
        <p class="text-small text-ink-3">Daten werden geladen…</p>
      </section>

      <template v-else>
        <section class="bg-surface border border-line-subtle rounded-md rounded-md p-6">
          <ExpenseEditor
            v-if="mode === 'create' || transaction"
            ref="editorRef"
            :mode="mode"
            :transaction="transaction"
            :accounts="accounts"
            :categories="categories"
            :projects="projects"
          />
        </section>

        <section class="flex items-center justify-end gap-2">
          <Button @click="cancel">Abbrechen</Button>
          <Button variant="signal" :disabled="!editorRef?.canSave() || saving" @click="submit">
            {{ saving ? 'Speichert…' : 'Speichern' }}
          </Button>
        </section>
      </template>
    </div>
  </PageShell>
</template>
