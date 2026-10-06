<script setup lang="ts">
import { computed, useId } from 'vue'
import { provideField } from './field'

const props = defineProps<{
  label?: string
  /** One line of help under the control. An error replaces it. */
  help?: string
  error?: string
  required?: boolean
}>()

const id = useId()
const labelId = `${id}-label`
const messageId = `${id}-message`

let claimed = false
provideField({
  labelId,
  claimId: () => {
    if (claimed) return undefined
    claimed = true
    return id
  },
  describedBy: computed(() => (props.error || props.help ? messageId : undefined)),
  invalid: computed(() => !!props.error),
  required: computed(() => props.required)
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <label v-if="label" :id="labelId" :for="id" class="text-label font-medium text-ink-2">
      {{ label }}<span v-if="required" class="text-ink-3" aria-hidden="true"> *</span>
    </label>
    <slot />
    <p v-if="error" :id="messageId" class="text-label text-negative" role="alert">{{ error }}</p>
    <p v-else-if="help" :id="messageId" class="text-label text-ink-3">{{ help }}</p>
  </div>
</template>
