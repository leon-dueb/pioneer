<script setup lang="ts">
import { DialogContent, DialogDescription, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { PhX } from '@phosphor-icons/vue'
import IconButton from './IconButton.vue'

withDefaults(
  defineProps<{
    open: boolean
    title?: string
    description?: string
  }>(),
  {
    title: '',
    description: ''
  }
)

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'close'): void
}>()

function setOpen(value: boolean): void {
  emit('update:open', value)
  if (!value) emit('close')
}

function onOpenAutoFocus(event: Event): void {
  const container = event.target as HTMLElement | null
  const target = container?.querySelector<HTMLElement>('[data-autofocus], [autofocus]')
  if (!target) return
  event.preventDefault()
  target.focus()
}

// Toasts sit outside every dialog layer; using one must not count as clicking away.
function isToastEvent(event: Event): boolean {
  const original = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent
  const target = (original?.target ?? event.target) as Element | null
  return Boolean(target?.closest?.('[data-toast-region]'))
}

function onInteractOutside(event: Event): void {
  if (isToastEvent(event)) event.preventDefault()
}
</script>

<template>
  <DialogRoot :open="open" @update:open="setOpen">
    <DialogPortal>
      <DialogContent
        class="sheet fixed inset-y-0 right-0 z-sheet flex w-sheet max-w-full flex-col border-l border-line bg-raised shadow-float"
        @open-auto-focus="onOpenAutoFocus"
        @interact-outside="onInteractOutside"
      >
        <header class="flex shrink-0 items-start gap-4 border-b border-line-subtle p-4">
          <div class="min-w-0 flex-1">
            <DialogTitle class="truncate text-heading font-semibold text-ink">
              <slot name="title">{{ title }}</slot>
            </DialogTitle>
            <DialogDescription v-if="description" class="mt-1 text-body text-ink-2">
              {{ description }}
            </DialogDescription>
          </div>
          <IconButton :icon="PhX" label="Schliessen" @click="setOpen(false)" />
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto p-4">
          <slot />
        </div>

        <footer
          v-if="$slots.footer"
          class="flex shrink-0 items-center justify-end gap-2 border-t border-line-subtle px-4 py-3"
        >
          <slot name="footer" />
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.sheet[data-state='open'] {
  animation: sheet-in var(--duration-reveal) var(--ease-travel);
}

.sheet[data-state='closed'] {
  animation: sheet-out var(--duration-reveal) var(--ease-travel);
}

@keyframes sheet-in {
  from {
    transform: translateX(100%);
  }
}

@keyframes sheet-out {
  to {
    transform: translateX(100%);
  }
}
</style>
