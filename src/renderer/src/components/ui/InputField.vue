<script setup lang="ts">
defineProps<{
  label?: string
  error?: string
  hint?: string
  required?: boolean
}>()
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <!-- Wrapping the control in a real <label> (rather than a naked <label>
         sibling with no `for`/`id`) associates it with any descendant form
         control natively, with zero coordination needed from call sites
         that pass a plain <Input>/<CustomSelect>/<Textarea> into the
         default slot. Previously this label had no programmatic
         association with its control at all. -->
    <label v-if="label || $slots.label" class="flex flex-col gap-2.5">
      <slot name="label">
        <span
          :class="['ui-label text-sm leading-none', error ? 'text-danger' : 'text-text-primary']"
        >
          {{ label }}
          <span v-if="required" class="text-danger ml-0.5" aria-hidden="true">*</span>
        </span>
      </slot>
      <slot />
    </label>
    <slot v-else />
    <p v-if="hint && !error" class="text-xs text-text-muted">{{ hint }}</p>
    <p v-if="error" class="text-xs text-danger" role="alert">{{ error }}</p>
  </div>
</template>
