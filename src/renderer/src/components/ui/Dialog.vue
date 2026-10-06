<script setup lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle
} from 'reka-ui'
import { useSlots } from 'vue'
import { PhX } from '@phosphor-icons/vue'
import IconButton from './IconButton.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    description?: string
    size?: 'default' | 'lg'
    closeOnEscape?: boolean
    closeOnBackdrop?: boolean
    /** False for blocking dialogs such as the startup gate: no close button, Esc or backdrop. */
    dismissible?: boolean
  }>(),
  {
    title: '',
    description: '',
    size: 'default',
    closeOnEscape: true,
    closeOnBackdrop: true,
    dismissible: true
  }
)

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'close'): void
}>()

const slots = useSlots()
// Not a computed: slot presence isn't reactive, and a confirm dialog has no body.
const hasBody = (): boolean => Boolean(slots.body || slots.default)

function setOpen(value: boolean): void {
  emit('update:open', value)
  if (!value) emit('close')
}

function onEscapeKeyDown(event: KeyboardEvent): void {
  if (!props.dismissible || !props.closeOnEscape) event.preventDefault()
}

// Toasts sit outside every dialog layer; using one must not count as clicking away.
function isToastEvent(event: Event): boolean {
  const original = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent
  const target = (original?.target ?? event.target) as Element | null
  return Boolean(target?.closest?.('[data-toast-region]'))
}

function onInteractOutside(event: Event): void {
  if (isToastEvent(event) || !props.dismissible || !props.closeOnBackdrop) event.preventDefault()
}

// Call sites mark the field that should take focus with data-autofocus or autofocus;
// without one, reka focuses the first focusable element.
function onOpenAutoFocus(event: Event): void {
  const container = event.target as HTMLElement | null
  const target = container?.querySelector<HTMLElement>('[data-autofocus], [autofocus]')
  if (!target) return
  event.preventDefault()
  target.focus()
}
</script>

<template>
  <DialogRoot :open="open" @update:open="setOpen">
    <DialogPortal>
      <DialogOverlay
        class="dialog-overlay fixed inset-0 z-dialog flex items-center justify-center bg-canvas/70 p-8"
      >
        <DialogContent
          :class="[
            'dialog-content flex max-h-full max-w-full flex-col rounded-md bg-raised shadow-float',
            size === 'lg' ? 'w-dialog-lg' : 'w-dialog'
          ]"
          @escape-key-down="onEscapeKeyDown"
          @interact-outside="onInteractOutside"
          @open-auto-focus="onOpenAutoFocus"
        >
          <header class="flex shrink-0 items-start gap-4 px-4 pt-4">
            <div class="min-w-0 flex-1">
              <DialogTitle class="text-heading font-semibold text-ink">
                <slot name="title">{{ title }}</slot>
              </DialogTitle>
              <DialogDescription v-if="description" class="mt-1 text-body text-ink-2">
                {{ description }}
              </DialogDescription>
            </div>
            <IconButton
              v-if="dismissible"
              :icon="PhX"
              label="Dialog schliessen"
              @click="setOpen(false)"
            />
          </header>

          <div v-if="hasBody()" class="min-h-0 flex-1 overflow-y-auto p-4">
            <slot name="body">
              <slot />
            </slot>
          </div>

          <footer
            v-if="$slots.footer"
            :class="[
              'flex shrink-0 items-center justify-end gap-2 px-4 pb-4',
              hasBody() ? '' : 'pt-4'
            ]"
          >
            <slot name="footer" />
          </footer>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.dialog-overlay[data-state='open'] {
  animation: dialog-fade-in var(--duration-reveal) var(--ease-travel);
}

.dialog-overlay[data-state='closed'] {
  animation: dialog-fade-out var(--duration-reveal) var(--ease-travel);
}

.dialog-content[data-state='open'] {
  animation: dialog-rise-in var(--duration-reveal) var(--ease-travel);
}

.dialog-content[data-state='closed'] {
  animation: dialog-rise-out var(--duration-reveal) var(--ease-travel);
}

@keyframes dialog-fade-in {
  from {
    opacity: 0;
  }
}

@keyframes dialog-fade-out {
  to {
    opacity: 0;
  }
}

@keyframes dialog-rise-in {
  from {
    opacity: 0;
    transform: translateY(var(--space-1));
  }
}

@keyframes dialog-rise-out {
  to {
    opacity: 0;
    transform: translateY(var(--space-1));
  }
}
</style>
