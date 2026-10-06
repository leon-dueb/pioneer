<script setup lang="ts">
import { ref, computed, nextTick, watch, onUnmounted } from 'vue'
import { PhCheck } from '@phosphor-icons/vue'
import StatusPill from './StatusPill.vue'
import type { StatusVariant } from '../../lib/formatters'

export interface InlineSelectOption {
  value: string
  label: string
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

const isOpen = ref(false)
const triggerRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const popoverStyle = ref<Record<string, string>>({})
const listboxId = `inline-select-${Math.random().toString(36).slice(2)}`

const currentOption = computed(
  () => props.options.find((o) => o.value === props.modelValue) ?? props.options[0]
)

function open() {
  if (props.disabled) return
  isOpen.value = true
  nextTick(() => {
    if (!triggerRef.value) return
    const rect = triggerRef.value.getBoundingClientRect()
    const estWidth = Math.max(rect.width, 160)
    const estHeight = props.options.length * 36 + 8
    const flipUp = rect.bottom + estHeight + 4 > window.innerHeight

    const preferredLeft = props.align === 'end' ? rect.right - estWidth : rect.left
    const maxLeft = Math.max(8, window.innerWidth - estWidth - 8)
    const clampedLeft = Math.min(Math.max(8, preferredLeft), maxLeft)

    popoverStyle.value = flipUp
      ? {
          top: `${rect.top - estHeight - 4}px`,
          left: `${clampedLeft}px`,
          minWidth: `${estWidth}px`
        }
      : { top: `${rect.bottom + 4}px`, left: `${clampedLeft}px`, minWidth: `${estWidth}px` }
  })
}

function select(value: string) {
  emit('update:modelValue', value)
  isOpen.value = false
}

function onClickOutside(e: MouseEvent) {
  const target = e.target as Node
  if (triggerRef.value && triggerRef.value.contains(target)) return
  if (popoverRef.value && popoverRef.value.contains(target)) return
  if (triggerRef.value || popoverRef.value) {
    isOpen.value = false
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') isOpen.value = false
}

watch(isOpen, (val) => {
  if (val) {
    document.addEventListener('click', onClickOutside)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('click', onClickOutside)
    document.removeEventListener('keydown', onKeydown)
  }
})

onUnmounted(() => {
  document.removeEventListener('click', onClickOutside)
  document.removeEventListener('keydown', onKeydown)
})

const dotColorClass: Record<string, string> = {
  positive: 'bg-positive',
  negative: 'bg-negative',
  caution: 'bg-caution',
  neutral: 'bg-ink-3'
}
</script>

<template>
  <div class="inline-block">
    <button
      ref="triggerRef"
      type="button"
      class="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg rounded-md"
      :class="disabled ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-80'"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-controls="listboxId"
      @click.stop="isOpen ? (isOpen = false) : open()"
    >
      <StatusPill :variant="display?.variant ?? currentOption?.variant ?? 'neutral'">
        {{ display?.label ?? currentOption?.label ?? '—' }}
      </StatusPill>
    </button>

    <Teleport to="body">
      <Transition name="inline-popover">
        <div
          v-if="isOpen"
          :id="listboxId"
          ref="popoverRef"
          role="listbox"
          class="fixed z-popover bg-raised border border-line rounded-md shadow-float py-1"
          :style="popoverStyle"
          @click.stop
        >
          <button
            v-for="opt in options"
            :key="opt.value"
            type="button"
            role="option"
            :aria-selected="opt.value === modelValue"
            class="w-full flex items-center gap-2.5 px-3 py-2 text-small text-left hover:bg-hover transition-colors"
            :class="opt.value === modelValue ? 'text-ink font-medium' : 'text-ink-2'"
            @click.stop="select(opt.value)"
          >
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :class="dotColorClass[opt.variant ?? 'neutral'] ?? 'bg-ink-3'"
            />
            <span class="flex-1">{{ opt.label }}</span>
            <PhCheck v-if="opt.value === modelValue" :size="13" class="text-signal-text shrink-0" />
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.inline-popover-enter-active {
  transition:
    opacity 0.1s ease,
    transform 0.1s ease;
}
.inline-popover-leave-active {
  transition: opacity 0.08s ease;
}
.inline-popover-enter-from,
.inline-popover-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
