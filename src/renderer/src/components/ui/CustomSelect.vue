<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { PhCaretDown, PhCheck, PhPlus, PhMagnifyingGlass } from '@phosphor-icons/vue'

export interface SelectOption {
  value: string | number | null
  label: string
  description?: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    options: SelectOption[]
    placeholder?: string
    searchable?: boolean
    addLabel?: string
    disabled?: boolean
    error?: boolean
    emptyText?: string
  }>(),
  {
    placeholder: 'Auswählen…',
    searchable: false,
    disabled: false,
    error: false,
    emptyText: 'Keine Einträge'
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number | null): void
  (e: 'add'): void
}>()

const open = ref(false)
const searchQuery = ref('')
const triggerRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)
const popoverStyle = ref<Record<string, string>>({})
const activeIndex = ref(-1)
const listboxId = `custom-select-${Math.random().toString(36).slice(2)}`

const selectedOption = computed(
  () => props.options.find((opt) => opt.value === props.modelValue) ?? null
)

const filteredOptions = computed(() => {
  if (!props.searchable || !searchQuery.value.trim()) return props.options
  const q = searchQuery.value.toLowerCase()
  return props.options.filter((opt) => opt.label.toLowerCase().includes(q))
})

function positionPopover() {
  if (!triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const estWidth = rect.width
  const estHeight = Math.min(filteredOptions.value.length, 6) * 40 + (props.searchable ? 48 : 0) + 8
  const flipUp = rect.bottom + estHeight + 4 > window.innerHeight

  popoverStyle.value = flipUp
    ? {
        bottom: `${window.innerHeight - rect.top + 4}px`,
        left: `${rect.left}px`,
        width: `${estWidth}px`
      }
    : { top: `${rect.bottom + 4}px`, left: `${rect.left}px`, width: `${estWidth}px` }
}

const openDropdown = () => {
  if (props.disabled) return
  open.value = true
  searchQuery.value = ''
  activeIndex.value = filteredOptions.value.findIndex((opt) => opt.value === props.modelValue)
  nextTick(() => {
    positionPopover()
    searchInputRef.value?.focus()
  })
}

const closeDropdown = () => {
  open.value = false
  searchQuery.value = ''
  triggerRef.value?.focus()
}

const selectOption = (value: string | number | null) => {
  emit('update:modelValue', value)
  closeDropdown()
}

const handleAdd = () => {
  closeDropdown()
  emit('add')
}

function onClickOutside(e: MouseEvent) {
  const target = e.target as Node
  if (triggerRef.value?.contains(target)) return
  if (popoverRef.value?.contains(target)) return
  closeDropdown()
}

function moveActive(delta: number) {
  const count = filteredOptions.value.length
  if (count === 0) return
  activeIndex.value = (activeIndex.value + delta + count) % count
  nextTick(() => {
    popoverRef.value
      ?.querySelectorAll<HTMLElement>('[role="option"]')
      [activeIndex.value]?.scrollIntoView({ block: 'nearest' })
  })
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    closeDropdown()
    return
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    moveActive(1)
    return
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    moveActive(-1)
    return
  }
  if (e.key === 'Enter') {
    const opt = filteredOptions.value[activeIndex.value]
    if (opt) {
      e.preventDefault()
      selectOption(opt.value)
    }
    return
  }
  if (e.key === 'Home') {
    e.preventDefault()
    activeIndex.value = 0
    return
  }
  if (e.key === 'End') {
    e.preventDefault()
    activeIndex.value = filteredOptions.value.length - 1
  }
}

watch(open, (val) => {
  if (val) {
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onKeydown)
    window.addEventListener('resize', positionPopover)
    window.addEventListener('scroll', positionPopover, true)
  } else {
    document.removeEventListener('mousedown', onClickOutside)
    document.removeEventListener('keydown', onKeydown)
    window.removeEventListener('resize', positionPopover)
    window.removeEventListener('scroll', positionPopover, true)
  }
})

onUnmounted(() => {
  document.removeEventListener('mousedown', onClickOutside)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', positionPopover)
  window.removeEventListener('scroll', positionPopover, true)
})
</script>

<template>
  <div class="relative w-full">
    <!-- Trigger button -->
    <button
      ref="triggerRef"
      type="button"
      @click="open ? closeDropdown() : openDropdown()"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listboxId"
      class="inline-flex h-10 items-center gap-2 w-full px-3 py-2 bg-[var(--input-bg)] border rounded-lg text-sm text-left transition-colors focus:outline-none focus-visible:ring-2"
      :class="[
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
        error
          ? 'border-danger focus-visible:ring-danger'
          : 'border-[var(--input-border)] focus-visible:ring-accent',
        !disabled && !error ? 'hover:border-border-strong' : '',
        open
          ? error
            ? 'ring-2 ring-danger border-danger'
            : 'ring-2 ring-accent border-accent'
          : ''
      ]"
    >
      <span
        class="flex-1 truncate"
        :class="selectedOption ? 'text-text-primary' : 'text-text-muted'"
      >
        {{ selectedOption?.label ?? placeholder }}
      </span>
      <PhCaretDown
        :size="13"
        class="shrink-0 text-text-muted transition-transform duration-150"
        :class="open ? 'rotate-180' : ''"
      />
    </button>

    <!-- Dropdown -->
    <Teleport to="body">
      <Transition name="dropdown">
        <div
          v-if="open"
          :id="listboxId"
          ref="popoverRef"
          role="listbox"
          class="fixed z-[var(--z-dropdown)] bg-bg-elevated border border-border rounded-lg shadow-lg overflow-hidden"
          :style="popoverStyle"
        >
          <!-- Search input -->
          <div v-if="searchable" class="p-2 border-b border-border">
            <div class="relative">
              <PhMagnifyingGlass
                :size="13"
                class="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                ref="searchInputRef"
                v-model="searchQuery"
                type="text"
                placeholder="Suchen…"
                class="w-full pl-7 pr-3 py-1.5 text-sm bg-bg border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-accent text-text-primary placeholder:text-text-muted"
              />
            </div>
          </div>

          <!-- Options -->
          <div class="max-h-56 overflow-y-auto py-1">
            <button
              v-for="(option, index) in filteredOptions"
              :key="String(option.value)"
              type="button"
              role="option"
              :aria-selected="option.value === modelValue"
              @click="selectOption(option.value)"
              @mouseenter="activeIndex = index"
              class="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors hover:bg-bg-hover"
              :class="[
                option.value === modelValue ? 'bg-bg-hover' : '',
                activeIndex === index ? 'ring-1 ring-inset ring-accent' : ''
              ]"
            >
              <PhCheck
                :size="13"
                class="shrink-0 text-accent"
                :class="option.value === modelValue ? 'opacity-100' : 'opacity-0'"
              />
              <div class="flex-1 min-w-0">
                <div class="truncate text-text-primary">{{ option.label }}</div>
                <div v-if="option.description" class="text-xs text-text-muted truncate">
                  {{ option.description }}
                </div>
              </div>
            </button>

            <p
              v-if="filteredOptions.length === 0"
              class="px-3 py-3 text-sm text-text-muted italic text-center"
            >
              {{ emptyText }}
            </p>
          </div>

          <!-- Add new -->
          <div v-if="addLabel" class="border-t border-border py-1">
            <button
              type="button"
              @click="handleAdd"
              class="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-accent hover:bg-accent-bg transition-colors"
            >
              <PhPlus :size="14" class="shrink-0" />
              <span>{{ addLabel }}</span>
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.dropdown-enter-active {
  transition:
    opacity 0.1s ease,
    transform 0.1s ease;
}
.dropdown-leave-active {
  transition: opacity 0.08s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
