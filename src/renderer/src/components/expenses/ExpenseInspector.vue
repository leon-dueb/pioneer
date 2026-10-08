<script lang="ts">
import { createSerialQueue } from '../../lib/serial-queue'

// Shared by every inspector instance, so edits to one expense queue up across remounts.
const serialMetadata = createSerialQueue()
</script>

<script setup lang="ts">
// The Ausgaben list's docked detail: amount, the inline status/category/project edits, the facts
// and the receipt. Status changes go through recordPayment/undoPayment and metadata through
// saveExpense, the same calls the editor makes, so is_deductible and the period guards behave
// the same from here.
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  PhArrowSquareOut,
  PhDotsThree,
  PhFolderOpen,
  PhPencilSimple,
  PhTrash
} from '@phosphor-icons/vue'
import type { Category, Project, Transaction } from '../../../../shared/types'
import type { SaveExpenseInput } from '../../../../shared/contracts'
import { useFeedback } from '../../composables/useFeedback'
import { todayIso } from '../../lib/dates'
import { resolveDefaultBusinessAccount } from '../../lib/defaultAccount'
import { getPaymentDisplayStatus } from '../../lib/due-status'
import { formatAmount, formatDate, paymentStatusPill } from '../../lib/formatters'
import { ASSET_CATEGORY_LABEL } from '../../lib/expense-list'
import Button from '../ui/Button.vue'
import DetailPdfPreview from '../ui/DetailPdfPreview.vue'
import Facts, { type Fact } from '../ui/Facts.vue'
import IconButton from '../ui/IconButton.vue'
import InlineSelect, { type InlineSelectOption } from '../ui/InlineSelect.vue'
import Inspector from '../ui/Inspector.vue'
import InspectorSection from '../ui/InspectorSection.vue'
import Menu, { type MenuEntry } from '../ui/Menu.vue'
import StatusPill from '../ui/StatusPill.vue'
import Tag from '../ui/Tag.vue'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  expense: Transaction
  /** Active categories; the expense's own stays selectable when archived. */
  categories: Category[]
  /** All projects, archived ones included, so an archived assignment still has a name. */
  projects: Project[]
}>()

const emit = defineEmits<{
  updated: [expense: Transaction]
  edit: []
  delete: []
  close: []
}>()

const router = useRouter()
const { showError, showMilestone } = useFeedback()

const NO_PROJECT = '__none__'

const pending = ref<'status' | 'category' | 'project' | null>(null)

const isAsset = computed(() => props.expense.type === 'capital_expenditure')
// A legacy row with no payment status counts as paid but has no payment to undo.
const isLegacyPaid = computed(() => props.expense.payment_status === null)
const isPaid = computed(() => isLegacyPaid.value || props.expense.payment_status === 'paid')

const statusPill = computed(() =>
  paymentStatusPill(getPaymentDisplayStatus(props.expense), props.expense.type)
)

const statusOptions: InlineSelectOption[] = [
  { value: 'to_pay', label: 'Zu bezahlen', variant: 'caution' },
  { value: 'paid', label: 'Bezahlt', variant: 'positive' }
]

const categoryOptions = computed<InlineSelectOption[]>(() => {
  const options = props.categories.map((category) => ({
    value: category.name,
    label: category.name
  }))
  const current = props.expense.category_name
  if (current && !options.some((option) => option.value === current)) {
    options.push({ value: current, label: `${current} (archiviert)` })
  }
  return options
})

const projectOptions = computed<InlineSelectOption[]>(() => [
  { value: NO_PROJECT, label: 'Kein Projekt' },
  ...props.projects
    .filter((project) => !project.is_archived || project.id === props.expense.project_id)
    .map((project) => ({ value: project.id, label: project.name }))
])

const amount = computed(() => formatAmount(props.expense.amount))
const businessShare = computed(() => {
  const percent = props.expense.business_use_percent
  if (percent >= 100) return null
  return `${percent} % geschäftlich, CHF ${formatAmount((props.expense.amount * percent) / 100)}`
})

const facts = computed<Fact[]>(() => {
  const expense = props.expense
  const items: Fact[] = [
    { label: 'Belegdatum', value: formatDate(expense.document_date ?? expense.date), numeric: true }
  ]
  if (!isPaid.value || expense.due_date) {
    items.push({
      label: 'Fällig am',
      value: expense.due_date ? formatDate(expense.due_date) : null,
      numeric: true
    })
  }
  if (isPaid.value) {
    items.push({
      label: 'Bezahlt am',
      value: isLegacyPaid.value ? null : formatDate(expense.date),
      numeric: true
    })
    items.push({ label: 'Konto', value: expense.account_name })
  }
  items.push({
    label: 'Geschäftsanteil',
    value: `${expense.business_use_percent} %`,
    numeric: true
  })
  return items
})

async function run(field: NonNullable<typeof pending.value>, task: () => Promise<Transaction>) {
  pending.value = field
  try {
    emit('updated', await task())
  } catch (error) {
    showError(errorMessage(error, 'Speichern fehlgeschlagen.'))
  } finally {
    pending.value = null
  }
}

async function markPaid(): Promise<void> {
  if (isPaid.value) return
  await run('status', async () => {
    const account = await resolveDefaultBusinessAccount()
    const updated = await window.api.transactions.recordPayment(props.expense.id, {
      date: todayIso(),
      account
    })
    showMilestone('Bezahlt. So soll es sein.')
    return updated
  })
}

async function updateStatus(value: string): Promise<void> {
  if (value === 'paid') return markPaid()
  if (props.expense.payment_status !== 'paid') return
  await run('status', () => window.api.transactions.undoPayment(props.expense.id))
}

/** saveExpense's edit path takes the whole row, so everything not changing is carried over.
 * It never touches the payment or due date. The row is read fresh, after any earlier edit to it
 * has landed: the props can still hold the row from before a save that a remount (moving away
 * and back) left in flight, and sending that would undo it. */
function saveMetadata(
  field: 'category' | 'project',
  patch: { category_name?: string; project_id?: string | null }
): Promise<void> {
  const id = props.expense.id
  return run(field, () =>
    serialMetadata(id, async () => {
      const expense = (await window.api.transactions.get(id)) ?? props.expense
      const input: SaveExpenseInput = {
        id,
        document_date: expense.document_date ?? expense.date,
        due_date: null,
        amount: expense.amount,
        description: expense.description ?? '',
        category_name: patch.category_name ?? expense.category_name ?? '',
        business_use_percent: expense.business_use_percent,
        project_id: patch.project_id !== undefined ? patch.project_id : expense.project_id,
        notes: expense.notes,
        payment: null
      }
      return window.api.transactions.saveExpense(input)
    })
  )
}

function updateCategory(value: string): Promise<void> {
  return saveMetadata('category', { category_name: value })
}

function updateProject(value: string): Promise<void> {
  return saveMetadata('project', { project_id: value === NO_PROJECT ? null : value })
}

async function openReceipt(): Promise<void> {
  if (!props.expense.file_path) return
  try {
    await window.api.transactions.openReceiptFile(props.expense.file_path)
  } catch (error) {
    showError(errorMessage(error, 'Der Beleg liess sich nicht öffnen.'))
  }
}

async function revealReceipt(): Promise<void> {
  if (!props.expense.file_path) return
  try {
    await window.api.transactions.openReceipt(props.expense.file_path)
  } catch (error) {
    showError(errorMessage(error, 'Der Beleg liess sich nicht anzeigen.'))
  }
}

const menuItems = computed<MenuEntry[]>(() => {
  const hasReceipt = !!props.expense.file_path
  return [
    ...(isPaid.value
      ? []
      : [
          { label: 'Bearbeiten', icon: PhPencilSimple, shortcut: '↵', onSelect: () => emit('edit') }
        ]),
    { label: 'Beleg öffnen', icon: PhArrowSquareOut, disabled: !hasReceipt, onSelect: openReceipt },
    {
      label: 'Im Finder anzeigen',
      icon: PhFolderOpen,
      disabled: !hasReceipt,
      onSelect: revealReceipt
    },
    { separator: true },
    { label: 'Löschen', icon: PhTrash, shortcut: '⌫', danger: true, onSelect: () => emit('delete') }
  ]
})

const preview = ref<string | null>(null)
const previewLoading = ref(false)

watch(
  () => props.expense.file_path,
  async (filePath) => {
    preview.value = null
    if (!filePath) return
    previewLoading.value = true
    try {
      // The handler returns { error } instead of throwing when the file can't be read.
      const result: { dataUrl?: string } = await window.api.transactions.getReceiptPreview(filePath)
      if (props.expense.file_path === filePath) preview.value = result.dataUrl ?? null
    } catch {
      preview.value = null
    } finally {
      previewLoading.value = false
    }
  },
  { immediate: true }
)
</script>

<template>
  <Inspector :title="expense.description || 'Ohne Beschreibung'" @close="emit('close')">
    <template #primary>
      <Button v-if="!isPaid" :loading="pending === 'status'" @click="markPaid">
        Als bezahlt markieren
      </Button>
      <Button v-else :icon="PhPencilSimple" @click="emit('edit')">Bearbeiten</Button>
    </template>
    <template #actions>
      <Menu :items="menuItems" align="end">
        <template #trigger>
          <IconButton :icon="PhDotsThree" label="Weitere Aktionen" size="sm" />
        </template>
      </Menu>
    </template>

    <InspectorSection>
      <p class="text-figure font-medium text-ink tabular">
        <span class="text-ink-3">CHF</span> {{ amount }}
      </p>
      <p v-if="businessShare" class="mt-1 text-small text-ink-2 tabular">{{ businessShare }}</p>

      <div class="mt-4 flex flex-wrap items-center gap-2">
        <StatusPill v-if="isLegacyPaid" :variant="statusPill.variant">
          {{ statusPill.label }}
        </StatusPill>
        <InlineSelect
          v-else
          :model-value="isPaid ? 'paid' : 'to_pay'"
          :options="statusOptions"
          :display="statusPill"
          :disabled="pending !== null"
          @update:model-value="updateStatus"
        />
        <Tag v-if="isAsset">{{ ASSET_CATEGORY_LABEL }}</Tag>
        <InlineSelect
          v-else
          :model-value="expense.category_name"
          :options="categoryOptions"
          :disabled="pending !== null"
          @update:model-value="updateCategory"
        />
        <InlineSelect
          :model-value="expense.project_id ?? NO_PROJECT"
          :options="projectOptions"
          :disabled="pending !== null"
          @update:model-value="updateProject"
        />
      </div>
    </InspectorSection>

    <InspectorSection>
      <Facts :items="facts" />
    </InspectorSection>

    <InspectorSection v-if="isAsset">
      <div class="flex items-start justify-between gap-3">
        <p class="text-small text-ink-2">
          Als Anlage erfasst. Sie wird abgeschrieben und zählt nicht zusätzlich als Ausgabe.
        </p>
        <Button variant="ghost" size="sm" @click="router.push('/assets')">Zu den Anlagen</Button>
      </div>
    </InspectorSection>

    <InspectorSection v-if="expense.notes" title="Notizen">
      <p class="text-small whitespace-pre-line text-ink-2">{{ expense.notes }}</p>
    </InspectorSection>

    <InspectorSection v-if="expense.file_path">
      <DetailPdfPreview
        :loading="previewLoading"
        :data-url="preview"
        :can-open="true"
        :hide-when-unavailable="false"
        title="Beleg"
        empty-label="Keine Vorschau für diesen Beleg."
        @open="openReceipt"
      />
    </InspectorSection>
  </Inspector>
</template>
