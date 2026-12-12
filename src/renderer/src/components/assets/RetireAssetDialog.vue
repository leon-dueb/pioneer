<script setup lang="ts">
// Takes an asset out of the books: sold, scrapped or given away. It can't be undone, so it asks.
import { ref, watch } from 'vue'
import type { Asset } from '../../../../shared/types'
import { useToast } from '../../composables/useToast'
import { todayIso } from '../../lib/dates'
import { errorMessage } from '../../lib/error-message'
import { parseChf } from '../../lib/assets'
import Dialog from '../ui/Dialog.vue'
import Button from '../ui/Button.vue'
import Field from '../ui/Field.vue'
import Input from '../ui/Input.vue'
import DatePicker from '../ui/DatePicker.vue'

const props = defineProps<{
  open: boolean
  asset: Asset | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  retired: [asset: Asset]
}>()

const toast = useToast()

const date = ref('')
const price = ref('')
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    date.value = todayIso()
    price.value = ''
    errors.value = {}
  },
  { immediate: true }
)

async function retire(): Promise<void> {
  const asset = props.asset
  if (!asset || saving.value) return
  const next: Record<string, string> = {}
  if (!date.value) next.date = 'Wähle das Datum, an dem die Anlage weggegangen ist.'
  else if (date.value < asset.purchase_date) {
    next.date = 'Das Datum liegt vor dem Kaufdatum. Wähle ein späteres.'
  }
  const amount = price.value.trim() ? parseChf(price.value) : 0
  if (amount === null) next.price = 'Gib den Erlös als Betrag ein, z.B. 450.00, oder lass es leer.'
  errors.value = next
  if (Object.keys(next).length > 0 || amount === null) return

  saving.value = true
  try {
    const retired = await window.api.assets.sell(asset.id, date.value, amount)
    toast.success(
      amount > 0 ? 'Anlage ausgeschieden, Erlös als Einnahme gebucht.' : 'Anlage ausgeschieden.'
    )
    emit('retired', retired)
    emit('update:open', false)
  } catch (error) {
    errors.value = { submit: errorMessage(error) }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open && !!asset"
    :title="asset ? `${asset.name} ausscheiden` : 'Anlage ausscheiden'"
    description="Verkauft, entsorgt oder verschenkt. Im Jahr des Ausscheidens wird noch ein halbes Jahr abgeschrieben. Lässt sich nicht rückgängig machen."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <form class="flex flex-col gap-4" novalidate @submit.prevent="retire">
        <p v-if="errors.submit" role="alert" class="text-small text-negative">
          {{ errors.submit }}
        </p>
        <Field label="Ausgeschieden am" required :error="errors.date">
          <DatePicker v-model="date" data-autofocus />
        </Field>
        <Field
          label="Verkaufserlös"
          :error="errors.price"
          help="Leer lassen, wenn nichts bezahlt wurde. Ein Erlös wird als Einnahme gebucht, bei teilweise privater Nutzung nur der Geschäftsanteil."
        >
          <Input v-model="price" amount inputmode="decimal" placeholder="0.00" />
        </Field>
        <button type="submit" hidden />
      </form>
    </template>
    <template #footer>
      <Button variant="ghost" @click="emit('update:open', false)">Abbrechen</Button>
      <Button variant="signal" :loading="saving" @click="retire">Anlage ausscheiden</Button>
    </template>
  </Dialog>
</template>
