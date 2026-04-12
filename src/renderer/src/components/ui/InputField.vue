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
    <slot name="label">
      <label
        v-if="label"
        :class="['ui-label text-sm leading-none', error ? 'text-danger' : 'text-text-primary']"
      >
        {{ label }}
        <span v-if="required" class="text-danger ml-0.5" aria-hidden="true">*</span>
      </label>
    </slot>
    <slot />
    <p v-if="hint && !error" class="text-xs text-text-muted">{{ hint }}</p>
    <p v-if="error" class="text-xs text-danger" role="alert">{{ error }}</p>
  </div>
</template>
