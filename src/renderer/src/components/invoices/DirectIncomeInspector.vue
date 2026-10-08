<script setup lang="ts">
// The Einnahmen inspector for income without an invoice (DirectIncomePage.vue). It is received by
// definition, so the only action worth a button is opening its receipt.
import { computed, ref } from 'vue'
import { PhDotsThree, PhPencilSimple, PhTrash } from '@phosphor-icons/vue'
import type { Transaction } from '../../../../shared/types'
import { formatAmount, formatDate } from '../../lib/formatters'
import type { IncomeRow } from '../../lib/income-list'
import { useFeedback } from '../../composables/useFeedback'
import Inspector from '../ui/Inspector.vue'
import InspectorSection from '../ui/InspectorSection.vue'
import Facts, { type Fact } from '../ui/Facts.vue'
import Menu, { type MenuEntry } from '../ui/Menu.vue'
import IconButton from '../ui/IconButton.vue'
import Button from '../ui/Button.vue'
import StatusPill from '../ui/StatusPill.vue'
import { errorMessage } from '../../lib/error-message'

const props = defineProps<{
  row: IncomeRow & { transaction: Transaction }
}>()

const emit = defineEmits<{
  close: []
  edit: []
  delete: []
}>()

const { showError } = useFeedback()
const menuOpen = ref(false)

const transaction = computed(() => props.row.transaction)

const facts = computed<Fact[]>(() => [
  { label: 'Datum', value: formatDate(transaction.value.date), numeric: true },
  { label: 'Konto', value: transaction.value.account_name },
  { label: 'Beleg', value: transaction.value.file_path?.split('/').pop() ?? null }
])

const menuItems = computed<MenuEntry[]>(() => [
  { label: 'Bearbeiten', icon: PhPencilSimple, onSelect: () => emit('edit') },
  { separator: true },
  { label: 'Löschen', icon: PhTrash, danger: true, shortcut: '⌫', onSelect: () => emit('delete') }
])

async function openReceipt(): Promise<void> {
  const path = transaction.value.file_path
  if (!path) return
  try {
    await window.api.transactions.openReceipt(path)
  } catch (error) {
    showError(`Beleg konnte nicht geöffnet werden: ${errorMessage(error)}`)
  }
}
</script>

<template>
  <Inspector :title="row.description || 'Einnahme'" @close="emit('close')">
    <template #title>
      <span class="block truncate">{{ row.description || 'Einnahme' }}</span>
      <span class="block text-label font-normal text-ink-2">Direkte Einnahme</span>
    </template>

    <template #primary>
      <Button v-if="transaction.file_path" @click="openReceipt">Beleg öffnen</Button>
    </template>

    <template #actions>
      <Menu v-model:open="menuOpen" :items="menuItems" align="end">
        <template #trigger>
          <IconButton :icon="PhDotsThree" label="Weitere Aktionen" size="sm" />
        </template>
      </Menu>
    </template>

    <InspectorSection>
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-figure font-medium text-ink tabular">
          <span class="text-heading font-normal text-ink-3">CHF</span>
          {{ formatAmount(transaction.amount) }}
        </p>
        <StatusPill variant="positive">Bezahlt</StatusPill>
      </div>
    </InspectorSection>

    <InspectorSection>
      <Facts :items="facts" />
    </InspectorSection>

    <InspectorSection v-if="transaction.notes" title="Notizen">
      <p class="text-small whitespace-pre-line text-ink-2">{{ transaction.notes }}</p>
    </InspectorSection>
  </Inspector>
</template>
