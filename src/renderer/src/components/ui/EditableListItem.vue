<script setup lang="ts">
import { PhFloppyDisk, PhTrash } from '@phosphor-icons/vue'
import Input from './input/Input.vue'
import Button from './button/Button.vue'
import Icon from './Icon.vue'

const modelValue = defineModel<string>({ required: true })

const props = withDefaults(
  defineProps<{
    placeholder?: string
    removeLabel?: string
    canRemove?: boolean
    compact?: boolean
  }>(),
  {
    placeholder: '',
    removeLabel: 'Archivieren',
    canRemove: true,
    compact: false,
  }
)

const emit = defineEmits<{
  (e: 'save'): void
  (e: 'remove'): void
}>()
</script>

<template>
  <div
    class="flex items-center gap-2 rounded-lg border border-border bg-bg"
    :class="props.compact ? 'p-2' : 'p-2.5'"
  >
    <Input
      v-model="modelValue"
      :placeholder="props.placeholder"
      class="flex-1 bg-transparent border-none focus-visible:ring-0 shadow-none px-2"
      @blur="emit('save')"
    />

    <div class="flex items-center gap-1.5">
      <slot name="actions" />
      <Button variant="ghost" size="sm" @click="emit('save')" aria-label="Speichern">
        <Icon :icon="PhFloppyDisk" :size="16" aria-hidden="true" />
      </Button>
      <Button
        v-if="props.canRemove"
        variant="ghost"
        size="sm"
        class="text-text-muted hover:text-danger"
        :aria-label="props.removeLabel"
        @click="emit('remove')"
      >
        <Icon :icon="PhTrash" :size="16" aria-hidden="true" />
      </Button>
    </div>
  </div>
</template>
