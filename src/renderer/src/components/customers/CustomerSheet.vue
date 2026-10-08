<script setup lang="ts">
// Create or edit a customer in a right-hand sheet. Saves itself and hands back the saved record.
import { computed, ref, watch } from 'vue'
import Button from '../ui/Button.vue'
import Sheet from '../ui/Sheet.vue'
import CustomerForm from './CustomerForm.vue'
import { useToast } from '../../composables/useToast'
import {
  customerDraftFrom,
  customerPayload,
  emptyCustomerDraft,
  validateCustomerDraft,
  type CustomerDraft,
  type CustomerErrors
} from '../../lib/customer-form'
import type { Customer } from '../../../../shared/types'

const props = withDefaults(
  defineProps<{
    /** The customer to edit; null creates a new one. */
    customer?: Customer | null
  }>(),
  { customer: null }
)

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: [customer: Customer]
}>()

const toast = useToast()
const draft = ref<CustomerDraft>(emptyCustomerDraft())
const errors = ref<CustomerErrors>({})
const saving = ref(false)

const isEdit = computed(() => props.customer !== null)

// The draft as the sheet opened with it; closing a changed draft asks first.
const baseline = ref<string | null>(null)
const dirty = computed(
  () => baseline.value !== null && JSON.stringify(draft.value) !== baseline.value
)

// A fresh form each time the sheet opens.
watch(open, (isOpen) => {
  if (!isOpen) return
  draft.value = props.customer ? customerDraftFrom(props.customer) : emptyCustomerDraft()
  errors.value = {}
  baseline.value = JSON.stringify(draft.value)
})

// Once the user tried to save, the messages follow their corrections.
watch(
  draft,
  (value) => {
    if (Object.keys(errors.value).length > 0) errors.value = validateCustomerDraft(value)
  },
  { deep: true }
)

function message(error: unknown): string {
  // IPC errors arrive as "Error invoking remote method 'x': Error: <reason>".
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
}

async function save(): Promise<void> {
  if (saving.value) return
  errors.value = validateCustomerDraft(draft.value)
  if (Object.keys(errors.value).length > 0) return

  saving.value = true
  try {
    const payload = customerPayload(draft.value)
    let saved: Customer
    if (props.customer) {
      await window.api.customers.update(props.customer.id, payload)
      saved = { ...props.customer, ...payload }
    } else {
      saved = await window.api.customers.create({ ...payload, is_active: 1 })
    }
    toast.success(isEdit.value ? 'Kunde gespeichert.' : 'Kunde angelegt.')
    emit('saved', saved)
    open.value = false
  } catch (error) {
    toast.error(`Kunde konnte nicht gespeichert werden: ${message(error)}`)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Sheet
    v-model:open="open"
    :dirty="dirty"
    :title="isEdit ? 'Kunde bearbeiten' : 'Neuer Kunde'"
    description="Name und Adresse erscheinen so auf deinen Rechnungen."
  >
    <form id="customer-sheet-form" novalidate @submit.prevent="save">
      <CustomerForm v-model="draft" :errors="errors" />
    </form>
    <template #footer>
      <Button variant="ghost" @click="open = false">Abbrechen</Button>
      <Button variant="signal" type="submit" form="customer-sheet-form" :loading="saving">
        {{ isEdit ? 'Speichern' : 'Kunde anlegen' }}
      </Button>
    </template>
  </Sheet>
</template>
