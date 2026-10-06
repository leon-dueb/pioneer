<script setup lang="ts">
import { computed, useAttrs } from 'vue'
import { useField } from './field'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  modelValue?: string | number | null
  error?: boolean
  /** Right-aligned, tabular, with a CHF prefix inside the field. */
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

// With the CHF prefix the input sits in a wrapper, which then takes the layout classes.
const wrapperAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  if (!props.amount) return attrs
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

const inputClasses = computed(() => [
  'h-control w-full min-w-0 rounded-sm border bg-surface px-3 text-body text-ink transition-colors duration-hover ease-out disabled:cursor-not-allowed disabled:opacity-45',
  invalid.value ? 'border-negative' : 'border-line-control',
  props.amount && 'pl-12 text-right tabular',
  props.mono && 'font-mono'
])
</script>

<template>
  <span v-if="amount" class="relative flex" v-bind="wrapperAttrs">
    <span
      class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-ink-3"
      aria-hidden="true"
    >
      CHF
    </span>
    <input
      :id="fieldId"
      :value="modelValue"
      :class="inputClasses"
      :aria-describedby="field?.describedBy.value"
      :aria-invalid="invalid || undefined"
      :aria-required="field?.required.value || undefined"
      v-bind="inputAttrs"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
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
