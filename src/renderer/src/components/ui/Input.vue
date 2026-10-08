<script setup lang="ts">
import { computed, nextTick, ref, useAttrs } from 'vue'
import { formatAmount } from '../../lib/formatters'
import { useField } from './field'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  modelValue?: string | number | null
  error?: boolean
  /** Right-aligned, tabular, with a CHF prefix inside the field. Shows 12’480.50 once you leave
   * it; emits a plain number string ("12480.5") or '' while you type. */
  amount?: boolean
  /** For IBANs, references and other identifiers. */
  mono?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const attrs = useAttrs()
const field = useField()
const fieldId = field?.claimId()

const invalid = computed(() => props.error || !!field?.invalid.value)

// With the CHF prefix the input sits in a wrapper, which then takes the layout classes. An amount
// is a text field (a number field can't show 12’480.50), so number-only attributes are dropped.
const wrapperAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  if (!props.amount) return attrs
  const {
    class: _class,
    style: _style,
    type: _type,
    min: _min,
    max: _max,
    step: _step,
    ...rest
  } = attrs
  return { inputmode: 'decimal', ...rest }
})

const inputClasses = computed(() => [
  'h-control w-full min-w-0 rounded-sm border bg-surface px-3 text-body text-ink transition-colors duration-hover ease-out disabled:cursor-not-allowed disabled:opacity-45',
  invalid.value ? 'border-negative' : 'border-line-control',
  props.amount && 'pl-12 text-right tabular',
  props.mono && 'font-mono'
])

// ─── Amount ───────────────────────────────────────────────────────

/** Drops separators and reads a comma or the typographic minus as their plain forms. */
function normalise(text: string): string {
  return text
    .replace(/[’'\s]/g, '')
    .replace('−', '-')
    .replace(',', '.')
}

function toAmount(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null
  const amount = typeof value === 'number' ? value : Number(normalise(value))
  return Number.isFinite(amount) ? amount : null
}

const focused = ref(false)
/** What the user is typing; shown unformatted while the field has focus. */
const draft = ref('')
/** Typed into since it got focus: only then does leaving it snap. */
const edited = ref(false)
const snapping = ref(false)

const amountText = computed(() => {
  if (focused.value) return draft.value
  const amount = toAmount(props.modelValue)
  return amount === null ? String(props.modelValue ?? '') : formatAmount(amount)
})

function onAmountFocus(): void {
  draft.value = normalise(amountText.value)
  edited.value = false
  focused.value = true
}

function onAmountInput(event: Event): void {
  const input = event.target as HTMLInputElement
  // Only what can be part of an amount gets in.
  const kept = input.value.replace(/[^\d.,’'\s\-−]/g, '')
  if (kept !== input.value) input.value = kept
  draft.value = kept
  edited.value = true
  // Like a number field: a plain number string, or '' while it isn't one yet ("-", ".").
  const amount = toAmount(kept)
  emit('update:modelValue', amount === null ? '' : normalise(kept))
}

async function onAmountBlur(): Promise<void> {
  const typed = draft.value
  focused.value = false
  if (!edited.value || toAmount(typed) === null || amountText.value === typed) return
  // The value snaps into Swiss format with a small bump, only when that changes what you typed.
  snapping.value = false
  await nextTick()
  snapping.value = true
}
</script>

<template>
  <span
    v-if="amount"
    class="relative flex"
    :class="snapping && 'snap'"
    v-bind="wrapperAttrs"
    @animationend="snapping = false"
  >
    <span
      class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-ink-3"
      aria-hidden="true"
    >
      CHF
    </span>
    <input
      :id="fieldId"
      type="text"
      :value="amountText"
      :class="inputClasses"
      :aria-describedby="field?.describedBy.value"
      :aria-invalid="invalid || undefined"
      :aria-required="field?.required.value || undefined"
      v-bind="inputAttrs"
      @focus="onAmountFocus"
      @input="onAmountInput"
      @blur="onAmountBlur"
    />
  </span>
  <input
    v-else
    :id="fieldId"
    :value="modelValue"
    :class="inputClasses"
    :aria-describedby="field?.describedBy.value"
    :aria-invalid="invalid || undefined"
    :aria-required="field?.required.value || undefined"
    v-bind="inputAttrs"
    @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>

<style scoped>
.snap {
  animation: amount-snap var(--duration-reveal) var(--ease-moment);
}

@keyframes amount-snap {
  40% {
    scale: 1.04;
  }
}
</style>
