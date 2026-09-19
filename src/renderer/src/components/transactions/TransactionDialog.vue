<script setup lang="ts">
// Task 10 (Pioneer refinement): this journal-edit dialog (opened only from Transactions.vue's
// "Alle Buchungen" list, always with an existing row — see openEditDialog) used to carry its own
// full expense form, including a second copy of the OCR/receipt/category-suggestion logic that
// also lived in the old ExpenseTransactionWizardPage.vue, and a raw payment_status button group
// that saved through the generic transactions:update — which throws for the transition INTO
// 'paid' (the main process only allows that through transactions.recordPayment) and, more
// importantly, never re-snapshots is_deductible on a category change and doesn't guard a legacy
// null-status row from being silently "un-paid" the way ExpenseEditor.vue does.
//
// The expense/capital_expenditure tabs are now a hand-off panel to the shared expense editor
// page instead of a duplicate form: every expense/capital_expenditure edit — from the journal or
// anywhere else — now goes through the exact same ExpenseEditor.vue / saveExpense /
// recordPayment / undoPayment calls. Income and private deposit/withdrawal editing (outside this
// task's scope) are unchanged below.
import { ref, watch, computed } from 'vue'
import { useRouter } from 'vue-router'
import type { Settings, Category, Project, Transaction } from '../../../../shared/types'
import Input from '../ui/input/Input.vue'
import Button from '../ui/button/Button.vue'
import Modal from '../ui/Modal.vue'
import InputField from '../ui/InputField.vue'
import CustomSelect from '../ui/CustomSelect.vue'
import Textarea from '../ui/Textarea.vue'

const TYPE_META = [
  {
    value: 'expense' as const,
    label: 'Ausgabe',
    description: 'Betriebliche Kosten wie Miete, Software, Lizenzen — steuerlich abziehbar.'
  },
  {
    value: 'income' as const,
    label: 'Einnahme',
    description: 'Zahlungseingang für eine erbrachte Leistung oder Rechnung.'
  },
  {
    value: 'capital_expenditure' as const,
    label: 'Investition',
    description:
      "Anschaffung über CHF 1'000 (Laptop, Gerät) — wird über mehrere Jahre abgeschrieben, nicht sofort abgezogen."
  },
  {
    value: 'private_einlage' as const,
    label: 'Privateinlage',
    description:
      'Eigenes Geld ins Geschäft einlegen — z.B. Startkapital oder Überbrückung. Steuerlich neutral.'
  },
  {
    value: 'private_entnahme' as const,
    label: 'Privatentnahme',
    description:
      'Geld aus dem Geschäft entnehmen — z.B. als Lohn oder Auszahlung. Steuerlich neutral.'
  }
]

const props = defineProps<{
  transaction: Partial<Transaction> | null
  accounts: Settings['accounts']
  categories: Category[]
  projects: Project[]
  activeYear: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', transactionParams: any): void
}>()

const router = useRouter()

const form = ref<Partial<Transaction>>({})

const categoryOptions = computed(() =>
  props.categories.map((cat) => ({ value: cat.name, label: cat.name }))
)

const categoryOptionsWithNone = computed(() => [
  { value: null, label: 'Keine Kategorie' },
  ...categoryOptions.value
])

// Archived projects stay listed while they're the one already assigned, so
// editing an old booking never silently drops its project.
const projectOptions = computed(() => [
  { value: null, label: 'Kein Projekt' },
  ...props.projects
    .filter((p) => !p.is_archived || p.id === form.value.project_id)
    .map((p) => ({ value: p.id, label: p.name }))
])

// CustomSelect emits the widened `string | number | null`; narrow back to the
// shapes Partial<Transaction> actually declares.
//
// Note the templates bind `form.category_name || null`, not `?? null`: the form
// initialises category_name to '', and '' must map onto the { value: null }
// "Keine Kategorie" option. `??` would pass '' straight through, matching no
// option and falling back to the generic placeholder.
const setCategory = (value: string | number | null) => {
  form.value.category_name = value === null ? null : String(value)
}

const setProject = (value: string | number | null) => {
  // Project.id is a string; '' (the old native-select "none" value) means null.
  form.value.project_id = value === null || value === '' ? null : String(value)
}

const setAccount = (type: 'business' | 'private') => {
  if (type === 'business') {
    const biz =
      props.accounts.find((a) => a.type === 'business' && a.is_default) ||
      props.accounts.find((a) => a.type === 'business')
    form.value.account_name = biz?.name || 'Geschäftskonto'
    form.value.account_type = 'business'
  } else {
    form.value.account_name = 'Privatkonto'
    form.value.account_type = 'private'
  }
}

const currentTypeMeta = computed(
  () => TYPE_META.find((t) => t.value === form.value.type) ?? TYPE_META[0]
)

const isEditing = computed(() => !!props.transaction?.id)
const isExpenseLike = computed(
  () => form.value.type === 'expense' || form.value.type === 'capital_expenditure'
)

// The hand-off target: the current row's own id when it already is an expense/capital_expenditure
// (the overwhelming common case — this dialog only ever opens on an existing row). Switching the
// type tab away to 'Ausgabe'/'Investition' on a row that started as something else (income,
// private) has no in-place equivalent — saveExpense's edit path never flips type — so that edge
// case hands off to a fresh /expenses/new entry instead of pretending to edit this row.
const handOffPath = computed(() => {
  const original = props.transaction
  if (original?.id && (original.type === 'expense' || original.type === 'capital_expenditure')) {
    return `/expenses/${original.id}/edit`
  }
  return '/expenses/new'
})

const isReclassifying = computed(
  () =>
    isExpenseLike.value && props.transaction?.type !== form.value.type && !!props.transaction?.id
)

const openInExpenseEditor = () => {
  router.push(handOffPath.value)
  emit('close')
}

watch(
  () => props.transaction,
  (newVal) => {
    if (newVal) {
      form.value = { ...newVal }
    } else {
      form.value = {
        type: 'expense',
        date: new Date().toISOString().split('T')[0],
        amount: 0,
        business_use_percent: 100,
        is_deductible: 1,
        account_name: props.accounts.find((a) => a.is_default)?.name || '',
        account_type: props.accounts.find((a) => a.is_default)?.type || 'business',
        category_name: '',
        project_id: null,
        description: '',
        notes: '',
        file_path: null,
        payment_status: 'to_pay'
      }
    }
  },
  { immediate: true }
)

const setType = (type: string) => {
  form.value.type = type as Transaction['type']
  if (type !== 'expense') {
    form.value.business_use_percent = 100
  }
  if (type !== 'expense' && type !== 'income') {
    form.value.category_name = null
    form.value.is_deductible = 1
  }
  // Private types always use the business account
  if (type === 'private_einlage' || type === 'private_entnahme') {
    setAccount('business')
  }
}

const canSave = computed(() => {
  const amount = Number(form.value.amount)
  if (!amount || amount <= 0) return false
  if (form.value.type === 'income') {
    return !!form.value.description?.trim()
  }
  return true // expense/capital_expenditure save through the hand-off panel, not this button;
  // private types only require amount
})

watch(
  () => form.value.account_name,
  (newAccount) => {
    const account = props.accounts.find((a) => a.name === newAccount)
    if (account) {
      form.value.account_type = account.type
    }
  }
)

watch(
  () => form.value.category_name,
  (newCat) => {
    if (newCat) {
      const cat = props.categories.find((c) => c.name === newCat)
      form.value.is_deductible = cat?.is_deductible ? 1 : 0
    }
  }
)

const save = async () => {
  const params: any = { ...form.value }

  if (form.value.type !== 'expense') {
    params.business_use_percent = 100
  }
  if (form.value.type !== 'expense' && form.value.type !== 'income') {
    params.category_name = null
    params.is_deductible = 1
  }
  if (form.value.type !== 'expense' && form.value.type !== 'capital_expenditure') {
    params.payment_status = null
  }

  if (params.project_id === '') {
    params.project_id = null
  }

  params.amount = Number(params.amount)
  params.business_use_percent = Number(params.business_use_percent)

  emit('save', params)
}
</script>

<template>
  <Modal
    :open="true"
    :title="isEditing ? 'Buchung bearbeiten' : 'Buchung erfassen'"
    size="lg"
    @close="emit('close')"
  >
    <template #body>
      <!-- Type tabs — full bleed across modal body -->
      <div class="-mx-6 -mt-5 mb-5 border-b border-border overflow-x-auto">
        <div class="flex">
          <button
            v-for="tab in TYPE_META"
            :key="tab.value"
            type="button"
            @click="setType(tab.value)"
            class="flex-shrink-0 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap"
            :class="
              form.type === tab.value
                ? 'border-accent text-accent'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            "
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <!-- Type description -->
      <p
        class="mb-5 text-sm text-text-secondary bg-bg-surface border border-border-subtle rounded-lg px-3.5 py-2.5 leading-relaxed"
      >
        {{ currentTypeMeta.description }}
      </p>

      <!-- ===== EXPENSE / CAPITAL EXPENDITURE hand-off ===== -->
      <div v-if="isExpenseLike" class="max-w-md mx-auto space-y-4 py-4 text-center">
        <p class="text-sm text-text-secondary leading-relaxed">
          Ausgaben und Investitionen werden im dafür vorgesehenen Editor bearbeitet — mit Beleg,
          OCR, Geschäftsanteil und Zahlungsstatus an einem Ort.
        </p>
        <p v-if="isReclassifying" class="text-xs text-warning leading-relaxed">
          Diese Buchung ist aktuell keine Ausgabe/Investition. Der Editor öffnet eine neue
          Ausgabenerfassung — die hier eingegebenen Daten für „{{ currentTypeMeta.label }}" werden
          nicht übernommen.
        </p>
        <Button variant="primary" type="button" @click="openInExpenseEditor">
          Im Ausgaben-Editor öffnen
        </Button>
      </div>

      <!-- ===== INCOME form ===== -->
      <div v-else-if="form.type === 'income'" class="grid grid-cols-2 gap-6">
        <!-- Left column -->
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <InputField label="Datum">
              <Input type="date" v-model="form.date" data-autofocus class="w-full" />
            </InputField>
            <InputField label="Betrag (CHF)">
              <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
            </InputField>
          </div>

          <InputField label="Kategorie (optional)">
            <CustomSelect
              :model-value="form.category_name || null"
              :options="categoryOptionsWithNone"
              searchable
              @update:model-value="setCategory"
            />
          </InputField>

          <InputField label="Konto">
            <div class="flex rounded-lg border border-border overflow-hidden h-9">
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors"
                :class="
                  form.account_type === 'business'
                    ? 'bg-accent text-accent-ink'
                    : 'bg-bg-surface text-text-secondary hover:text-text-primary'
                "
                @click="setAccount('business')"
              >
                Geschäft
              </button>
              <button
                type="button"
                class="flex-1 text-sm font-medium transition-colors border-l border-border"
                :class="
                  form.account_type === 'private'
                    ? 'bg-accent text-accent-ink'
                    : 'bg-bg-surface text-text-secondary hover:text-text-primary'
                "
                @click="setAccount('private')"
              >
                Privat
              </button>
            </div>
          </InputField>

          <InputField label="Projekt (optional)">
            <CustomSelect
              :model-value="form.project_id || null"
              :options="projectOptions"
              @update:model-value="setProject"
            />
          </InputField>
        </div>

        <!-- Right column -->
        <div class="space-y-4">
          <InputField label="Beschreibung">
            <Input
              type="text"
              v-model="form.description"
              placeholder="Beschreibung der Einnahme"
              class="w-full"
            />
          </InputField>
          <InputField label="Notizen (optional)">
            <Textarea v-model="form.notes" rows="4" placeholder="Zusätzliche Infos…" />
          </InputField>
        </div>
      </div>

      <!-- ===== PRIVATE EINLAGE / ENTNAHME form ===== -->
      <div v-else class="max-w-sm mx-auto space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <InputField label="Datum">
            <Input type="date" v-model="form.date" data-autofocus class="w-full" />
          </InputField>
          <InputField label="Betrag (CHF)">
            <Input type="number" step="0.05" min="0" v-model="form.amount" class="w-full" />
          </InputField>
        </div>

        <div
          class="rounded-md border border-border-subtle bg-bg px-3.5 py-3 text-sm text-text-secondary leading-relaxed"
        >
          {{
            form.type === 'private_einlage'
              ? 'Dein eigenes Geld fliesst auf das Geschäftskonto ein.'
              : 'Das Geld wird vom Geschäftskonto entnommen und geht zu dir privat.'
          }}
        </div>

        <InputField label="Notizen (optional)">
          <Textarea v-model="form.notes" rows="3" placeholder="Zweck oder Anmerkung…" />
        </InputField>
      </div>
    </template>

    <template #footer>
      <Button
        v-if="isEditing"
        variant="danger"
        size="sm"
        type="button"
        @click="emit('save', { action: 'delete', id: props.transaction!.id })"
      >
        Löschen
      </Button>
      <div v-else class="flex-1" />
      <Button variant="ghost" type="button" @click="emit('close')">Abbrechen</Button>
      <Button
        v-if="!isExpenseLike"
        variant="primary"
        type="button"
        @click="save"
        :disabled="!canSave"
      >
        Buchung speichern
      </Button>
    </template>
  </Modal>
</template>
