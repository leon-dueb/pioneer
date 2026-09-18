<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useFeedback } from '../../composables/useFeedback'
import { useDialog } from '../../composables/useDialog'
import { formatCurrency } from '../../lib/formatters'
import type { Settings } from '../../../../shared/types'
import type { TransactionCreateInput } from '../../../../shared/contracts'
import PageHeader from '../../components/PageHeader.vue'
import Button from '../../components/ui/button/Button.vue'
import WizardProgressStepper from '../../components/ui/WizardProgressStepper.vue'

type SourceType = 'transactions' | 'invoices' | 'expenses' | 'dashboard'
type PrivateDirection = 'einlage' | 'entnahme'

const route = useRoute()
const router = useRouter()
const { showError, showSuccess } = useFeedback()
const dialog = useDialog()

const stepIndex = ref(0)
const maxReachable = ref(0)
const saving = ref(false)
const accounts = ref<Settings['accounts']>([])

const steps = [
  { id: 'direction', label: 'Richtung' },
  { id: 'details', label: 'Details' },
  { id: 'review', label: 'Überprüfung' },
]

const form = reactive({
  direction: 'einlage' as PrivateDirection,
  date: new Date().toISOString().split('T')[0],
  amount: null as number | null,
  account_name: '',
  notes: '',
})

const source = computed<SourceType>(() => {
  const querySource = route.query.source
  if (querySource === 'invoices') return 'invoices'
  if (querySource === 'expenses') return 'expenses'
  if (querySource === 'dashboard') return 'dashboard'
  return 'transactions'
})

const backTarget = computed(() => {
  if (source.value === 'invoices') return '/invoices'
  if (source.value === 'expenses') return '/expenses'
  if (source.value === 'dashboard') return '/dashboard'
  return '/transactions'
})

const canContinue = computed(() => {
  if (stepIndex.value === 0) return !!form.direction
  if (stepIndex.value === 1) return !!form.date && !!form.account_name && Number(form.amount) > 0
  return true
})

const hasUnsavedChanges = computed(() => {
  return (
    stepIndex.value > 0 ||
    Number(form.amount || 0) > 0 ||
    form.notes.trim().length > 0
  )
})

const typeLabel = computed(() => (form.direction === 'einlage' ? 'Privateinlage' : 'Privatentnahme'))

const initialize = async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  const defaultBusiness = accounts.value.find((item) => item.type === 'business' && item.is_default)
    || accounts.value.find((item) => item.type === 'business')
    || accounts.value[0]

  form.account_name = defaultBusiness?.name || ''
}

const goNext = () => {
  if (!canContinue.value) {
    showError('Bitte vervollständige die Pflichtfelder.')
    return
  }
  if (stepIndex.value < steps.length - 1) {
    stepIndex.value += 1
    maxReachable.value = Math.max(maxReachable.value, stepIndex.value)
  }
}

const goBack = () => {
  if (stepIndex.value > 0) {
    stepIndex.value -= 1
    return
  }
  router.push(backTarget.value)
}

const save = async () => {
  if (!canContinue.value || saving.value) return

  const selectedAccount = accounts.value.find((item) => item.name === form.account_name)

  const payload: TransactionCreateInput = {
    date: form.date,
    amount: Number(form.amount),
    type: form.direction === 'einlage' ? 'private_einlage' : 'private_entnahme',
    business_use_percent: 100,
    category_name: null,
    is_deductible: 1,
    account_name: form.account_name || null,
    account_type: selectedAccount?.type || 'business',
    invoice_id: null,
    project_id: null,
    description: typeLabel.value,
    notes: form.notes.trim() || null,
    file_path: null,
    ocr_raw: null,
    payment_status: null,
  }

  try {
    saving.value = true
    await window.api.transactions.create(payload)
    showSuccess('Private Buchung gespeichert.')
    await router.push(backTarget.value)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    showError(`Buchung konnte nicht gespeichert werden: ${message}`)
  } finally {
    saving.value = false
  }
}

initialize()

onBeforeRouteLeave(async () => {
  if (!hasUnsavedChanges.value || saving.value) return true
  return await dialog.confirm({
    title: 'Ungespeicherte Änderungen',
    message: 'Du hast ungespeicherte Änderungen. Möchtest du die Seite wirklich verlassen?',
    confirmText: 'Verlassen',
    cancelText: 'Bleiben',
    variant: 'danger',
  })
})
</script>

<template>
  <div class="h-full flex flex-col p-8 max-w-6xl mx-auto space-y-6 overflow-y-auto">
    <PageHeader
      title="Private Buchung"
      subtitle="Geführter 3-Schritte-Ablauf für Privateinlage oder Privatentnahme."
    >
      <template #actions>
        <Button variant="secondary" @click="goBack">Zurück</Button>
      </template>
    </PageHeader>

    <section class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6">
      <WizardProgressStepper
        :steps="steps"
        :current-index="stepIndex"
        :max-reachable-index="maxReachable"
        @go-to="(index) => { if (index <= maxReachable) stepIndex = index }"
      />
    </section>

    <section v-if="stepIndex === 0" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-3">
      <h2 class="text-lg font-semibold text-text-primary">Schritt 1: Richtung wählen</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          class="text-left rounded-lg border px-4 py-3 transition-colors"
          :class="form.direction === 'einlage' ? 'border-accent bg-accent-bg' : 'border-border-subtle hover:border-border'"
          @click="form.direction = 'einlage'"
        >
          <p class="text-sm font-semibold text-text-primary">Privateinlage</p>
          <p class="text-xs text-text-secondary mt-1">Du legst privates Geld ins Geschäft ein.</p>
        </button>
        <button
          type="button"
          class="text-left rounded-lg border px-4 py-3 transition-colors"
          :class="form.direction === 'entnahme' ? 'border-accent bg-accent-bg' : 'border-border-subtle hover:border-border'"
          @click="form.direction = 'entnahme'"
        >
          <p class="text-sm font-semibold text-text-primary">Privatentnahme</p>
          <p class="text-xs text-text-secondary mt-1">Du entnimmst Geld aus dem Geschäft privat.</p>
        </button>
      </div>
    </section>

    <section v-else-if="stepIndex === 1" class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
      <h2 class="text-lg font-semibold text-text-primary">Schritt 2: Details</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label class="space-y-1.5">
          <span class="text-sm text-text-secondary">Datum</span>
          <input
            v-model="form.date"
            type="date"
            class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
          >
        </label>

        <label class="space-y-1.5">
          <span class="text-sm text-text-secondary">Betrag (CHF)</span>
          <input
            v-model.number="form.amount"
            type="number"
            min="0.01"
            step="0.05"
            class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            placeholder="0.00"
          >
        </label>
      </div>

      <label class="space-y-1.5 block">
        <span class="text-sm text-text-secondary">Konto</span>
        <select
          v-model="form.account_name"
          class="w-full h-10 rounded-lg border border-border-subtle bg-bg px-3 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
        >
          <option value="">Konto wählen</option>
          <option v-for="account in accounts" :key="account.name" :value="account.name">{{ account.name }}</option>
        </select>
      </label>

      <label class="space-y-1.5 block">
        <span class="text-sm text-text-secondary">Notiz (optional)</span>
        <textarea
          v-model="form.notes"
          rows="3"
          class="w-full rounded-lg border border-border-subtle bg-bg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
          placeholder="Zusätzliche Hinweise"
        />
      </label>
    </section>

    <section v-else class="bg-bg-surface border border-border-subtle ui-card rounded-lg p-6 space-y-4">
      <h2 class="text-lg font-semibold text-text-primary">Schritt 3: Überprüfung</h2>
      <dl class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <div class="rounded-lg border border-border-subtle bg-bg p-3">
          <dt class="text-text-muted">Typ</dt>
          <dd class="mt-1 font-medium text-text-primary">{{ typeLabel }}</dd>
        </div>
        <div class="rounded-lg border border-border-subtle bg-bg p-3">
          <dt class="text-text-muted">Datum</dt>
          <dd class="mt-1 font-medium text-text-primary">{{ form.date }}</dd>
        </div>
        <div class="rounded-lg border border-border-subtle bg-bg p-3">
          <dt class="text-text-muted">Betrag</dt>
          <dd class="mt-1 font-medium text-text-primary">{{ formatCurrency(Number(form.amount || 0)) }}</dd>
        </div>
        <div class="rounded-lg border border-border-subtle bg-bg p-3">
          <dt class="text-text-muted">Konto</dt>
          <dd class="mt-1 font-medium text-text-primary">{{ form.account_name || '—' }}</dd>
        </div>
        <div class="rounded-lg border border-border-subtle bg-bg p-3 md:col-span-2">
          <dt class="text-text-muted">Notiz</dt>
          <dd class="mt-1 font-medium text-text-primary">{{ form.notes || '—' }}</dd>
        </div>
      </dl>
    </section>

    <section class="flex items-center justify-between gap-3">
      <Button variant="secondary" @click="goBack">Zurück</Button>
      <div class="flex items-center gap-2">
        <Button variant="secondary" @click="router.push(backTarget)">Abbrechen</Button>
        <Button v-if="stepIndex < steps.length - 1" :disabled="!canContinue" @click="goNext">Weiter</Button>
        <Button v-else :disabled="saving" @click="save">{{ saving ? 'Speichert…' : 'Speichern' }}</Button>
      </div>
    </section>
  </div>
</template>
