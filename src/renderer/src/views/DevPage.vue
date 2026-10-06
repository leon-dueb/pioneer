<script setup lang="ts">
import { ref } from 'vue'
import {
  PhReceipt as Receipt,
  PhPlus as Plus,
  PhTrash as Trash2,
  PhFloppyDisk as Save
} from '@phosphor-icons/vue'

// Components — updated existing
import Button from '../components/ui/button/Button.vue'
import Input from '../components/ui/input/Input.vue'
import Card from '../components/ui/card/Card.vue'

// New ui components
import InputField from '../components/ui/InputField.vue'
import CustomSelect from '../components/ui/CustomSelect.vue'
import Textarea from '../components/ui/Textarea.vue'
import Badge from '../components/ui/Badge.vue'
import Modal from '../components/ui/Modal.vue'
import DataTable from '../components/ui/DataTable.vue'
import ToastContainer from '../components/ui/ToastContainer.vue'
import Tabs from '../components/ui/Tabs.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import DropZone from '../components/ui/DropZone.vue'
import ThemeToggle from '../components/ui/ThemeToggle.vue'

import { useToast } from '../composables/useToast'

const toast = useToast()

// Local state
const inputVal = ref('')
const selectVal = ref<string | number | null>('')
const textareaVal = ref('')
const activeTab = ref('one')
const modalOpen = ref(false)
const modalSize = ref<'sm' | 'md' | 'lg' | 'xl'>('md')
const dropFile = ref<File | null>(null)
const btnLoading = ref(false)

const typeOptions = [
  { value: 'income', label: 'Einnahme' },
  { value: 'expense', label: 'Ausgabe' }
]

const tabs = [
  { id: 'one', label: '1 Einnahmen' },
  { id: 'two', label: '2 Ausgaben' },
  { id: 'three', label: '3 Abschreibungen' },
  { id: 'four', label: '4 Deaktiviert', disabled: true }
]

const tableColumns = [
  { key: 'date', label: 'Datum', sortable: true },
  { key: 'desc', label: 'Beschreibung' },
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Betrag', align: 'right' as const, sortable: true }
]

const tableData = [
  { date: '2026-03-01', desc: 'Honorar März', status: 'paid', amount: "CHF 3'400.00" },
  { date: '2026-03-05', desc: 'Büromaterial', status: 'pending', amount: 'CHF 89.50' },
  { date: '2026-03-10', desc: 'Software-Abo', status: 'overdue', amount: 'CHF 29.00' },
  { date: '2026-03-15', desc: 'Beratungsleistung', status: 'paid', amount: "CHF 1'800.00" }
]

const statusVariant = (s: string) => {
  if (s === 'paid') return 'success'
  if (s === 'pending') return 'warning'
  if (s === 'overdue') return 'danger'
  return 'neutral'
}
const statusLabel = (s: string) => {
  if (s === 'paid') return 'Bezahlt'
  if (s === 'pending') return 'Ausstehend'
  if (s === 'overdue') return 'Überfällig'
  return s
}

function simulateLoading() {
  btnLoading.value = true
  setTimeout(() => {
    btnLoading.value = false
  }, 2000)
}
</script>

<template>
  <div class="min-h-screen bg-bg p-8 space-y-12">
    <ToastContainer />

    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">Komponentenbibliothek</h1>
        <p class="text-sm text-text-secondary mt-1">Alle UI-Komponenten auf einen Blick — /dev</p>
      </div>
      <ThemeToggle />
    </div>

    <!-- ── 1. Button ───────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">Button</h2>

      <div class="space-y-3">
        <p class="text-xs text-text-muted font-medium uppercase tracking-wide">Variants</p>
        <div class="flex flex-wrap gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
        </div>

        <p class="text-xs text-text-muted font-medium uppercase tracking-wide">Sizes</p>
        <div class="flex flex-wrap items-center gap-3">
          <Button variant="primary" size="sm">Small</Button>
          <Button variant="primary">Medium (default)</Button>
          <Button variant="primary" size="lg">Large</Button>
        </div>

        <p class="text-xs text-text-muted font-medium uppercase tracking-wide">States</p>
        <div class="flex flex-wrap items-center gap-3">
          <Button variant="primary" :loading="btnLoading" @click="simulateLoading">
            {{ btnLoading ? 'Speichern…' : 'Speichern (click me)' }}
          </Button>
          <Button variant="secondary" disabled>Disabled</Button>
          <Button variant="ghost" :iconOnly="true" aria-label="Löschen">
            <Trash2 class="w-4 h-4" />
          </Button>
          <Button variant="primary">
            <Plus class="w-4 h-4" />
            Mit Icon
          </Button>
        </div>
      </div>
    </section>

    <!-- ── 2. Badge ───────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">Badge</h2>
      <div class="flex flex-wrap gap-3">
        <Badge variant="success">Bezahlt</Badge>
        <Badge variant="danger">Überfällig</Badge>
        <Badge variant="warning">Ausstehend</Badge>
        <Badge variant="info">Versendet</Badge>
        <Badge variant="neutral">Entwurf</Badge>
      </div>
    </section>

    <!-- ── 3. Form Controls ────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">
        Formular-Elemente
      </h2>

      <div class="grid grid-cols-2 gap-6 max-w-2xl">
        <InputField label="Beschreibung" required>
          <Input v-model="inputVal" placeholder="Rechnungstext…" />
        </InputField>

        <InputField label="Betrag" error="Betrag muss positiv sein">
          <Input v-model="inputVal" type="number" :error="true" placeholder="0.00" />
        </InputField>

        <InputField label="Typ">
          <CustomSelect v-model="selectVal" :options="typeOptions" placeholder="Bitte wählen…" />
        </InputField>

        <InputField label="Typ (Fehler)" error="Pflichtfeld">
          <CustomSelect
            v-model="selectVal"
            :options="typeOptions"
            :error="true"
            placeholder="Bitte wählen…"
          />
        </InputField>

        <InputField label="Notizen" hint="Optional — max. 500 Zeichen" class="col-span-2">
          <Textarea v-model="textareaVal" placeholder="Zusätzliche Informationen…" />
        </InputField>
      </div>
    </section>

    <!-- ── 4. Card ─────────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">Card</h2>
      <div class="grid grid-cols-3 gap-4 max-w-3xl">
        <Card>
          <p class="text-sm text-text-secondary">Einfache Card ohne Header/Footer</p>
        </Card>

        <Card>
          <template #header>
            <span class="font-semibold text-text-primary">Einnahmen YTD</span>
          </template>
          <p class="text-2xl font-bold text-success">CHF 12'400.00</p>
        </Card>

        <Card>
          <template #header>
            <span class="font-semibold">Mit Footer</span>
          </template>
          <p class="text-sm text-text-secondary">Inhalt der Card.</p>
          <template #footer>
            <Button variant="ghost" size="sm">Abbrechen</Button>
            <Button variant="primary" size="sm">Speichern</Button>
          </template>
        </Card>
      </div>
    </section>

    <!-- ── 5. Tabs ────────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">Tabs</h2>
      <Tabs v-model="activeTab" :tabs="tabs" />
      <p class="text-sm text-text-secondary">
        Aktiver Tab: <strong class="text-text-primary">{{ activeTab }}</strong>
      </p>
    </section>

    <!-- ── 6. DataTable ───────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">DataTable</h2>

      <Card>
        <DataTable
          :columns="tableColumns"
          :data="tableData"
          row-key="desc"
          empty-text="Keine Transaktionen vorhanden"
          @row-click="(row) => toast.info(`Zeile: ${row.desc}`)"
        >
          <template #cell-status="{ row }">
            <Badge :variant="statusVariant(String(row.status))">
              {{ statusLabel(String(row.status)) }}
            </Badge>
          </template>
          <template #cell-amount="{ value }">
            <span class="currency font-mono text-sm">{{ value }}</span>
          </template>
        </DataTable>
      </Card>

      <p class="text-xs text-text-muted">Leere Tabelle:</p>
      <Card>
        <DataTable :columns="tableColumns" :data="[]" empty-text="Keine Transaktionen vorhanden" />
      </Card>

      <p class="text-xs text-text-muted">Loading-Zustand:</p>
      <Card>
        <DataTable :columns="tableColumns" :data="[]" :loading="true" />
      </Card>
    </section>

    <!-- ── 7. Toast ───────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">
        Toast / Benachrichtigungen
      </h2>
      <div class="flex flex-wrap gap-3">
        <Button variant="secondary" @click="toast.success('Transaktion gespeichert.')">
          Success Toast
        </Button>
        <Button
          variant="secondary"
          @click="toast.error('Fehler beim Speichern. Bitte erneut versuchen.')"
        >
          Error Toast
        </Button>
        <Button variant="secondary" @click="toast.warning('Jahrgang noch nicht abgeschlossen.')">
          Warning Toast
        </Button>
        <Button variant="secondary" @click="toast.info('PDF wird generiert…')"> Info Toast </Button>
      </div>
    </section>

    <!-- ── 8. EmptyState ──────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">
        EmptyState
      </h2>
      <Card>
        <EmptyState
          :icon="Receipt"
          title="Keine Transaktionen"
          description="Erstelle deine erste Transaktion für dieses Jahr."
        >
          <Button variant="primary">
            <Plus class="w-4 h-4" />
            Transaktion erfassen
          </Button>
        </EmptyState>
      </Card>
    </section>

    <!-- ── 9. DropZone ────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">DropZone</h2>
      <div class="max-w-sm space-y-3">
        <InputField label="Beleg anhängen">
          <DropZone v-model="dropFile" accept=".pdf,.jpg,.png" />
        </InputField>
        <p v-if="dropFile" class="text-xs text-text-muted">Gewählt: {{ dropFile.name }}</p>
      </div>
    </section>

    <!-- ── 10. Modal ──────────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">
        Modal / Dialog
      </h2>
      <div class="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          size="sm"
          @click="
            () => {
              modalSize = 'sm'
              modalOpen = true
            }
          "
          >sm (480px)</Button
        >
        <Button
          variant="secondary"
          size="sm"
          @click="
            () => {
              modalSize = 'md'
              modalOpen = true
            }
          "
          >md (640px)</Button
        >
        <Button
          variant="secondary"
          size="sm"
          @click="
            () => {
              modalSize = 'lg'
              modalOpen = true
            }
          "
          >lg (800px)</Button
        >
        <Button
          variant="secondary"
          size="sm"
          @click="
            () => {
              modalSize = 'xl'
              modalOpen = true
            }
          "
          >xl (960px)</Button
        >
      </div>

      <Modal
        :open="modalOpen"
        :size="modalSize"
        title="Transaktion erfassen"
        @close="modalOpen = false"
      >
        <template #body>
          <div class="space-y-4">
            <InputField label="Beschreibung" required>
              <Input placeholder="Rechnungstext…" />
            </InputField>
            <div class="grid grid-cols-2 gap-4">
              <InputField label="Betrag">
                <Input type="number" placeholder="0.00" />
              </InputField>
              <InputField label="Typ">
                <CustomSelect :model-value="null" :options="typeOptions" placeholder="Wählen…" />
              </InputField>
            </div>
            <InputField label="Notizen">
              <Textarea placeholder="Optional…" />
            </InputField>
            <InputField label="Beleg">
              <DropZone accept=".pdf,.jpg,.png" />
            </InputField>
          </div>
        </template>
        <template #footer>
          <Button variant="ghost" @click="modalOpen = false">Abbrechen</Button>
          <Button
            variant="primary"
            @click="
              () => {
                modalOpen = false
                toast.success('Gespeichert!')
              }
            "
          >
            <Save class="w-4 h-4" />
            Speichern
          </Button>
        </template>
      </Modal>
    </section>

    <!-- ── 11. ThemeToggle ────────────────────────────────────── -->
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-text-primary border-b border-border pb-2">
        ThemeToggle
      </h2>
      <div class="flex items-center gap-3">
        <ThemeToggle />
        <span class="text-sm text-text-secondary"
          >Sun/Moon Toggle — persistiert in localStorage</span
        >
      </div>
    </section>

    <!-- Spacer -->
    <div class="h-16" />
  </div>
</template>
