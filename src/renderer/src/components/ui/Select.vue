<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  SelectContent,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport
} from 'reka-ui'
import { PhCaretDown, PhCheck } from '@phosphor-icons/vue'

export interface SelectOption {
  value: string | number | null
  label: string
  description?: string
  disabled?: boolean
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    options: SelectOption[]
    placeholder?: string
    disabled?: boolean
    error?: boolean
  }>(),
  {
    placeholder: 'Auswählen…',
    disabled: false,
    error: false
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void
}>()

const open = ref(false)

// reka items need non-empty string values, while options use null, '' and
// numbers as real values. Items are keyed by option index instead.
const selectedKey = computed(() => {
  const index = props.options.findIndex((opt) => opt.value === props.modelValue)
  return index === -1 ? '' : String(index)
})

const selectedLabel = computed(() => props.options[Number(selectedKey.value)]?.label)

function onUpdate(key: string) {
  const option = props.options[Number(key)]
  if (option) emit('update:modelValue', option.value)
}

// Modal and SidePanel close on any Escape at document level, which runs before
// reka's own listener. Closing here keeps Escape to the menu.
function onEscape(event: KeyboardEvent) {
  event.stopPropagation()
  open.value = false
}
</script>

<template>
  <SelectRoot
    v-model:open="open"
    :model-value="selectedKey"
    :disabled="disabled"
    @update:model-value="onUpdate(String($event))"
  >
    <SelectTrigger
      v-bind="$attrs"
      class="inline-flex h-control w-full min-w-0 items-center gap-2 rounded-sm border bg-surface px-3 text-left text-body text-ink transition-colors duration-hover ease-out disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-ink-3"
      :class="error ? 'border-negative' : 'border-line-control'"
      :aria-invalid="error || undefined"
    >
      <!-- reka only knows item labels while the menu is open, so render ours. -->
      <SelectValue :placeholder="placeholder" class="flex-1 truncate">
        {{ selectedLabel ?? placeholder }}
      </SelectValue>
      <SelectIcon as-child>
        <PhCaretDown class="size-icon-dense shrink-0 text-ink-3" aria-hidden="true" />
      </SelectIcon>
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="4"
        class="z-popover max-h-(--reka-select-content-available-height) min-w-(--reka-select-trigger-width) overflow-hidden rounded-md bg-raised shadow-float"
        @keydown.escape="onEscape"
      >
        <SelectViewport class="max-h-72 py-1">
          <SelectItem
            v-for="(option, index) in options"
            :key="index"
            :value="String(index)"
            :text-value="option.label"
            :disabled="option.disabled"
            class="flex min-h-row cursor-default items-center gap-2 px-3 py-2 text-body text-ink outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-hover"
          >
            <span class="flex size-icon-dense shrink-0 items-center justify-center">
              <SelectItemIndicator as-child>
                <PhCheck class="size-icon-dense text-ink" aria-hidden="true" />
              </SelectItemIndicator>
            </span>
            <span class="min-w-0 flex-1">
              <SelectItemText class="block truncate">{{ option.label }}</SelectItemText>
              <span v-if="option.description" class="block truncate text-label text-ink-3">
                {{ option.description }}
              </span>
            </span>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
