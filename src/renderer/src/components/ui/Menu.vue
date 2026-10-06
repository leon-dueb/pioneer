<script lang="ts">
import type { Component } from 'vue'

export interface MenuAction {
  label: string
  icon?: Component
  shortcut?: string
  disabled?: boolean
  danger?: boolean
  /** Marks the current choice in a list of options with a check. */
  checked?: boolean
  onSelect: () => void
}

export type MenuEntry = MenuAction | { separator: true } | { heading: string }
</script>

<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from 'reka-ui'
import { PhCheck } from '@phosphor-icons/vue'
import Kbd from './Kbd.vue'

withDefaults(
  defineProps<{
    items: MenuEntry[]
    align?: 'start' | 'center' | 'end'
    side?: 'top' | 'right' | 'bottom' | 'left'
    /** Keeps the trigger from opening the menu itself; it then only opens through v-model:open. */
    disabled?: boolean
  }>(),
  { align: 'start', side: 'bottom', disabled: false }
)

const open = defineModel<boolean>('open', { default: false })

function isSeparator(entry: MenuEntry): entry is { separator: true } {
  return 'separator' in entry
}

function isHeading(entry: MenuEntry): entry is { heading: string } {
  return 'heading' in entry
}
</script>

<template>
  <DropdownMenuRoot v-model:open="open" :modal="false">
    <DropdownMenuTrigger as-child :disabled="disabled">
      <slot name="trigger" />
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <DropdownMenuContent
        :align="align"
        :side="side"
        :side-offset="4"
        :collision-padding="8"
        class="menu-panel z-popover min-w-48 rounded-md border border-line bg-raised p-1 shadow-float"
      >
        <template v-for="(entry, index) in items" :key="index">
          <DropdownMenuSeparator
            v-if="isSeparator(entry)"
            class="-mx-1 my-1 border-t border-line"
          />
          <DropdownMenuLabel
            v-else-if="isHeading(entry)"
            class="flex h-control-sm items-center px-2 text-label font-medium text-ink-3"
          >
            {{ entry.heading }}
          </DropdownMenuLabel>
          <DropdownMenuItem
            v-else
            :disabled="entry.disabled"
            class="flex h-control cursor-pointer items-center gap-2 rounded-sm px-2 text-body outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-45 data-highlighted:bg-hover"
            :class="entry.danger ? 'text-negative' : 'text-ink'"
            @select="entry.onSelect()"
          >
            <component
              :is="entry.icon"
              v-if="entry.icon"
              class="size-icon shrink-0"
              :class="entry.danger ? 'text-negative' : 'text-ink-2'"
              aria-hidden="true"
            />
            <span class="min-w-0 flex-1 truncate">{{ entry.label }}</span>
            <template v-if="entry.checked">
              <PhCheck class="size-icon-dense shrink-0 text-ink-2" aria-hidden="true" />
              <span class="sr-only">(ausgewählt)</span>
            </template>
            <Kbd v-if="entry.shortcut" class="ml-4">{{ entry.shortcut }}</Kbd>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style>
/* The panel slides in from the trigger's direction. */
.menu-panel[data-state='open'] {
  --menu-from: translateY(calc(var(--space-1) * -1));
  animation: menu-in var(--duration-reveal) var(--ease-out);
}

.menu-panel[data-side='top'] {
  --menu-from: translateY(var(--space-1));
}

.menu-panel[data-side='right'] {
  --menu-from: translateX(calc(var(--space-1) * -1));
}

.menu-panel[data-side='left'] {
  --menu-from: translateX(var(--space-1));
}

@keyframes menu-in {
  from {
    opacity: 0;
    transform: var(--menu-from);
  }
}
</style>
