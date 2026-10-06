<script setup lang="ts">
import { computed } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger
} from 'reka-ui'
import { PhCaretDown, PhCheck } from '@phosphor-icons/vue'
import StatusPill from './StatusPill.vue'
import Tag from './Tag.vue'
import type { StatusVariant } from '../../lib/formatters'

export interface InlineSelectOption {
  value: string
  label: string
  /** Set for states; the trigger then looks like a StatusPill. Without it, a plain Tag. */
  variant?: StatusVariant
}

const props = defineProps<{
  modelValue: string | null
  options: InlineSelectOption[]
  disabled?: boolean
  align?: 'start' | 'end'
  /** Shown on the trigger instead of the selected option, for a derived state like "Fällig bald". */
  display?: { label: string; variant: StatusVariant }
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const currentOption = computed(
  () => props.options.find((o) => o.value === props.modelValue) ?? props.options[0]
)
const triggerLabel = computed(() => props.display?.label ?? currentOption.value?.label ?? '—')
const triggerVariant = computed(() => props.display?.variant ?? currentOption.value?.variant)

const dotClass: Record<StatusVariant, string> = {
  positive: 'bg-positive',
  caution: 'bg-caution',
  negative: 'bg-negative',
  neutral: 'bg-ink-3'
}

function onSelect(value: unknown): void {
  if (typeof value !== 'string') return
  if (value !== props.modelValue) emit('update:modelValue', value)
}
</script>

<template>
  <!-- Rows that host this are clickable themselves; the trigger must not open them too. -->
  <span class="inline-flex" @click.stop @keydown.enter.stop @keydown.space.stop>
    <DropdownMenuRoot :modal="false">
      <DropdownMenuTrigger
        :disabled="disabled"
        :class="triggerVariant ? 'rounded-full' : 'rounded-xs'"
        class="inline-flex cursor-pointer items-center transition-opacity duration-hover hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <StatusPill v-if="triggerVariant" :variant="triggerVariant">
          {{ triggerLabel }}
          <PhCaretDown class="size-3" aria-hidden="true" />
        </StatusPill>
        <Tag v-else>
          {{ triggerLabel }}
          <PhCaretDown class="size-3" aria-hidden="true" />
        </Tag>
      </DropdownMenuTrigger>

      <DropdownMenuPortal>
        <DropdownMenuContent
          :align="align ?? 'start'"
          :side-offset="4"
          :collision-padding="8"
          class="inline-select-panel z-popover min-w-40 rounded-md bg-raised p-1 shadow-float"
        >
          <DropdownMenuRadioGroup
            :model-value="modelValue ?? undefined"
            @update:model-value="onSelect"
          >
            <DropdownMenuRadioItem
              v-for="opt in options"
              :key="opt.value"
              :value="opt.value"
              class="flex h-row cursor-pointer items-center gap-2 rounded-sm px-2 text-small text-ink-2 outline-none select-none data-[highlighted]:bg-hover data-[highlighted]:text-ink data-[state=checked]:text-ink"
            >
              <span
                v-if="opt.variant"
                class="size-1.5 shrink-0 rounded-full"
                :class="dotClass[opt.variant]"
                aria-hidden="true"
              />
              <span class="flex-1 truncate">{{ opt.label }}</span>
              <DropdownMenuItemIndicator class="inline-flex text-ink-2">
                <PhCheck class="size-icon-dense" aria-hidden="true" />
              </DropdownMenuItemIndicator>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </span>
</template>

<style>
.inline-select-panel[data-state='open'] {
  animation: inline-select-in var(--duration-reveal) var(--ease-out);
}

@keyframes inline-select-in {
  from {
    opacity: 0;
    transform: translateY(calc(var(--space-1) * -1));
  }
}
</style>
